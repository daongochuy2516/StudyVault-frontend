// Đề của quiz chỉ thi (D-74): server chỉ giao khi mở phiên thi. Ở đây: điền đề của phiên vào quiz chưa
// có đề, chia thứ tự phương án sau khi có đề, giữ đề của bài chưa có điểm trên máy (tải lại trang lúc
// mất mạng vẫn làm tiếp được), nhớ lần bấm Bắt đầu chưa có phản hồi.
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { z } from 'zod';
import { ApiError } from '../../../api/errors';
import { getExamPaper, startExam, type ExamPaper, type ExamStart } from '../../../api/exams';
import { queryKeys } from '../../../api/keys';
import { quizContentSchema, toSheetContent } from '../../../api/quizSchemas';
import {
  canShuffleOptions,
  mulberry32,
  parseSavedSession,
  remainingSec,
  SESSION_KEY_PREFIX,
  SESSION_VERSION,
  sessionOwnerOf,
  shuffle,
  type Session,
  type StorageLike,
} from '../engine';
import type { PlayerQuiz } from '../types';
import { EXAM_TIME_MIN_S, examStartInput, isServerExam } from './examSession';

/** Quiz chưa có đề + đề của phiên → quiz làm bài được. Câu ngoài phiên vẫn trống. */
export function withExamPaper(quiz: PlayerQuiz, paper: ExamPaper | null | undefined): PlayerQuiz {
  if (!quiz.paper_hidden || !paper) return quiz;
  const questions = new Map(paper.questions.map((q) => [q.id, q]));
  const sections = new Map(paper.sections.map((s) => [s.id, s]));
  return {
    ...quiz,
    sections: quiz.sections.map((s) => sections.get(s.id) ?? s),
    questions: quiz.questions.map((q) => questions.get(q.id) ?? q),
    assets: paper.assets,
    paper: paper.paper,
  };
}

/** Seed riêng cho phương án: thứ tự câu đã dùng hết dãy số của seed gốc trước khi có đề. */
const OPTION_SEED = 0x9e3779b9;

/** Thứ tự phương án của phiên vừa mở (lúc chọn câu chưa biết phương án). Cùng seed → cùng thứ tự. */
export function dealOptions(session: Session, quiz: PlayerQuiz): Session {
  const byId = new Map(quiz.questions.map((q) => [q.id, q]));
  const rng = mulberry32(session.seed ^ OPTION_SEED);
  const optionOrder: Record<string, string[]> = {};
  for (const id of session.questionOrder) {
    const q = byId.get(id);
    const ids = q?.options.map((o) => o.id) ?? [];
    optionOrder[id] =
      q && session.config.shuffleOptions && canShuffleOptions(q) ? shuffle(ids, rng) : ids;
  }
  return { ...session, optionOrder };
}

// ---- Trên máy ----------------------------------------------------------------------------------

// Cùng tiền tố với phiên dở, giá trị có `owner` + `session`: "Xoá toàn bộ" của khách và việc dọn dữ
// liệu của tài khoản khác (auth/identitySweep) phủ luôn hai khoá này.
const paperKey = (itemId: string) => `${SESSION_KEY_PREFIX}${itemId}:paper`;
const startKeyOf = (itemId: string) => `${SESSION_KEY_PREFIX}${itemId}:start`;

function read(storage: StorageLike, key: string): unknown {
  try {
    return JSON.parse(storage.getItem(key) ?? 'null') as unknown;
  } catch {
    return null;
  }
}

function write(storage: StorageLike, key: string, value: unknown): void {
  try {
    storage.setItem(key, JSON.stringify(value));
  } catch {
    // Hết dung lượng / bị chặn: đề lấy lại từ server được.
  }
}

/** Xoá giá trị của `owner` (hoặc hỏng); của người khác trên cùng máy thì để nguyên. */
function remove(storage: StorageLike, key: string, owner: string): void {
  try {
    const current = sessionOwnerOf(storage.getItem(key));
    if (current === null || current === owner) storage.removeItem(key);
  } catch {
    // Bỏ qua
  }
}

const storedPaperSchema = z.object({
  owner: z.string(),
  session: z.object({ attemptId: z.string() }),
  content: quizContentSchema.transform(toSheetContent),
});

/** Đề đã giữ trên máy của đúng lượt thi này; không có / của lượt khác / hỏng → null. */
export function loadExamPaper(
  storage: StorageLike,
  itemId: string,
  owner: string,
  attemptId: string | undefined,
): ExamPaper | null {
  if (!attemptId) return null;
  const parsed = storedPaperSchema.safeParse(read(storage, paperKey(itemId)));
  if (!parsed.success) return null;
  const { owner: savedOwner, session, content } = parsed.data;
  return savedOwner === owner && session.attemptId === attemptId && content.item_id === itemId
    ? content
    : null;
}

/** Quá chừng này thì lần bấm cũ coi như bỏ (server xoá phiên khách sau 12 giờ, không nhận bài quá 7 ngày). */
const PENDING_START_MAX_MS = 12 * 3600_000;

export interface PendingStart {
  key: string;
  session: Session;
  /** updated_at của quiz lúc bấm. */
  quizAt: string;
  /** Lựa chọn ở màn Thiết lập, để tải lại trang thì điền lại và lần bấm sau ra đúng `key`. */
  setup?: unknown;
}

/** Ghi trước khi gọi start_exam: mất phản hồi, cả khi trang bị đóng, thì lần bấm sau dùng lại khoá. */
export function savePendingStart(
  storage: StorageLike,
  owner: string,
  { session, ...rest }: PendingStart,
): void {
  const saved = { version: SESSION_VERSION, savedAt: Date.now(), owner, session };
  write(storage, startKeyOf(session.itemId), { ...rest, ...saved });
}

function readPendingStart(
  storage: StorageLike,
  itemId: string,
  owner: string,
): (Partial<Record<'key' | 'quizAt' | 'setup', unknown>> & { session: Session }) | null {
  const raw = read(storage, startKeyOf(itemId));
  const saved = parseSavedSession(raw);
  if (!saved || saved.owner !== owner || saved.session.itemId !== itemId) return null;
  if (Date.now() - saved.session.startedAt > PENDING_START_MAX_MS) return null;
  return { ...(raw as object), session: saved.session };
}

/** Lần bấm Bắt đầu chưa có phản hồi, cùng lựa chọn Thiết lập (`key`). */
export function loadPendingStart(
  storage: StorageLike,
  itemId: string,
  owner: string,
  key: string,
): Session | null {
  const pending = readPendingStart(storage, itemId, owner);
  return pending?.key === key ? pending.session : null;
}

/** Lựa chọn Thiết lập của lần bấm chưa có phản hồi (chưa kiểm dạng); quiz đã đổi thì bỏ. */
export function pendingSetup(
  storage: StorageLike,
  quiz: Pick<PlayerQuiz, 'item_id' | 'updated_at'>,
  owner: string,
): unknown {
  const pending = readPendingStart(storage, quiz.item_id, owner);
  return pending?.quizAt === quiz.updated_at ? pending.setup : undefined;
}

export function clearPendingStart(storage: StorageLike, itemId: string, owner: string): void {
  remove(storage, startKeyOf(itemId), owner);
}

function isGone(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'not_found';
}

// ---- Trong trang ---------------------------------------------------------------------------------

export interface ExamPaperState {
  /** Quiz đã điền đề của phiên đang có (quiz không giấu đề: nguyên bản). */
  quiz: PlayerQuiz;
  /** Phiên đang có là bài thi của quiz giấu đề mà chưa có đề: chưa làm / xem lại câu được. */
  missing: boolean;
  /** Lỗi lần tải gần nhất; null = đang tải hoặc chưa cần. */
  error: unknown;
  /** Phiên không còn trên server: tải lại cũng vô ích. */
  gone: boolean;
  loading: boolean;
  retry: () => void;
  /** Nhận đề từ start_exam (gọi trước khi ghi phiên). */
  put: (attemptId: string, paper: ExamPaper) => void;
}

/**
 * Đề của phiên đang có: đề vừa nhận từ start_exam; mở lại trang thì hiện ngay đề giữ trên máy và hỏi
 * lại get_exam_paper (người soạn có thể vừa sửa câu, thay file PDF). Phiên không có trên server (bản cũ
 * bắt đầu lúc mất mạng, hoặc phiên đã bị dọn) thì mở bằng start_exam khi người học vào làm tiếp, với số
 * giờ còn lại.
 */
export function useExamPaper({
  quiz: sheet,
  session,
  storage,
  owner,
  view,
  onOpened,
}: {
  quiz: PlayerQuiz;
  session: Session | null;
  storage: StorageLike;
  owner: string;
  view: string;
  /** Phiên của bản cũ vừa được mở trên server: ghi session_id và giờ của server. */
  onOpened: (attemptId: string, start: ExamStart) => void;
}): ExamPaperState {
  const queryClient = useQueryClient();
  const itemId = sheet.item_id;
  const exam = sheet.paper_hidden && isServerExam(session) ? session : null;
  const attemptId = exam?.attemptId ?? '';
  const open = exam?.finishedAt === null;
  // Bài đã nộp chỉ cần đề ở màn xem lại; bài đang làm lấy ngay để vào là có.
  const wanted =
    exam !== null &&
    (exam.exam.sessionId ? open || view === 'review' : open && view === 'play') &&
    attemptId !== '';

  // Server giữ giờ (strict): phiên mất là hết, không mở lại được.
  const reopens = open && view === 'play' && exam?.exam.strict !== true;

  const query = useQuery({
    queryKey: queryKeys.exams.paper(attemptId),
    queryFn: async () => {
      const { sessionId, secret } = exam!.exam;
      if (sessionId) {
        try {
          return await getExamPaper(sessionId, secret);
        } catch (error) {
          if (!reopens || !isGone(error)) throw error;
        }
      }
      const left = remainingSec(exam!);
      // Hết giờ: không mở phiên mới, đồng hồ của trang nộp bài.
      if (left !== null && left <= 0) throw new ApiError('not_found');
      const start = await startExam({
        ...examStartInput(exam!),
        ...(left === null ? {} : { time_limit_s: Math.max(EXAM_TIME_MIN_S, left) }),
        paper: true,
      });
      onOpened(attemptId, start);
      return start.content!;
    },
    initialData: () => loadExamPaper(storage, itemId, owner, attemptId) ?? undefined,
    initialDataUpdatedAt: 0,
    enabled: wanted,
    staleTime: 60_000,
    // Mất mạng thì báo lỗi thay vì treo; có mạng lại tự tải.
    networkMode: 'always',
    refetchOnReconnect: true,
    refetchOnWindowFocus: false,
    retry: (count, error) =>
      count < 2 && error instanceof ApiError && !isGone(error) && navigator.onLine,
  });
  const { refetch } = query;
  const gone = isGone(query.error);

  // Đã biết phiên mất từ màn Thiết lập (không mở lại ở đó, kẻo tốn lượt): vào làm tiếp thì thử một lần.
  const reopened = useRef('');
  useEffect(() => {
    if (!reopens || !gone || reopened.current === attemptId) return;
    reopened.current = attemptId;
    void refetch();
  }, [reopens, gone, attemptId, refetch]);
  const paper = exam ? query.data : undefined;

  // Giữ đề trên máy tới khi có điểm; hết cần thì xoá.
  const keep = exam !== null && exam.exam.status !== 'graded';
  useEffect(() => {
    if (!keep) remove(storage, paperKey(itemId), owner);
    else if (
      paper &&
      JSON.stringify(loadExamPaper(storage, itemId, owner, attemptId)) !== JSON.stringify(paper)
    )
      write(storage, paperKey(itemId), { owner, session: { attemptId }, content: paper });
  }, [keep, paper, storage, itemId, owner, attemptId]);

  const put = useCallback(
    (id: string, content: ExamPaper) =>
      void queryClient.setQueryData(queryKeys.exams.paper(id), content),
    [queryClient],
  );
  const quiz = useMemo(() => withExamPaper(sheet, paper), [sheet, paper]);
  return {
    quiz,
    missing: exam !== null && !paper,
    error: query.isError ? query.error : null,
    gone,
    loading: query.isFetching,
    retry: useCallback(() => void refetch(), [refetch]),
    put,
  };
}
