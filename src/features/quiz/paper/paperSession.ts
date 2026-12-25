// Đề thi PDF phía người học (D-53): phiên làm bài trên phiếu trả lời. Hàm thuần, dùng engine chung
// (cùng khoá lưu phiên, cùng cách chấm trên máy chủ với trình làm quiz thường).
import { newExamSecret } from '../../../api/exams';
import { labelFromStem, pageFromSourceRef } from '../../../formats';
import { offlineCopyCachedAt } from '../../../lib/offline/copies';
import {
  clearSession,
  loadSession,
  orderedQuestions,
  restoreSession,
  saveSession,
  type Session,
  type SessionConfig,
  type StorageLike,
} from '../engine';
import { loadExamPaper, withExamPaper } from '../exam/examPaper';
import { isServerExam } from '../exam/examSession';
import type { AnswerKey, PlayerQuestion, PlayerQuiz, QuestionBase, QuizMode } from '../types';
import type { QuizView } from '../useQuizView';

/** Màn của trang đề PDF (không có Kho đáp án: đề giả "Câu N" không có gì để tra). */
export type PaperView = Exclude<QuizView, 'bank'>;

/** Ô đang hiện dưới 1024px (`?pane=`): đề PDF hay phiếu trả lời. Màn rộng hiện cả hai. */
export const PAPER_PANES = ['paper', 'sheet'] as const;
export type PaperPane = (typeof PAPER_PANES)[number];

export function parsePane(raw: string | null, fallback: PaperPane): PaperPane {
  return PAPER_PANES.find((p) => p === raw) ?? fallback;
}

/**
 * Cấu hình cố định của đề PDF: mọi câu, đúng thứ tự và phương án như trên giấy (không trộn, không
 * chọn phần / số câu). Thi thử có thể đặt giờ; luyện tập không giới hạn.
 */
export function paperConfig(mode: QuizMode, timeMin: number | null): SessionConfig {
  return {
    mode,
    sectionIds: [],
    range: null,
    count: null,
    shuffleQuestions: false,
    shuffleOptions: false,
    timeLimitSec: mode === 'exam' && timeMin !== null && timeMin > 0 ? timeMin * 60 : null,
  };
}

/**
 * Làm lại các câu sai / bỏ trống: vẫn giữ thứ tự của đề, chỉ các câu đó trên phiếu. Thi thử giữ giờ
 * của lần trước (như trình làm quiz thường), để bài thi vẫn có hạn nộp.
 */
export function retryConfig(config: SessionConfig, ids: readonly string[]): SessionConfig {
  return {
    ...paperConfig(config.mode, null),
    timeLimitSec: config.mode === 'exam' ? config.timeLimitSec : null,
    onlyQuestionIds: [...ids],
  };
}

/** Nhãn câu in trên đề: "1a" từ đề giả "Câu 1a", không thì số câu. */
export function questionLabel(q: Pick<QuestionBase, 'stem_md' | 'number'>): string {
  return labelFromStem(q.stem_md) ?? String(q.number);
}

/** Trang của câu trong file đề ("tr. 3" trong source_ref); null nếu không ghi. */
export function questionPage(q: Pick<QuestionBase, 'source_ref'>): number | null {
  return pageFromSourceRef(q.source_ref);
}

export interface SheetGroup {
  sectionId: string;
  /** Tiêu đề phần; null khi phiếu chỉ có một phần (khỏi lặp tiêu đề). */
  title: string | null;
  questions: PlayerQuestion[];
}

/**
 * Các dòng của phiếu trả lời theo thứ tự của đề (phần rồi câu), chỉ các câu có trong `ids` (phiên
 * đang làm). Phiếu luôn theo thứ tự đề, kể cả phiên cũ lưu thứ tự khác.
 */
export function sheetGroups(
  quiz: PlayerQuiz,
  ids: readonly string[],
  untitled: string,
): SheetGroup[] {
  const wanted = new Set(ids);
  const titles = new Map(quiz.sections.map((s) => [s.id, s.title]));
  const groups: SheetGroup[] = [];
  for (const q of orderedQuestions(quiz)) {
    if (!wanted.has(q.id)) continue;
    const last = groups.at(-1);
    if (last && last.sectionId === q.section_id) last.questions.push(q);
    else groups.push({ sectionId: q.section_id, title: null, questions: [q] });
  }
  if (groups.length > 1) {
    for (const g of groups) g.title = titles.get(g.sectionId) || untitled;
  }
  return groups;
}

/** Câu sau khi điền đáp án đã mở (bài thi chấm trên máy chủ, công tắc bật). */
export function withRevealedKey(
  quiz: Pick<PlayerQuiz, 'questions'>,
  key: AnswerKey,
): ReadonlyMap<string, PlayerQuestion> {
  const map = new Map<string, PlayerQuestion>();
  for (const q of quiz.questions) {
    const entry = Object.hasOwn(key, q.id) ? key[q.id] : undefined;
    map.set(
      q.id,
      entry
        ? {
            ...q,
            answer: entry.answer,
            explanation_md: entry.explanation_md,
            has_explanation: Boolean(entry.explanation_md?.trim()),
          }
        : q,
    );
  }
  return map;
}

/** Bài thi chấm trên máy chủ đã nộp mà chưa có điểm (đang chờ chấm hoặc bị từ chối). */
export function hasUngradedExam(session: Session | null): boolean {
  return isServerExam(session) && session.finishedAt !== null && session.exam.status !== 'graded';
}

/** Màn hiện được với phiên đang có (URL lạ, thiếu phiên, `bank` của trình làm quiz thường…). */
export function resolvePaperView(requested: QuizView | null, session: Session | null): PaperView {
  if (requested === null && hasUngradedExam(session)) return 'result';
  const view: PaperView = requested === null || requested === 'bank' ? 'setup' : requested;
  const open = session !== null && session.finishedAt === null;
  const done = session !== null && session.finishedAt !== null;
  if (view === 'play' && !open) return done ? 'result' : 'setup';
  if ((view === 'result' || view === 'review') && !done) return open ? 'play' : 'setup';
  if (view === 'review' && isServerExam(session) && session.exam.status !== 'graded') {
    return 'result';
  }
  return view;
}

/**
 * Phiên đã lưu của đề, đối chiếu với quiz hiện tại. Bỏ khi: hỏng, luyện tập mà quiz không còn đáp án
 * (đề thành chỉ thi; bản lưu offline không đáp án thì chỉ không mở, giữ phiên), bài thi cũ chấm trên máy đã nộp. Bài thi cũ đang làm dở chuyển sang chấm trên
 * máy chủ lúc nộp. Khách cần bí mật của phiên (server chỉ giữ sha256).
 */
export function loadPaperSession(
  sheet: PlayerQuiz,
  storage: StorageLike,
  owner: string,
  opts: { keyed: boolean; guest: boolean },
): Session | null {
  const saved = loadSession(storage, sheet.item_id, owner);
  if (!saved) return null;
  const paper = loadExamPaper(storage, sheet.item_id, owner, saved.session.attemptId);
  let session = restoreSession(saved, withExamPaper(sheet, paper));
  if (session && session.config.mode === 'practice' && !opts.keyed) {
    // Bản lưu offline không có đáp án: chưa làm tiếp được, nhưng đừng xoá phiên luyện
    // tập dở chỉ vì bản này. Bản online không đáp án nghĩa là đề đã thành chỉ thi: xoá.
    if (offlineCopyCachedAt(sheet) !== null) return null;
    session = null;
  }
  if (session && session.config.mode === 'exam' && !session.exam) {
    session =
      session.finishedAt !== null
        ? null
        : {
            ...session,
            exam: { status: 'open', ...(opts.guest ? { secret: newExamSecret() } : {}) },
          };
  }
  if (!session) {
    clearSession(storage, sheet.item_id, owner);
    return null;
  }
  if (session.attemptId && session === saved.session) return session;
  const withId = session.attemptId ? session : { ...session, attemptId: crypto.randomUUID() };
  saveSession(storage, withId, undefined, owner);
  return withId;
}
