// Phiên làm bài: hàm thuần, bất biến (mỗi thao tác trả phiên mới). Tham chiếu câu bằng
// question.id, không dùng chỉ số mảng, để sửa quiz không làm hỏng phiên đã lưu (05 §6).

import type { QuestionBase, QuizMode, QuizOption, QuizShape } from '../types';
import { isKeyed } from '../types';
import { type Choice, grade, isBlank } from './grade';
import { mulberry32, shuffle, toSeed } from './rng';

export const SESSION_VERSION = 1;

/** Đáp án có thể vắng (câu phiếu thi chưa mở). */
type QuizAnswerLike = string | string[] | null;

/**
 * Khoảng câu theo số `number`, gồm cả hai đầu. Số đánh lại từ 1 trong mỗi phần, nên màn
 * Thiết lập chỉ đặt khoảng khi đúng một phần (L5).
 */
export interface QuestionRange {
  from: number;
  to: number;
}

export interface SessionConfig {
  mode: QuizMode;
  /** Rỗng = tất cả phần. */
  sectionIds: string[];
  range: QuestionRange | null;
  /** null = tất cả câu trong tập đã lọc. */
  count: number | null;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  /** Chỉ có nghĩa ở thi thử; null = không giới hạn. */
  timeLimitSec: number | null;
  /** Chỉ lấy các câu này (làm lại câu sai). Không có = không lọc; mảng rỗng = không câu nào. */
  onlyQuestionIds?: string[];
  /** Chỉ câu có ít nhất một thẻ trong danh sách (F-46). Không có / rỗng = không lọc. */
  tags?: string[];
  /** Chỉ câu có độ khó trong danh sách; câu chưa đặt độ khó bị loại. Không có / rỗng = không lọc. */
  difficulties?: (1 | 2 | 3)[];
}

export interface Session {
  version: typeof SESSION_VERSION;
  itemId: string;
  /**
   * Mã lượt làm sinh ở trình duyệt (crypto.randomUUID), là `attempts.client_id` khi tài khoản ghi
   * tiến độ lên server: gửi lại / ghi từng câu rồi nộp không bị tính trùng. buildSession không đặt
   * (giữ hàm thuần, tất định); trang quiz gán khi bắt đầu.
   */
  attemptId?: string;
  seed: number;
  config: SessionConfig;
  /** epoch ms. */
  startedAt: number;
  questionOrder: string[];
  /** Hoán vị id phương án theo thứ tự hiển thị (A = phần tử đầu). */
  optionOrder: Record<string, string[]>;
  answers: Record<string, Choice>;
  /** Luyện tập: câu đã chấm / đã lộ đáp án thì khoá, không sửa được nữa. */
  checked: Record<string, boolean>;
  /** Luyện tập: câu bị bỏ qua khi chưa trả lời (đã lộ đáp án, tính là bỏ trống). */
  skipped: string[];
  flagged: string[];
  /** Chỉ số trong questionOrder. */
  current: number;
  finishedAt: number | null;
  /** Nộp tự động vì hết giờ. */
  timedOut: boolean;
  /**
   * Bài thi chấm trên máy chủ (D-51, trang người học). Không có = chấm trên máy (luyện tập, bản xem
   * trước của trình nhập).
   */
  exam?: ExamState;
}

/**
 * Kết quả chấm trên máy chủ lưu kèm phiên (localStorage): điểm, và đúng / sai từng câu khi công tắc
 * bật. Không bao giờ có đáp án hay lời giải (chúng nằm trong IndexedDB, revealStore.ts).
 */
export interface ExamGrade {
  sessionId: string;
  submittedAt: string;
  correct: number;
  wrong: number;
  blank: number;
  total: number;
  scorePct: number;
  durationS: number | null;
  late: boolean;
  timeUnverified: boolean;
  /** Server nộp thay vì hết giờ (quiz cố định thời gian): chỉ chấm câu đã lưu trên server. */
  autoSubmitted?: boolean;
  /** Công tắc showExplanationInExam lúc chấm / lúc xem lại gần nhất. */
  reveal: boolean;
  /** Chỉ khi reveal: id câu → đúng (true) / sai (false) / bỏ trống (null). */
  ok?: Record<string, boolean | null>;
  /** Chỉ khi reveal. */
  perSection?: {
    sectionId: string;
    correct: number;
    wrong: number;
    blank: number;
    total: number;
  }[];
}

/**
 * Trạng thái bài thi chấm trên máy chủ:
 * - `open`: đang làm; `sessionId` có khi start_exam đã xong (bắt đầu offline thì tạo muộn lúc nộp).
 * - `pending`: đã nộp trên máy, chờ chấm (mất mạng, bị giới hạn…); mở lại trang thì chấm tiếp.
 * - `graded`: đã chấm, `grade` có điểm.
 * - `failed`: server từ chối hẳn (`failure` = mã / detail), không gửi lại.
 */
export interface ExamState {
  status: 'open' | 'pending' | 'graded' | 'failed';
  sessionId?: string;
  /** Khách: bí mật 64 hex của phiên (server chỉ giữ sha256). Không bao giờ chứa đáp án. */
  secret?: string;
  /** Quiz cố định thời gian (D-68): server giữ giờ, quá hạn chỉ chấm câu đã lưu. */
  strict?: boolean;
  /** Số câu đầu đã lưu nháp lên `sessionId` (gửi lại không gửi lại các lô đó). */
  sent?: number;
  failure?: string;
  grade?: ExamGrade;
}

// ---- Chọn câu ----------------------------------------------------------------------

/** Câu theo thứ tự gốc: phần (sort_order) rồi sort_order trong phần. Sắp ổn định. */
export function orderedQuestions<Q extends QuestionBase>(quiz: QuizShape<Q>): Q[] {
  const sectionRank = new Map(quiz.sections.map((s) => [s.id, s.sort_order]));
  return quiz.questions
    .map((q, i) => ({ q, i }))
    .sort((a, b) => {
      const sa = sectionRank.get(a.q.section_id) ?? Number.MAX_SAFE_INTEGER;
      const sb = sectionRank.get(b.q.section_id) ?? Number.MAX_SAFE_INTEGER;
      return sa - sb || a.q.sort_order - b.q.sort_order || a.i - b.i;
    })
    .map(({ q }) => q);
}

/**
 * Chuẩn hoá khoảng: đảo nếu ngược; đầu không phải số (ô nhập trống → NaN) thì để mở bằng
 * số nguyên an toàn (không dùng Infinity / NaN vì JSON thành null, phiên lưu sẽ không đọc lại được).
 */
export function normalizeRange(range: QuestionRange | null): QuestionRange | null {
  if (!range) return null;
  const a = Number.isFinite(range.from) ? range.from : Number.MIN_SAFE_INTEGER;
  const b = Number.isFinite(range.to) ? range.to : Number.MAX_SAFE_INTEGER;
  return { from: Math.min(a, b), to: Math.max(a, b) };
}

/** Tập câu sau khi lọc phần, khoảng, onlyQuestionIds (chưa trộn, chưa cắt số câu). */
export function selectPool<Q extends QuestionBase>(quiz: QuizShape<Q>, config: SessionConfig): Q[] {
  const sections = config.sectionIds.length > 0 ? new Set(config.sectionIds) : null;
  const only = config.onlyQuestionIds ? new Set(config.onlyQuestionIds) : null;
  const range = normalizeRange(config.range);
  const tags = config.tags && config.tags.length > 0 ? new Set(config.tags) : null;
  const levels =
    config.difficulties && config.difficulties.length > 0 ? new Set(config.difficulties) : null;
  return orderedQuestions(quiz).filter(
    (q) =>
      (!sections || sections.has(q.section_id)) &&
      (!only || only.has(q.id)) &&
      (!range || (q.number >= range.from && q.number <= range.to)) &&
      (!tags || q.tags.some((tag) => tags.has(tag))) &&
      (!levels || (q.difficulty !== null && levels.has(q.difficulty))),
  );
}

function positiveOrNull(v: number | null): number | null {
  return v !== null && Number.isFinite(v) && v >= 1 ? Math.floor(v) : null;
}

function effectiveCount(poolSize: number, count: number | null): number {
  if (count === null || !Number.isFinite(count) || count < 1) return poolSize;
  return Math.min(Math.floor(count), poolSize);
}

/** Số câu sẽ có trong phiên (hiện ở màn Thiết lập). */
export function plannedCount(quiz: QuizShape<QuestionBase>, config: SessionConfig): number {
  return effectiveCount(selectPool(quiz, config).length, config.count);
}

/** Câu được trộn phương án: chỉ single / multiple, không khoá thứ tự. */
export function canShuffleOptions(question: QuestionBase): boolean {
  return !question.lock_options && (question.type === 'single' || question.type === 'multiple');
}

/**
 * Tạo phiên. Cùng quiz + config + seed → cùng thứ tự câu và phương án.
 * Thứ tự: lọc → trộn câu (nếu bật) → cắt số câu → trộn phương án từng câu.
 */
export function buildSession(
  quiz: QuizShape<QuestionBase>,
  config: SessionConfig,
  seed: number,
  now: number = Date.now(),
): Session {
  const s = toSeed(seed);
  const rng = mulberry32(s);
  const pool = selectPool(quiz, config);
  const ordered = config.shuffleQuestions ? shuffle(pool, rng) : pool;
  const picked = ordered.slice(0, effectiveCount(pool.length, config.count));
  const optionOrder: Record<string, string[]> = {};
  for (const q of picked) {
    const ids = q.options.map((o) => o.id);
    optionOrder[q.id] = config.shuffleOptions && canShuffleOptions(q) ? shuffle(ids, rng) : ids;
  }
  return {
    version: SESSION_VERSION,
    itemId: quiz.item_id,
    seed: s,
    config: {
      ...config,
      sectionIds: [...config.sectionIds],
      range: normalizeRange(config.range),
      // NaN / số âm từ ô nhập → null (JSON không giữ NaN; đọc lại sẽ đổi nghĩa)
      count: positiveOrNull(config.count),
      timeLimitSec: positiveOrNull(config.timeLimitSec),
      ...(config.onlyQuestionIds ? { onlyQuestionIds: [...config.onlyQuestionIds] } : {}),
      ...(config.tags ? { tags: [...config.tags] } : {}),
      ...(config.difficulties ? { difficulties: [...config.difficulties] } : {}),
    },
    startedAt: now,
    questionOrder: picked.map((q) => q.id),
    optionOrder,
    answers: {},
    checked: {},
    skipped: [],
    flagged: [],
    current: 0,
    finishedAt: null,
    timedOut: false,
  };
}

// ---- Thao tác --------------------------------------------------------------------

function isOpen(s: Session): boolean {
  return s.finishedAt === null;
}

function inSession(s: Session, qid: string): boolean {
  return s.questionOrder.includes(qid);
}

/** Luyện tập: câu đã chấm / đã lộ đáp án thì không sửa được. */
export function isLocked(s: Session, qid: string): boolean {
  return s.config.mode === 'practice' && s.checked[qid] === true;
}

export function currentQuestionId(s: Session): string | null {
  return s.questionOrder[s.current] ?? null;
}

/** Ghi lựa chọn (null / rỗng = xoá). Bỏ qua nếu phiên đã nộp hoặc câu đã khoá. */
export function answer(s: Session, qid: string, choice: Choice | null): Session {
  if (!isOpen(s) || !inSession(s, qid) || isLocked(s, qid)) return s;
  const answers = { ...s.answers };
  if (choice === null || isBlank(choice)) delete answers[qid];
  else answers[qid] = typeof choice === 'string' ? choice : [...choice];
  return { ...s, answers };
}

/** Luyện tập: chấm câu (nút "Kiểm tra" của multiple / short_text). Cần đã có lựa chọn. */
export function check(s: Session, qid: string): Session {
  if (!isOpen(s) || s.config.mode !== 'practice' || !inSession(s, qid)) return s;
  if (s.checked[qid] || isBlank(s.answers[qid])) return s;
  return { ...s, checked: { ...s.checked, [qid]: true } };
}

/**
 * Bấm một phương án (hành vi của trietgk1):
 * - single / true_false: luyện tập → chọn và chấm ngay; thi thử → chọn, bấm lại lần nữa thì bỏ chọn
 * - multiple: bật / tắt phương án đó (luyện tập cần check() sau)
 * - short_text: không áp dụng (dùng answer())
 */
export function select(s: Session, question: QuestionBase, optionId: string): Session {
  const qid = question.id;
  if (!question.options.some((o) => o.id === optionId)) return s;
  switch (question.type) {
    case 'single':
    case 'true_false': {
      if (s.config.mode === 'practice') return check(answer(s, qid, optionId), qid);
      return answer(s, qid, s.answers[qid] === optionId ? null : optionId);
    }
    case 'multiple': {
      const before = s.answers[qid];
      const set = new Set(Array.isArray(before) ? before : []);
      if (set.has(optionId)) set.delete(optionId);
      else set.add(optionId);
      // Giữ thứ tự gốc của phương án cho ổn định
      const picked = question.options.map((o) => o.id).filter((id) => set.has(id));
      return answer(s, qid, picked);
    }
    case 'short_text':
      return s;
  }
}

/**
 * Câu tiếp (luyện tập: rời câu là chốt câu đó: chưa trả lời → bỏ qua và lộ đáp án,
 * đã chọn mà chưa kiểm tra → chấm luôn). Ở câu cuối thì đứng yên; UI gọi finish().
 */
export function next(s: Session): Session {
  if (!isOpen(s)) return s;
  let out = s;
  const qid = currentQuestionId(s);
  if (qid && s.config.mode === 'practice' && !s.checked[qid]) {
    const blank = isBlank(s.answers[qid]);
    out = {
      ...s,
      checked: { ...s.checked, [qid]: true },
      skipped: blank && !s.skipped.includes(qid) ? [...s.skipped, qid] : s.skipped,
    };
  }
  const current = Math.min(s.current + 1, Math.max(0, s.questionOrder.length - 1));
  return current === out.current ? out : { ...out, current };
}

/** Bỏ qua = câu tiếp (cùng hành vi với next). */
export const skip = next;

export function prev(s: Session): Session {
  if (!isOpen(s) || s.current <= 0) return s;
  return { ...s, current: s.current - 1 };
}

/** Nhảy tới câu theo chỉ số (lưới câu). Không chốt câu đang đứng. */
export function goto(s: Session, index: number): Session {
  if (s.questionOrder.length === 0 || !Number.isFinite(index)) return s;
  const current = Math.max(0, Math.min(Math.trunc(index), s.questionOrder.length - 1));
  return current === s.current ? s : { ...s, current };
}

export function toggleFlag(s: Session, qid: string): Session {
  if (!isOpen(s) || !inSession(s, qid)) return s;
  const flagged = s.flagged.includes(qid)
    ? s.flagged.filter((id) => id !== qid)
    : [...s.flagged, qid];
  return { ...s, flagged };
}

export function finish(s: Session, now: number = Date.now(), timedOut = false): Session {
  if (!isOpen(s)) return s;
  return { ...s, finishedAt: now, timedOut };
}

// ---- Thời gian ------------------------------------------------------------------

function rawElapsedMs(s: Session, now: number): number {
  return Math.max(0, (s.finishedAt ?? now) - s.startedAt);
}

/** Giây đã làm; có giới hạn thì không vượt giới hạn (nộp tự động có thể trễ một nhịp). */
export function elapsedSec(s: Session, now: number = Date.now()): number {
  const sec = Math.floor(rawElapsedMs(s, now) / 1000);
  const limit = positiveOrNull(s.config.timeLimitSec);
  return limit !== null ? Math.min(sec, limit) : sec;
}

/** Giây còn lại; null = không giới hạn. */
export function remainingSec(s: Session, now: number = Date.now()): number | null {
  const limit = positiveOrNull(s.config.timeLimitSec);
  if (limit === null) return null;
  return Math.max(0, limit - Math.floor(rawElapsedMs(s, now) / 1000));
}

export function isTimeUp(s: Session, now: number = Date.now()): boolean {
  const left = remainingSec(s, now);
  return left !== null && left <= 0;
}

// ---- Hiển thị -------------------------------------------------------------------

/** "A", "B"… theo vị trí hiển thị. */
export function optionLetter(index: number): string {
  return String.fromCharCode(65 + index);
}

/** Phương án theo thứ tự hiển thị của phiên (phương án lạ / thiếu được bỏ / thêm cuối). */
export function displayOptions(s: Session, question: QuestionBase): QuizOption[] {
  const byId = new Map(question.options.map((o) => [o.id, o]));
  const order = s.optionOrder[question.id] ?? [];
  const out: QuizOption[] = [];
  for (const id of order) {
    const o = byId.get(id);
    if (o) {
      out.push(o);
      byId.delete(id);
    }
  }
  return [...out, ...byId.values()];
}

export interface LiveStats {
  total: number;
  /** Câu đã có lựa chọn. */
  answered: number;
  /** Luyện tập: số câu đã chấm đúng / sai. */
  correct: number;
  wrong: number;
  skipped: number;
  flagged: number;
}

/**
 * Thống kê trực tiếp khi làm (L13). Đúng / sai chỉ tính câu đã chấm (luyện tập; câu phiếu thi
 * không có đáp án thì không chấm).
 */
export function liveStats(
  s: Session,
  quiz: QuizShape<QuestionBase & { answer: QuizAnswerLike }>,
): LiveStats {
  const byId = new Map(quiz.questions.map((q) => [q.id, q]));
  let answered = 0;
  let correct = 0;
  let wrong = 0;
  for (const qid of s.questionOrder) {
    const choice = s.answers[qid];
    if (!isBlank(choice)) answered++;
    const q = byId.get(qid);
    if (!q || !s.checked[qid] || !isKeyed(q)) continue;
    const r = grade(q, choice);
    if (r === 'correct') correct++;
    else if (r === 'wrong') wrong++;
  }
  return {
    total: s.questionOrder.length,
    answered,
    correct,
    wrong,
    skipped: s.skipped.length,
    flagged: s.flagged.length,
  };
}
