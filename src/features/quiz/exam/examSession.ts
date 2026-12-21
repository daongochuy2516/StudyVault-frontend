// Bài thi chấm trên máy chủ (023_exam_grading, D-51): đổi qua lại giữa phiên làm bài trên máy
// (engine Session) và dữ liệu của start_exam / submit_exam / get_exam_review. Hàm thuần.
import type {
  ExamAnswer,
  ExamResult,
  ExamStart,
  StartExamInput,
  SubmitExamInput,
} from '../../../api/exams';
import { examResultKey } from '../../../api/exams';
import { elapsedSec, isBlank, type ExamGrade, type ExamState, type Session } from '../engine';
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
 * Phiên vừa được server mở (start_exam): ghi session_id, bỏ câu server không nhận (không còn trong
 * quiz). Server trả `submitted` (dùng lại khoá của phiên đã nộp) thì nơi gọi mở màn xem lại.
 */
export function applyExamStart(session: Session, start: ExamStart): Session {
  const accepted = new Set(start.question_ids);
  const order = session.questionOrder.filter((q) => accepted.has(q));
  const questionOrder = order.length > 0 ? order : session.questionOrder;
  return {
    ...session,
    questionOrder,
    current: Math.min(session.current, Math.max(0, questionOrder.length - 1)),
    exam: { ...(session.exam ?? { status: 'open' }), sessionId: start.session_id },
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

/** Phiên đã chấm: ghi kết quả (bỏ tiến độ gửi dở). */
export function withGrade(session: Session, result: ExamResult): Session {
  const { sent: _sent, failure: _failure, ...exam } = session.exam ?? { status: 'open' as const };
  return {
    ...session,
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
