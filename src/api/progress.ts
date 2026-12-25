import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import type { QuizMode } from '../features/quiz/types';
import type { Database, Json } from '../lib/database.types';
import { db } from './client';
import { ApiError, fromPostgrest } from './errors';
import { queryKeys } from './keys';

// Tiến độ học (P5): nơi duy nhất gọi các RPC của supabase/migrations/010_progress.sql.
// Mọi jsonb trả về đi qua zod trước khi dùng (CLAUDE.md). Bảng attempts / question_stats /
// lesson_progress không được đọc thẳng từ client: chỉ qua RPC.

const pct = z.number().int().min(0).max(100);
const count = z.number().int().min(0);

export const attemptResultSchema = z.object({
  attempt_id: z.string(),
  final: z.boolean(),
  replayed: z.boolean(),
  correct: count,
  wrong: count,
  blank: count,
  total: count,
  score_pct: pct,
  results: z.array(z.object({ q: z.string(), ok: z.boolean().nullable() })),
});

export const quizSummarySchema = z.object({
  quiz_id: z.string(),
  attempts: count,
  best_score_pct: pct.nullable(),
  last: z
    .object({
      attempt_id: z.string(),
      mode: z.enum(['practice', 'exam']),
      correct: count,
      wrong: count,
      blank: count,
      total: count,
      score_pct: pct,
      finished_at: z.string(),
    })
    .nullable(),
  seen_count: count,
  wrong_ids: z.array(z.string()),
  flagged_ids: z.array(z.string()),
});

export const wrongIdsSchema = z.array(z.string());

export const lessonPositionSchema = z.object({
  heading: z.string().max(200).optional(),
  ratio: z.number().min(0).max(1).optional(),
  page: z.number().int().min(1).optional(),
});

export const lessonProgressSchema = z.object({
  item_id: z.string(),
  position: lessonPositionSchema,
  completed_at: z.string().nullable(),
  updated_at: z.string(),
});

const itemRef = {
  item_id: z.string(),
  item_slug: z.string(),
  title: z.string(),
  space_id: z.string(),
  space_slug: z.string(),
  space_title: z.string(),
};

export const progressOverviewSchema = z.object({
  user_id: z.string(),
  quizzes: z.array(
    z.object({
      ...itemRef,
      question_count: count,
      attempts: count,
      last_score_pct: pct.nullable(),
      best_score_pct: pct.nullable(),
      last_finished_at: z.string().nullable(),
      last_activity_at: z.string(),
      wrong_remaining: count,
      flagged: count,
    }),
  ),
  lessons: z.array(
    z.object({
      ...itemRef,
      position: lessonPositionSchema,
      completed_at: z.string().nullable(),
      updated_at: z.string(),
    }),
  ),
});

export const spaceProgressSchema = z.object({
  items: z.array(
    z.discriminatedUnion('type', [
      z.object({
        item_id: z.string(),
        type: z.literal('quiz'),
        attempts: count,
        last_score_pct: pct.nullable(),
        best_score_pct: pct.nullable(),
        wrong_remaining: count,
        seen_count: count,
        question_count: count,
      }),
      z.object({
        item_id: z.string(),
        type: z.literal('lesson'),
        ratio: z.number().min(0).max(1).nullable(),
        completed_at: z.string().nullable(),
      }),
    ]),
  ),
});

export const quizStatsSchema = z.object({
  quiz_id: z.string(),
  attempts: count,
  users: count,
  avg_score_pct: pct.nullable(),
  top_wrong: z.array(
    z.object({
      question_id: z.string(),
      section_id: z.string(),
      number: z.number().int(),
      stem_md: z.string(),
      wrong: count,
      seen: count,
      users_wrong_remaining: count,
    }),
  ),
  takers: z.array(
    z.object({
      user_id: z.string(),
      display_name: z.string(),
      email: z.string().nullable(),
      attempts: count,
      last_score_pct: pct.nullable(),
      best_score_pct: pct.nullable(),
      last_finished_at: z.string().nullable(),
      last_activity_at: z.string(),
      wrong_remaining: count,
    }),
  ),
  /** Lượt thi chấm ở server (023): nộp quá giờ / làm offline không kiểm được giờ (cả khách). */
  exam_flags: z
    .object({ submitted: count, late: count, time_unverified: count })
    .optional()
    .catch(undefined),
});

export const importGuestResultSchema = z.object({
  wrong_added: count,
  flagged_added: count,
  skipped_quizzes: count,
  skipped_ids: count,
  /** Quiz server đã nhận; quiz bị bỏ qua (tài khoản chưa xem được) không có ở đây. */
  imported_quiz_ids: z.array(z.string()),
});

export const deleteProgressResultSchema = z.object({
  attempts: count,
  question_stats: count,
  lesson_progress: count,
});

// Ôn tập ngắt quãng (013_srs, P6-12). RPC có kiểu sinh tự động (gọi qua rpc() bên dưới), kết
// quả luôn qua zod.

export const dueSummarySchema = z.array(
  z.object({
    quiz_id: z.string(),
    item_id: z.string(),
    title: z.string(),
    space_slug: z.string(),
    space_title: z.string(),
    item_slug: z.string(),
    due: z.number().int().min(1),
    oldest_due_at: z.string(),
    /** Tổng trên mọi quiz đến hạn (danh sách chỉ trả ≤ 50 quiz); giống nhau ở mọi dòng. */
    total_due: z.number().int().min(1),
    total_quizzes: z.number().int().min(1),
  }),
);

export const dueQuestionsSchema = z.array(z.string());

export const reviewStatusSchema = z.object({
  quiz_id: z.string(),
  due: count,
  scheduled: count,
  next_due_at: z.string().nullable(),
});

export type AttemptResult = z.infer<typeof attemptResultSchema>;
export type QuizSummary = z.infer<typeof quizSummarySchema>;
export type LessonPosition = z.infer<typeof lessonPositionSchema>;
export type LessonProgress = z.infer<typeof lessonProgressSchema>;
export type ProgressOverview = z.infer<typeof progressOverviewSchema>;
export type SpaceItemProgress = z.infer<typeof spaceProgressSchema>['items'][number];
export type QuizStats = z.infer<typeof quizStatsSchema>;
export type ImportGuestResult = z.infer<typeof importGuestResultSchema>;
export type DeleteProgressResult = z.infer<typeof deleteProgressResultSchema>;
export type DueQuiz = z.infer<typeof dueSummarySchema>[number];
export type ReviewStatus = z.infer<typeof reviewStatusSchema>;

/** Một câu gửi lên submit_attempt: `c` là lựa chọn (null = bỏ trống), `f` = đang đánh dấu. */
export interface AttemptAnswer {
  q: string;
  c: string | string[] | null;
  f?: boolean;
}

/**
 * Thân của submit_attempt. Server chấm lại từ questions.answer, không tin điểm của client.
 * `client_id` = Session.attemptId: khoá idempotent (gửi lại / nộp sau các lần ghi từng câu).
 */
export interface AttemptPayload {
  quiz_id: string;
  client_id: string;
  mode: QuizMode;
  final: boolean;
  config: Record<string, unknown>;
  answers: AttemptAnswer[];
  duration_s: number;
  started_at: string;
}

export interface GuestImportPayload {
  quizzes: { quiz_id: string; wrong: string[]; flagged?: string[] }[];
}

// ---- Gọi RPC -----------------------------------------------------------------------

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input', undefined, { cause: parsed.error });
  return parsed.data;
}

type Functions = Database['public']['Functions'];
type ProgressFn =
  | 'submit_attempt'
  | 'my_quiz_summary'
  | 'my_wrong_questions'
  | 'toggle_flag'
  | 'reset_my_wrong'
  | 'delete_my_progress'
  | 'import_guest_progress'
  | 'save_lesson_progress'
  | 'my_lesson_progress'
  | 'my_progress'
  | 'user_progress'
  | 'my_space_progress'
  | 'quiz_stats'
  | 'my_due_summary'
  | 'my_due_questions'
  | 'my_review_status';

/** Gọi một RPC tiến độ; kết quả luôn qua zod ở nơi gọi nên trả `unknown`. */
async function rpc<K extends ProgressFn>(fn: K, args: Functions[K]['Args']): Promise<unknown> {
  const { data, error, status } = await db().rpc(fn, args);
  if (error) throw fromPostgrest(error, status);
  return data;
}

/** Mỗi lần gọi submit_attempt gửi tối đa ngần này câu / byte (server: ≤ 2000 câu, ≤ 1 MB). */
export const ATTEMPT_CHUNK_MAX_ANSWERS = 500;
export const ATTEMPT_CHUNK_MAX_BYTES = 600_000;

const utf8 = new TextEncoder();

/**
 * Chia một lượt lớn thành nhiều lần gửi cùng client_id: các phần đầu final = false, phần cuối
 * giữ `final` của lượt. Server gộp theo câu (lần đầu thắng) nên gửi lại cả dãy vẫn vô hại.
 */
export function chunkAttemptPayload(
  payload: AttemptPayload,
  maxAnswers = ATTEMPT_CHUNK_MAX_ANSWERS,
  maxBytes = ATTEMPT_CHUNK_MAX_BYTES,
): AttemptPayload[] {
  const groups: AttemptAnswer[][] = [];
  let current: AttemptAnswer[] = [];
  let bytes = 0;
  for (const answer of payload.answers) {
    const size = utf8.encode(JSON.stringify(answer)).length + 1;
    if (current.length > 0 && (current.length >= maxAnswers || bytes + size > maxBytes)) {
      groups.push(current);
      current = [];
      bytes = 0;
    }
    current.push(answer);
    bytes += size;
  }
  if (current.length > 0 || groups.length === 0) groups.push(current);
  return groups.map((answers, i) => ({
    ...payload,
    answers,
    final: i === groups.length - 1 ? payload.final : false,
  }));
}

/**
 * Nộp một lượt (final) hoặc ghi dần từng câu của phiên luyện tập (final = false). Lượt lớn được
 * chia nhiều lần gọi (chunkAttemptPayload); kết quả là của lần cuối, `results` gộp mọi lần.
 */
export async function submitAttempt(payload: AttemptPayload): Promise<AttemptResult> {
  let last: AttemptResult | null = null;
  const results: AttemptResult['results'] = [];
  for (const part of chunkAttemptPayload(payload)) {
    const data = await rpc('submit_attempt', { p_payload: part as unknown as Json });
    last = parse(attemptResultSchema, data);
    results.push(...last.results);
  }
  return { ...last!, results };
}

/** Tóm tắt của tôi trong một quiz: số lượt, điểm, câu sai còn lại, câu đánh dấu. */
export async function getMyQuizSummary(itemId: string): Promise<QuizSummary> {
  return parse(quizSummarySchema, await rpc('my_quiz_summary', { p_quiz_id: itemId }));
}

export async function getMyWrongQuestions(itemId: string): Promise<string[]> {
  return parse(wrongIdsSchema, await rpc('my_wrong_questions', { p_quiz_id: itemId }));
}

/** Đặt cờ đánh dấu của một câu (idempotent). Trả giá trị mới. */
export async function setQuestionFlag(questionId: string, flagged: boolean): Promise<boolean> {
  const data = await rpc('toggle_flag', { p_question_id: questionId, p_flagged: flagged });
  return parse(z.boolean(), data);
}

/** Xoá danh sách câu sai (của một quiz, hoặc mọi quiz khi null). Giữ số liệu thống kê. */
export async function resetMyWrong(itemId: string | null): Promise<number> {
  const data = await rpc('reset_my_wrong', itemId === null ? {} : { p_quiz_id: itemId });
  return parse(count, data);
}

/** Xoá tiến độ của một mục (quiz / bài học), hoặc toàn bộ khi null. */
export async function deleteMyProgress(itemId: string | null): Promise<DeleteProgressResult> {
  const data = await rpc('delete_my_progress', itemId === null ? {} : { p_item_id: itemId });
  return parse(deleteProgressResultSchema, data);
}

/** Đưa câu sai đã lưu trên trình duyệt (khách) lên tài khoản (P5-05). */
export async function importGuestProgress(p: GuestImportPayload): Promise<ImportGuestResult> {
  const data = await rpc('import_guest_progress', { p_payload: p as unknown as Json });
  return parse(importGuestResultSchema, data);
}

export async function getMyProgress(): Promise<ProgressOverview> {
  return parse(progressOverviewSchema, await rpc('my_progress', {}));
}

/** Tiến độ của một người (admin, hoặc chính mình). */
export async function getUserProgress(userId: string): Promise<ProgressOverview> {
  return parse(progressOverviewSchema, await rpc('user_progress', { p_user_id: userId }));
}

export async function getMySpaceProgress(spaceId: string): Promise<SpaceItemProgress[]> {
  const data = await rpc('my_space_progress', { p_space_id: spaceId });
  return parse(spaceProgressSchema, data).items;
}

/** Thống kê một quiz cho người soạn; danh sách người làm chỉ có khi là admin (D-20). */
export async function getQuizStats(itemId: string): Promise<QuizStats> {
  return parse(quizStatsSchema, await rpc('quiz_stats', { p_quiz_id: itemId }));
}

/** Vị trí đọc của tôi trong một bài học; chưa có thì null. */
export async function getMyLessonProgress(itemId: string): Promise<LessonProgress | null> {
  const data = await rpc('my_lesson_progress', { p_item_id: itemId });
  return parse(lessonProgressSchema.nullable(), data);
}

/** Ghi vị trí đọc; `position` null = giữ vị trí cũ; `completed` true / false / không đổi. */
export async function saveLessonProgress(
  itemId: string,
  position: LessonPosition | null,
  completed?: boolean,
): Promise<LessonProgress> {
  const data = await rpc('save_lesson_progress', {
    p_item_id: itemId,
    p_position: position as unknown as Json,
    ...(completed === undefined ? {} : { p_completed: completed }),
  });
  return parse(lessonProgressSchema, data);
}

/** Số câu tối đa của một lượt "Ôn tập đến hạn" (server kẹp p_limit vào 1..2000). */
export const DUE_SESSION_LIMIT = 200;

/** Quiz còn câu đến hạn ôn của tôi (thẻ "Hôm nay cần ôn" ở /me), quá hạn lâu nhất trước, ≤ 50. */
export async function getMyDueSummary(): Promise<DueQuiz[]> {
  return parse(dueSummarySchema, await rpc('my_due_summary', {}));
}

/** Id câu đến hạn ôn của tôi trong một quiz, quá hạn lâu nhất trước. */
export async function getMyDueQuestions(
  itemId: string,
  limit: number = DUE_SESSION_LIMIT,
): Promise<string[]> {
  const data = await rpc('my_due_questions', { p_quiz_id: itemId, p_limit: limit });
  return parse(dueQuestionsSchema, data);
}

/** Lịch ôn của tôi trong một quiz: số câu đến hạn, số câu có lịch, lần ôn tới. */
export async function getMyReviewStatus(itemId: string): Promise<ReviewStatus> {
  return parse(reviewStatusSchema, await rpc('my_review_status', { p_quiz_id: itemId }));
}

// ---- Hook ----------------------------------------------------------------------------

/** Nộp lượt. Không tự invalidate: kho tiến độ của trang quiz quyết định khi nào tải lại. */
export function useSubmitAttempt() {
  return useMutation({ mutationFn: submitAttempt });
}

export function useMyQuizSummary(itemId: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.progress.quiz(itemId),
    queryFn: () => getMyQuizSummary(itemId),
    enabled: enabled && itemId !== '',
    staleTime: 30_000,
  });
}

export interface SetFlagVars {
  questionId: string;
  flagged: boolean;
}

/** Đánh dấu câu: cập nhật lạc quan flagged_ids trong tóm tắt quiz, lỗi thì trả lại như cũ. */
export function useSetQuestionFlag(itemId: string) {
  const queryClient = useQueryClient();
  const key = queryKeys.progress.quiz(itemId);
  const patch = (questionId: string, flagged: boolean) =>
    queryClient.setQueryData<QuizSummary>(key, (old) => {
      if (!old) return old;
      const has = old.flagged_ids.includes(questionId);
      if (has === flagged) return old;
      return {
        ...old,
        flagged_ids: flagged
          ? [...old.flagged_ids, questionId]
          : old.flagged_ids.filter((id) => id !== questionId),
      };
    });
  return useMutation({
    // Chạy lần lượt theo quiz: bật / tắt nhanh không về server lệch thứ tự (lần cuối thắng).
    scope: { id: `progress-flag:${itemId}` },
    mutationFn: (v: SetFlagVars) => setQuestionFlag(v.questionId, v.flagged),
    onMutate: async (v) => {
      const previous = queryClient.getQueryData<QuizSummary>(key);
      // Chưa có dữ liệu thì không huỷ lần tải đầu (huỷ khi chưa có data làm query kẹt ở pending).
      if (previous !== undefined) await queryClient.cancelQueries({ queryKey: key });
      patch(v.questionId, v.flagged);
      return { previous };
    },
    onError: (_error, _v, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSuccess: (flagged, v) => patch(v.questionId, flagged),
  });
}

export function useResetMyWrong() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: resetMyWrong,
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.progress.all }),
  });
}

export function useDeleteMyProgress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: deleteMyProgress,
    onSettled: () => {
      // Server xoá luôn các bài thi đã nộp: bỏ cả bài đã mở, kẻo bấm Quay lại vẫn thấy.
      queryClient.removeQueries({ queryKey: queryKeys.exams.reviewAll });
      queryClient.removeQueries({ queryKey: queryKeys.exams.pastPaperAll });
      void queryClient.invalidateQueries({ queryKey: queryKeys.exams.historyAll });
      return queryClient.invalidateQueries({ queryKey: queryKeys.progress.all });
    },
  });
}

export function useImportGuestProgress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: importGuestProgress,
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKeys.progress.all }),
  });
}

export function useMyProgress(enabled = true) {
  return useQuery({
    queryKey: queryKeys.progress.mine,
    queryFn: getMyProgress,
    enabled,
  });
}

export function useUserProgress(userId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.progress.user(userId ?? ''),
    queryFn: () => getUserProgress(userId!),
    enabled: Boolean(userId),
  });
}

export function useMySpaceProgress(spaceId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.progress.space(spaceId ?? ''),
    queryFn: () => getMySpaceProgress(spaceId!),
    enabled: enabled && Boolean(spaceId),
    staleTime: 30_000,
  });
}

export function useQuizStats(itemId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.progress.quizStats(itemId ?? ''),
    queryFn: () => getQuizStats(itemId!),
    enabled: enabled && Boolean(itemId),
  });
}

export function useMyLessonProgress(itemId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.progress.lesson(itemId ?? ''),
    queryFn: () => getMyLessonProgress(itemId!),
    enabled: enabled && Boolean(itemId),
    staleTime: 30_000,
  });
}

export interface SaveLessonVars {
  position: LessonPosition | null;
  completed?: boolean;
}

/**
 * Ghi vị trí đọc (client tự giãn nhịp 10 s). Đổi trạng thái "đã đọc xong" thì trang Tiến độ và
 * danh sách mục của không gian phải tải lại.
 */
export function useSaveLessonProgress(itemId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: SaveLessonVars) => saveLessonProgress(itemId, v.position, v.completed),
    onSuccess: (data, v) => {
      queryClient.setQueryData(queryKeys.progress.lesson(itemId), data);
      if (v.completed !== undefined) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.progress.mine });
        void queryClient.invalidateQueries({ queryKey: queryKeys.progress.spaceAll });
      }
    },
  });
}

/**
 * Câu đến hạn theo đồng hồ (câu sai đến hạn sau 10 phút), không chỉ khi có ghi: thẻ ở /me và màn
 * Thiết lập tự tải lại mỗi phút khi trang đang mở (tab ẩn thì dừng) và khi quay lại tab.
 */
export const DUE_REFRESH_MS = 60_000;

export function useMyDueSummary(enabled = true) {
  return useQuery({
    queryKey: queryKeys.progress.dueSummary,
    queryFn: getMyDueSummary,
    enabled,
    staleTime: 30_000,
    refetchInterval: DUE_REFRESH_MS,
    refetchOnWindowFocus: true,
  });
}

export function useMyDueQuestions(itemId: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.progress.due(itemId),
    queryFn: () => getMyDueQuestions(itemId),
    enabled: enabled && itemId !== '',
    staleTime: 30_000,
    refetchInterval: DUE_REFRESH_MS,
    refetchOnWindowFocus: true,
  });
}

export function useMyReviewStatus(itemId: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.progress.review(itemId),
    queryFn: () => getMyReviewStatus(itemId),
    enabled: enabled && itemId !== '',
    staleTime: 30_000,
  });
}
