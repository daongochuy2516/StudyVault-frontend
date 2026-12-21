// Dựng thân gửi submit_attempt từ phiên làm bài. Hàm thuần (test ở payload.test.ts).
import type { AttemptAnswer, AttemptPayload } from '../../../api/progress';
import { elapsedSec, type Session, type SessionConfig } from '../engine';

/**
 * Cấu hình phiên lưu kèm lượt làm (attempts.config, server giới hạn 4 KB). Bỏ danh sách
 * onlyQuestionIds (làm lại 2000 câu sai sẽ vượt giới hạn), chỉ giữ số câu `onlyCount`.
 * Khoảng có đầu mở (NaN / số nguyên an toàn) thành null để JSON đọc lại không đổi nghĩa.
 */
export function attemptConfig(config: SessionConfig): Record<string, unknown> {
  const { onlyQuestionIds, range, ...rest } = config;
  const out: Record<string, unknown> = { ...rest };
  out.range =
    range === null
      ? null
      : {
          from: Number.isSafeInteger(range.from) && range.from > 0 ? range.from : null,
          to:
            Number.isSafeInteger(range.to) && range.to < Number.MAX_SAFE_INTEGER ? range.to : null,
        };
  if (onlyQuestionIds) out.onlyCount = onlyQuestionIds.length;
  return out;
}

export interface AttemptPayloadOptions {
  /** true = nộp bài (gửi mọi câu của phiên); false = ghi dần các câu vừa chấm (luyện tập). */
  final: boolean;
  /** Ghi dần: chỉ các câu này. Bỏ qua khi final. */
  questionIds?: readonly string[];
}

/** Giới hạn của submit_attempt cho một lựa chọn (vượt thì server từ chối cả lượt). */
export const MAX_TEXT_CHOICE = 500;
export const MAX_OPTION_CHOICES = 10;
/** Thời lượng tối đa server lưu (7 ngày); tab để mở lâu hơn thì kẹp lại. */
export const MAX_DURATION_S = 604_800;

function toAnswer(session: Session, q: string): AttemptAnswer {
  const choice = Object.hasOwn(session.answers, q) ? session.answers[q] : undefined;
  const answer: AttemptAnswer = {
    q,
    c:
      choice === undefined
        ? null
        : typeof choice === 'string'
          ? choice.slice(0, MAX_TEXT_CHOICE)
          : choice.slice(0, MAX_OPTION_CHOICES),
  };
  if (session.flagged.includes(q)) answer.f = true;
  return answer;
}

/** Thân submit_attempt. Phiên chưa có attemptId (không nên xảy ra) thì ném lỗi. */
export function buildAttemptPayload(
  session: Session,
  opts: AttemptPayloadOptions,
  now: number = Date.now(),
): AttemptPayload {
  if (!session.attemptId) throw new Error('Phiên chưa có attemptId');
  const inSession = new Set(session.questionOrder);
  const ids = opts.final
    ? session.questionOrder
    : [...new Set(opts.questionIds ?? [])].filter((id) => inSession.has(id));
  return {
    quiz_id: session.itemId,
    client_id: session.attemptId,
    mode: session.config.mode,
    final: opts.final,
    config: attemptConfig(session.config),
    answers: ids.map((q) => toAnswer(session, q)),
    duration_s: Math.min(Math.max(elapsedSec(session, now), 0), MAX_DURATION_S),
    started_at: new Date(session.startedAt).toISOString(),
  };
}
