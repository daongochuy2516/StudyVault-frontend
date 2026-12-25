// Bài thi chấm trên máy chủ (023_exam_grading, D-51): đổi qua lại giữa phiên làm bài trên máy
// (engine Session) và dữ liệu của start_exam / submit_exam / get_exam_review. Hàm thuần.
import type {
  ExamAnswer,
  ExamResult,
  ExamServerState,
  ExamStart,
  StartExamInput,
  SubmitExamInput,
} from '../../../api/exams';
import { examResultKey } from '../../../api/exams';
import {
  elapsedSec,
  isBlank,
  loadSession,
  type Choice,
  type ExamGrade,
  type ExamState,
  type SavedSession,
  type Session,
  type StorageLike,
} from '../engine';
import {
  attemptConfig,
  MAX_DURATION_S,
  MAX_OPTION_CHOICES,
  MAX_TEXT_CHOICE,
} from '../progress/payload';
import type { KeyEntry } from '../types';

/** Giới hạn thời gian server nhận (giây). */
export const EXAM_TIME_MIN_S = 60;
export const EXAM_TIME_MAX_S = 36_000;

/** Phiên thi chấm trên máy chủ (trang người học). */
export function isServerExam(session: Session | null | undefined): session is Session & {
  exam: ExamState;
} {
  return Boolean(session && session.config.mode === 'exam' && session.exam);
}

/** Bài thi cố định thời gian đang làm dở: giờ chạy trên server, không bỏ / mở bài khác được. */
export function isStrictOpen(session: Session | null | undefined): boolean {
  return isServerExam(session) && session.finishedAt === null && session.exam.strict === true;
}

/** Câu trả lời gửi lên submit_exam: mọi câu của phiên theo thứ tự làm, bỏ trống = null. */
export function examAnswers(session: Session): ExamAnswer[] {
  return session.questionOrder.map((q) => {
    const choice = Object.hasOwn(session.answers, q) ? session.answers[q] : undefined;
    if (choice === undefined || isBlank(choice)) return { q, c: null };
    return {
      q,
      c:
        typeof choice === 'string'
          ? choice.slice(0, MAX_TEXT_CHOICE)
          : choice.slice(0, MAX_OPTION_CHOICES),
    };
  });
}

function timeLimit(session: Session): number | null {
  const sec = session.config.timeLimitSec;
  if (sec === null || !Number.isFinite(sec) || sec <= 0) return null;
  return Math.min(Math.max(Math.round(sec), EXAM_TIME_MIN_S), EXAM_TIME_MAX_S);
}

/**
 * Thân start_exam của phiên: tài khoản gửi `client_id` = attemptId; khách gửi bí mật của phiên.
 */
export function examStartInput(session: Session): StartExamInput {
  const input: StartExamInput = {
    quiz_id: session.itemId,
    question_ids: session.questionOrder,
    time_limit_s: timeLimit(session),
    config: attemptConfig(session.config),
  };
  if (session.exam?.secret) input.secret = session.exam.secret;
  else if (session.attemptId) input.client_id = session.attemptId;
  return input;
}

/**
 * Thân nộp bài (submitExamChunked). Chưa có session_id (bắt đầu offline, hoặc phiên cũ đã bị dọn):
 * gửi kèm các trường của start_exam + started_at để server tạo muộn (time_unverified).
 */
export function examSubmitInput(
  session: Session,
  now: number = Date.now(),
): SubmitExamInput & { resume?: { session_id: string; sent: number } } {
  const exam = session.exam;
  const input: SubmitExamInput & { resume?: { session_id: string; sent: number } } = {
    answers: examAnswers(session),
    duration_s: Math.min(Math.max(elapsedSec(session, now), 0), MAX_DURATION_S),
  };
  if (exam?.secret) input.secret = exam.secret;
  if (exam?.sessionId) {
    input.session_id = exam.sessionId;
    if (exam.sent && exam.sent > 0) input.resume = { session_id: exam.sessionId, sent: exam.sent };
  } else {
    input.start = {
      ...examStartInput(session),
      started_at: new Date(session.startedAt).toISOString(),
    };
  }
  return input;
}

/**
 * Tab này đang mở một bài thi trên server mà bản lưu trên máy do tab khác ghi sau lần cuối của tab này
 * (`since`): trả bản lưu đó, null khi không có. Mỗi mục chỉ có một bản lưu, nên tab để quên theo tab vừa
 * ghi (kể cả khi tab đó đã nộp hay mở bài khác) thay vì ghi đè câu trả lời cũ lên.
 */
export function newerSavedExam(
  storage: StorageLike,
  session: Session | null,
  owner: string,
  since: number,
): SavedSession | null {
  if (!isServerExam(session) || session.exam.status !== 'open' || !session.exam.sessionId)
    return null;
  const saved = loadSession(storage, session.itemId, owner);
  return saved && saved.savedAt > since ? saved : null;
}

/** Bản lưu trên máy vẫn là của lần làm này: tab khác đã mở bài mới hơn thì không được ghi đè. */
export function ownsSavedSession(storage: StorageLike, session: Session, owner: string): boolean {
  const saved = loadSession(storage, session.itemId, owner);
  return !saved || saved.session.attemptId === session.attemptId;
}

/** Lệch dưới mức này coi như khớp (độ trễ mạng), khỏi chỉnh đồng hồ. */
export const CLOCK_TOLERANCE_MS = 1500;

/** Mili giây còn lại theo server; null = không giới hạn. */
export function serverRemainingMs(
  state: Pick<ExamServerState, 'deadline_at' | 'server_now'>,
): number | null {
  if (state.deadline_at === null) return null;
  const ms = Date.parse(state.deadline_at) - Date.parse(state.server_now);
  return Number.isFinite(ms) ? ms : null;
}

/**
 * Chỉnh đồng hồ của phiên theo server: dời `startedAt` (giờ máy) sao cho thời gian còn lại bằng của
 * server, nên đồng hồ và engine không cần biết giờ server. Đồng hồ máy sai hay bị đổi không ảnh hưởng.
 */
export function applyServerClock(
  session: Session,
  state: Pick<ExamServerState, 'deadline_at' | 'server_now'> & { time_limit_s?: number | null },
  now: number = Date.now(),
): Session {
  const remaining = serverRemainingMs(state);
  const limit = state.time_limit_s ?? null;
  if (remaining === null || limit === null) return session;
  const startedAt = Math.round(now + remaining - limit * 1000);
  if (
    session.config.timeLimitSec === limit &&
    Math.abs(startedAt - session.startedAt) < CLOCK_TOLERANCE_MS
  )
    return session;
  return { ...session, startedAt, config: { ...session.config, timeLimitSec: limit } };
}

/**
 * Phiên vừa được server mở (start_exam): ghi session_id, bỏ câu server không nhận (không còn trong
 * quiz), lấy giờ của server. Server trả `submitted` (dùng lại khoá của phiên đã nộp) thì nơi gọi mở màn
 * xem lại.
 */
export function applyExamStart(
  session: Session,
  start: ExamStart,
  now: number = Date.now(),
): Session {
  const accepted = new Set(start.question_ids);
  const order = session.questionOrder.filter((q) => accepted.has(q));
  const questionOrder = order.length > 0 ? order : session.questionOrder;
  const exam = { ...(session.exam ?? { status: 'open' as const }) };
  // Mở lại phiên đã bị dọn: phần đã gửi thuộc phiên cũ.
  if (exam.sessionId !== start.session_id) delete exam.sent;
  return {
    ...applyServerClock(session, start, now),
    questionOrder,
    current: Math.min(session.current, Math.max(0, questionOrder.length - 1)),
    exam: {
      ...exam,
      sessionId: start.session_id,
      ...(start.strict ? { strict: true } : {}),
    },
  };
}

/** Kết quả chấm → phần lưu kèm phiên (không có đáp án, lời giải). */
export function gradeFromResult(result: ExamResult): ExamGrade {
  const grade: ExamGrade = {
    sessionId: result.session_id,
    submittedAt: result.submitted_at,
    correct: result.correct,
    wrong: result.wrong,
    blank: result.blank,
    total: result.total,
    scorePct: result.score_pct,
    durationS: result.duration_s,
    late: result.late,
    timeUnverified: result.time_unverified,
    ...(result.auto_submitted ? { autoSubmitted: true } : {}),
    reveal: result.reveal,
  };
  if (result.reveal) {
    const ok: Record<string, boolean | null> = {};
    for (const r of result.results) ok[r.q] = r.ok ?? null;
    grade.ok = ok;
    grade.perSection = result.per_section.map((s) => ({
      sectionId: s.section_id,
      correct: s.correct,
      wrong: s.wrong,
      blank: s.blank,
      total: s.total,
    }));
  }
  return grade;
}

/** Đáp án được mở trong kết quả (rỗng khi công tắc tắt), dạng danh sách để lưu IndexedDB. */
export function revealedEntries(result: ExamResult): KeyEntry[] {
  return Object.values(examResultKey(result));
}

/** Lựa chọn server đã chấm (bỏ câu trống). */
export function gradedChoices(result: ExamResult): Record<string, Choice> {
  const answers: Record<string, Choice> = {};
  for (const r of result.results) if (r.c !== null) answers[r.q] = r.c;
  return answers;
}

/**
 * Phiên đã chấm: ghi kết quả (bỏ tiến độ gửi dở). Server nộp thay lúc hết giờ thì chỉ chấm câu đã lưu:
 * lấy lựa chọn của server, kẻo màn xem lại hiện câu trả lời không được tính.
 */
export function withGrade(session: Session, result: ExamResult): Session {
  const { sent: _sent, failure: _failure, ...exam } = session.exam ?? { status: 'open' as const };
  return {
    ...session,
    ...(result.auto_submitted ? { answers: gradedChoices(result) } : {}),
    exam: {
      ...exam,
      status: 'graded',
      sessionId: result.session_id,
      grade: gradeFromResult(result),
    },
  };
}

/** Hai kết quả lưu kèm phiên giống nhau (xem lại trả lại đúng kết quả cũ thì khỏi ghi). */
export function sameGrade(a: ExamGrade | undefined, b: ExamGrade): boolean {
  return a !== undefined && JSON.stringify(a) === JSON.stringify(b);
}
