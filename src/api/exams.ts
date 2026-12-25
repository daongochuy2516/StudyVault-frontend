import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import { z } from 'zod';
import { answerKeyFrom, type AnswerKey, type KeyEntry } from '../features/quiz/types';
import { ApiError } from './errors';
import { queryKeys } from './keys';
import { quizContentSchema, toSheetContent } from './quizSchemas';
import { callRpc } from './untyped';

// Bài thi chấm trên máy chủ (023_exam_grading, D-51). Mở phiên bằng start_exam (quiz cả hai: offline
// thì tạo muộn lúc nộp; quiz chỉ thi: đề nằm trong phản hồi start_exam, lấy lại bằng get_exam_paper,
// D-74), nộp bằng
// submit_exam (≤ 500 câu mỗi lần, phần lưu nháp không trả điểm), xem lại bằng get_exam_review.
// Đáp án / lời giải chỉ có sau khi nộp và khi công tắc showExplanationInExam bật (server đọc lúc xem).
// RPC chưa có trong database.types.ts (sinh lại sau khi 023 lên prod): gọi qua callRpc, mọi kết
// quả qua zod.

/** Số câu tối đa mỗi lần gọi submit_exam (server từ chối nhiều hơn: too_large). */
export const EXAM_ANSWERS_PER_CALL = 500;
/** Số câu tối đa của một phiên thi. */
export const EXAM_MAX_QUESTIONS = 2000;

const choiceSchema = z.union([z.string(), z.array(z.string())]).nullable();
const answerSchema = z.union([z.string(), z.array(z.string())]);

/** Đề của một phiên thi: như phiếu thi, chỉ các câu trong phiên (035, D-74). */
const examPaperSchema = quizContentSchema.transform(toSheetContent);
export type ExamPaper = z.infer<typeof examPaperSchema>;

export const examStartSchema = z.object({
  session_id: z.string(),
  started_at: z.string(),
  deadline_at: z.string().nullable(),
  server_now: z.string(),
  question_ids: z.array(z.string()),
  quiz_id: z.string().optional(),
  time_limit_s: z.number().int().nullable().optional(),
  /** Phiên tạo muộn lúc nộp (bắt đầu offline): thời gian do máy khách báo. */
  time_unverified: z.boolean().optional(),
  /**
   * Phiên đã nộp rồi (cùng client_id / bí mật được dùng lại, vd. khôi phục bản nháp cũ): đừng cho
   * làm lại, mở thẳng màn xem lại (get_exam_review).
   */
  submitted: z.boolean().optional(),
  /** Quiz cố định thời gian (030): server giữ giờ, quá hạn chỉ chấm câu đã lưu. */
  strict: z.boolean().optional(),
  /** Đề của các câu trong phiên (035), chỉ khi xin `paper`. Không có đáp án. */
  content: examPaperSchema.optional(),
});
export type ExamStart = z.infer<typeof examStartSchema>;

/** exam_state (030): giờ của phiên theo đồng hồ server. */
export const examStateSchema = z.object({
  session_id: z.string(),
  deadline_at: z.string().nullable(),
  time_limit_s: z.number().int().nullable(),
  server_now: z.string(),
  strict: z.boolean(),
  submitted: z.boolean(),
});
export type ExamServerState = z.infer<typeof examStateSchema>;

export const examSaveSchema = z.object({
  session_id: z.string(),
  final: z.literal(false),
  saved: z.number().int(),
  /** Số lần lưu nháp đã dùng của phiên (server giới hạn, quá thì too_large detail `saves`). */
  saves: z.number().int().optional(),
  deadline_at: z.string().nullable().optional(),
  server_now: z.string().optional(),
});
export type ExamSave = z.infer<typeof examSaveSchema>;

const examResultItemSchema = z.object({
  q: z.string(),
  c: choiceSchema,
  /** Chỉ khi công tắc bật. */
  ok: z.boolean().nullable().optional(),
  answer: answerSchema.nullable().optional(),
  explanation_md: z.string().nullable().optional(),
});
export type ExamResultItem = z.infer<typeof examResultItemSchema>;

const assetPathSchema = z.object({ name: z.string(), storage_path: z.string() });

export const examResultSchema = z.object({
  session_id: z.string(),
  quiz_id: z.string(),
  attempt_id: z.string().nullable(),
  final: z.literal(true),
  replayed: z.boolean(),
  submitted_at: z.string(),
  late: z.boolean(),
  time_unverified: z.boolean(),
  /** Server nộp thay vì hết giờ (030): chỉ chấm câu đã lưu trên server. */
  auto_submitted: z.boolean().optional(),
  duration_s: z.number().int().nullable(),
  correct: z.number().int(),
  wrong: z.number().int(),
  blank: z.number().int(),
  total: z.number().int(),
  score_pct: z.number(),
  reveal: z.boolean(),
  results: z.array(examResultItemSchema),
  per_section: z.array(
    z.object({
      section_id: z.string(),
      correct: z.number().int(),
      wrong: z.number().int(),
      blank: z.number().int(),
      total: z.number().int(),
    }),
  ),
  assets: z.array(assetPathSchema),
});
export type ExamResult = z.infer<typeof examResultSchema>;

export const revealedAnswersSchema = z.object({
  reveal: z.boolean(),
  answers: z.array(
    z.object({ q: z.string(), answer: answerSchema, explanation_md: z.string().nullable() }),
  ),
  assets: z.array(assetPathSchema),
});
export type RevealedAnswers = z.infer<typeof revealedAnswersSchema>;

/**
 * Lần gọi submit_exam không phải lần cuối: thường là lưu nháp, nhưng phiên đã nộp rồi (lần nộp trước
 * đã commit mà mất phản hồi, gọi lại cả hàm) thì server trả lại kết quả chấm (`final: true`,
 * `replayed: true`) bất kể cờ `final` gửi lên.
 */
const examSaveOrResultSchema = z.discriminatedUnion('final', [examSaveSchema, examResultSchema]);

/**
 * Mã lỗi khi phản hồi của server sai dạng (zod). Không phải lỗi của dữ liệu gửi lên: server có thể
 * đã làm xong (vd. đã chấm), nên coi như lỗi mạng (thử lại, nhờ idempotent), không bỏ bài.
 */
export const BAD_RESPONSE = 'bad_response';

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ApiError(BAD_RESPONSE, undefined, { cause: parsed.error });
  return parsed.data;
}

// ---- Bí mật của khách -----------------------------------------------------------------------

const SECRET_RE = /^[0-9a-f]{64}$/;

/** Bí mật 64 hex cho phiên thi của khách (server chỉ giữ sha256). Không bao giờ chứa đáp án. */
export function newExamSecret(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function isExamSecret(value: unknown): value is string {
  return typeof value === 'string' && SECRET_RE.test(value);
}

// ---- start_exam -----------------------------------------------------------------------------

/**
 * Thân start_exam. Tài khoản gửi `client_id` (uuid, khoá idempotent); khách gửi `secret`
 * (newExamSecret(), khoá idempotent của khách). `question_ids` 1..2000, theo thứ tự làm bài.
 */
export interface StartExamInput {
  quiz_id: string;
  client_id?: string;
  secret?: string;
  question_ids: readonly string[];
  /** Giây; null = không giới hạn (server nhận 60..36000). */
  time_limit_s: number | null;
  /** Cấu hình phiên (≤ 4 KB, như attempts.config). */
  config: Record<string, unknown>;
  /** Quiz chỉ thi: xin đề của phiên ngay trong phản hồi (035, D-74). */
  paper?: boolean;
}

function startBody(input: StartExamInput): Record<string, unknown> {
  const body: Record<string, unknown> = {
    quiz_id: input.quiz_id,
    question_ids: [...input.question_ids],
    time_limit_s: input.time_limit_s,
    config: input.config,
    // Trang này theo giờ server và tự lưu câu trả lời: điều kiện để mở bài thi cố định thời gian (030).
    strict: true,
  };
  if (input.client_id) body.client_id = input.client_id;
  if (input.secret) body.secret = input.secret;
  if (input.paper) body.paper = true;
  return body;
}

/**
 * Mở phiên thi (online). Quiz chỉ luyện tập → forbidden detail `mode_not_allowed:exam`; khách thi quiz
 * chỉ tài khoản → forbidden detail `accounts_only`; vượt giới hạn → rate_limited (detail = giây).
 * Xin `paper` mà phản hồi không có đề thì coi như phản hồi hỏng: bấm lại nhận đúng phiên đó.
 */
export async function startExam(input: StartExamInput): Promise<ExamStart> {
  const data = await callRpc('start_exam', { p_payload: startBody(input) });
  const start = parse(examStartSchema, data);
  if (input.paper && !start.content) throw new ApiError(BAD_RESPONSE);
  return start;
}

/**
 * Đề của phiên mình, đang làm hay đã nộp (tải lại trang, xem lại). Phiên người khác / sai bí mật /
 * phiên đã bị dọn → 'not_found'.
 */
export async function getExamPaper(sessionId: string, secret?: string | null): Promise<ExamPaper> {
  const data = await callRpc('get_exam_paper', {
    p_session_id: sessionId,
    p_secret: secret ?? null,
  });
  return parse(z.object({ content: examPaperSchema }), data).content;
}

/** Giờ còn lại của phiên theo server (mở lại trang, có mạng lại). Sai bí mật / hết phiên → not_found. */
export async function getExamState(
  sessionId: string,
  secret?: string | null,
): Promise<ExamServerState> {
  const data = await callRpc('exam_state', { p_session_id: sessionId, p_secret: secret ?? null });
  return parse(examStateSchema, data);
}

// ---- submit_exam ----------------------------------------------------------------------------

/** Một câu gửi lên submit_exam: `c` là lựa chọn (null = bỏ trống), kiểm như submit_attempt. */
export interface ExamAnswer {
  q: string;
  c: string | string[] | null;
}

export interface SubmitExamInput {
  /** Có khi phiên đã mở bằng start_exam (hoặc đã tạo muộn ở lần gọi trước). */
  session_id?: string;
  /** Khách: bí mật của phiên (luôn gửi). */
  secret?: string;
  answers: readonly ExamAnswer[];
  duration_s?: number;
  /**
   * Bắt đầu lúc offline: chưa có session_id, server tạo phiên ngay lúc nộp (time_unverified) với các
   * trường của start_exam + started_at.
   */
  start?: StartExamInput & { started_at: string };
}

function submitBody(
  input: SubmitExamInput,
  answers: readonly ExamAnswer[],
  final: boolean,
  sessionId: string | undefined,
): Record<string, unknown> {
  const body: Record<string, unknown> = sessionId
    ? { session_id: sessionId }
    : input.start
      ? { ...startBody(input.start), started_at: input.start.started_at }
      : {};
  if (input.secret ?? input.start?.secret) body.secret = input.secret ?? input.start?.secret;
  body.answers = answers.map(({ q, c }) => ({ q, c }));
  body.final = final;
  if (input.duration_s !== undefined) body.duration_s = input.duration_s;
  return body;
}

/**
 * Một lần gọi submit_exam. final=false: chỉ lưu nháp (không có điểm), trừ khi phiên đã nộp rồi: khi
 * đó server trả lại kết quả chấm (`final: true`, `replayed: true`).
 */
export async function submitExam(input: SubmitExamInput, final: true): Promise<ExamResult>;
export async function submitExam(
  input: SubmitExamInput,
  final: false,
): Promise<ExamSave | ExamResult>;
export async function submitExam(
  input: SubmitExamInput,
  final: boolean,
): Promise<ExamResult | ExamSave> {
  if (!input.session_id && !input.start)
    throw new ApiError('invalid_input', undefined, { detail: 'session_id' });
  if (input.answers.length > EXAM_ANSWERS_PER_CALL)
    throw new ApiError('too_large', undefined, { detail: 'answers' });
  const data = await callRpc('submit_exam', {
    p_payload: submitBody(input, input.answers, final, input.session_id),
  });
  return final ? parse(examResultSchema, data) : parse(examSaveOrResultSchema, data);
}

/** Chia câu trả lời thành lô ≤ EXAM_ANSWERS_PER_CALL (luôn ít nhất một lô, có thể rỗng). */
export function examAnswerChunks<T>(answers: readonly T[], size = EXAM_ANSWERS_PER_CALL): T[][] {
  if (answers.length === 0) return [[]];
  const out: T[][] = [];
  for (let i = 0; i < answers.length; i += size) out.push(answers.slice(i, i + size));
  return out;
}

/**
 * Nộp bài: các lô trước gửi final=false (lưu nháp, không điểm), lô cuối final=true (chấm, mở đáp án
 * nguyên khối ở lần gọi cuối). Phiên tạo muộn (offline) được tạo ở lô đầu; các lô sau dùng
 * session_id server trả. Gọi lại cả hàm sau lỗi mạng là an toàn (lưu nháp gộp lựa chọn, phiên
 * idempotent theo client_id / bí mật). Phiên đã nộp rồi thì lô nào server cũng trả lại kết quả
 * (`replayed: true`): trả ngay kết quả đó, không gửi các lô còn lại.
 *
 * Mỗi lô nháp tốn một lần lưu nháp của phiên (server giới hạn số lần, quá thì too_large detail
 * `saves`). Khi gọi lại, truyền `resume` (đọc từ `onProgress`: session_id và số câu đầu đã lưu) để
 * không gửi lại các lô đã lưu: lỗi ở lô cuối thì lần gọi lại chỉ còn một lần nộp final.
 */
export async function submitExamChunked(
  input: SubmitExamInput & {
    /** Số câu đầu của `answers` đã lưu nháp lên phiên `session_id` ở lần gọi trước. */
    resume?: { session_id: string; sent: number };
  },
  onProgress?: (sent: number, total: number, sessionId: string) => void,
): Promise<ExamResult> {
  const { resume, ...base } = input;
  const total = base.answers.length;
  const skip = resume ? Math.min(Math.max(Math.floor(resume.sent), 0), total) : 0;
  let sessionId = resume?.session_id ?? base.session_id;
  const lots = examAnswerChunks(base.answers.slice(skip));
  let sent = skip;
  for (let i = 0; i < lots.length - 1; i++) {
    const lot = lots[i]!;
    const out = await submitExam({ ...base, session_id: sessionId, answers: lot }, false);
    sessionId = out.session_id;
    if (out.final) {
      onProgress?.(total, total, out.session_id);
      return out;
    }
    sent += lot.length;
    onProgress?.(sent, total, out.session_id);
  }
  const last = lots[lots.length - 1]!;
  const result = await submitExam({ ...base, session_id: sessionId, answers: last }, true);
  onProgress?.(total, total, result.session_id);
  return result;
}

// ---- Xem lại, kho đáp án ----------------------------------------------------------------------

/**
 * Kết quả của một phiên đã nộp, công tắc đọc lúc xem. Phiên chưa nộp → 'not_submitted'; sai bí mật /
 * phiên người khác / mục không còn xem được → 'not_found'.
 */
export async function getExamReview(
  sessionId: string,
  secret?: string | null,
): Promise<ExamResult> {
  const data = await callRpc('get_exam_review', {
    p_session_id: sessionId,
    p_secret: secret ?? null,
  });
  return parse(examResultSchema, data);
}

export function useExamReview(
  sessionId: string | null | undefined,
  secret?: string | null,
  opts: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: queryKeys.exams.review(sessionId ?? ''),
    queryFn: () => getExamReview(sessionId!, secret),
    enabled: Boolean(sessionId) && (opts.enabled ?? true),
    staleTime: 60_000,
  });
}

/** Kho đáp án của tài khoản (chỉ is_account()): đáp án của các câu đã có trong lần nộp của mình. */
export async function getMyRevealedAnswers(quizId: string): Promise<RevealedAnswers> {
  const data = await callRpc('my_revealed_answers', { p_quiz_id: quizId });
  return parse(revealedAnswersSchema, data);
}

export function useMyRevealedAnswers(
  quizId: string | null | undefined,
  opts: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: queryKeys.exams.reveals(quizId ?? ''),
    queryFn: () => getMyRevealedAnswers(quizId!),
    enabled: Boolean(quizId) && (opts.enabled ?? true),
    staleTime: 60_000,
  });
}

/**
 * Vừa chấm xong một bài thi: danh sách bài đã nộp và kho đáp án (my_revealed_answers) phải hỏi lại.
 * Kho của tài khoản chỉ dùng câu trả lời của server, không gộp bản lưu trên máy.
 */
export function useInvalidateAfterGrading(quizId: string) {
  const qc = useQueryClient();
  return useCallback(() => {
    void qc.invalidateQueries({ queryKey: queryKeys.exams.reveals(quizId) });
    void qc.invalidateQueries({ queryKey: queryKeys.exams.historyAll });
  }, [qc, quizId]);
}

// ---- Bài đã nộp (037, D-75) --------------------------------------------------------------------

const pastExamSchema = z.object({
  session_id: z.string(),
  quiz_id: z.string(),
  item_slug: z.string(),
  title: z.string(),
  space_slug: z.string(),
  space_title: z.string(),
  submitted_at: z.string(),
  score_pct: z.number(),
  correct: z.number().int(),
  wrong: z.number().int(),
  blank: z.number().int(),
  total: z.number().int(),
  duration_s: z.number().int().nullable(),
  late: z.boolean(),
  auto_submitted: z.boolean(),
  time_unverified: z.boolean(),
});
export type PastExam = z.infer<typeof pastExamSchema>;

export const examHistorySchema = z.object({
  /** Mọi bài đã nộp; danh sách chỉ có các bài mới nhất (server trả tối đa 100). */
  total: z.number().int(),
  sessions: z.array(pastExamSchema),
});
export type ExamHistory = z.infer<typeof examHistorySchema>;

/** Bài thi đã nộp của tài khoản (chỉ is_account()), mới nộp trước; `quizId` null = mọi quiz. */
export async function getMyExamHistory(quizId: string | null): Promise<ExamHistory> {
  return parse(examHistorySchema, await callRpc('my_exam_history', { p_quiz_id: quizId }));
}

export function useMyExamHistory(quizId: string | null, opts: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: queryKeys.exams.history(quizId),
    queryFn: () => getMyExamHistory(quizId),
    enabled: opts.enabled ?? true,
    staleTime: 30_000,
  });
}

/** Đề của một bài đã nộp, mở từ danh sách. */
export function usePastExamPaper(sessionId: string) {
  return useQuery({
    queryKey: queryKeys.exams.pastPaper(sessionId),
    queryFn: () => getExamPaper(sessionId),
    staleTime: 60_000,
  });
}

/** Bảng đáp án đã mở từ một kết quả chấm (rỗng khi công tắc tắt). */
export function examResultKey(result: Pick<ExamResult, 'reveal' | 'results'>): AnswerKey {
  if (!result.reveal) return {};
  const entries: KeyEntry[] = [];
  for (const r of result.results) {
    if (r.answer === undefined || r.answer === null) continue;
    entries.push({ q: r.q, answer: r.answer, explanation_md: r.explanation_md ?? null });
  }
  return answerKeyFrom(entries);
}

/** Bảng đáp án từ my_revealed_answers (rỗng khi công tắc tắt). */
export function revealedKey(revealed: RevealedAnswers): AnswerKey {
  return revealed.reveal ? answerKeyFrom(revealed.answers) : {};
}

// ---- Phân loại lỗi --------------------------------------------------------------------------

/**
 * Cách xử lý một lỗi khi chấm / mở phiên:
 * - `network`: chưa biết server đã nhận chưa (mất mạng, lỗi lạ, phản hồi sai dạng, phiên đăng nhập
 *   cần làm mới): giữ bài, thử lại khi có mạng (nộp lại an toàn nhờ idempotent).
 * - `rate_limited`: đợi `retryAfterS` giây rồi thử lại.
 * - `forbidden`: server từ chối hẳn, `reason` = detail (mode_not_allowed:exam, accounts_only,
 *   exam_server_only, online_start_required…; null = không rõ).
 * - `permanent`: mã khác server từ chối hẳn (not_found, invalid_input, too_large, expired,
 *   not_submitted…): gửi lại cũng vậy.
 */
export type ExamErrorClass =
  | { kind: 'network' }
  | { kind: 'rate_limited'; retryAfterS: number }
  | { kind: 'forbidden'; reason: string | null }
  | { kind: 'permanent'; code: string };

/** Giây chờ khi server không báo (hoặc báo sai dạng). */
export const DEFAULT_RETRY_AFTER_S = 60;
const MAX_RETRY_AFTER_S = 86_400;

const TRANSIENT_CODES = new Set(['network', 'unknown', 'unauthorized', BAD_RESPONSE]);

export function classifyExamError(error: unknown): ExamErrorClass {
  if (!(error instanceof ApiError) || TRANSIENT_CODES.has(error.code)) return { kind: 'network' };
  if (error.code === 'rate_limited') {
    const n = error.detail && /^\d+$/.test(error.detail) ? Number(error.detail) : NaN;
    const retryAfterS = Number.isFinite(n)
      ? Math.min(Math.max(Math.ceil(n), 1), MAX_RETRY_AFTER_S)
      : DEFAULT_RETRY_AFTER_S;
    return { kind: 'rate_limited', retryAfterS };
  }
  if (error.code === 'forbidden') return { kind: 'forbidden', reason: error.detail ?? null };
  return { kind: 'permanent', code: error.code };
}
