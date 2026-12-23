import { useCallback, useEffect, useRef, useState } from 'react';
import { classifyExamError, submitExamChunked, type ExamResult } from '../../../api/exams';
import type { Session } from '../engine';
import { examSubmitInput, isServerExam } from './examSession';

/**
 * Trạng thái chấm bài thi trên máy chủ:
 * - `idle`: không có bài chờ chấm.
 * - `grading`: đang gửi (`sent` / `total` câu đã gửi khi bài dài phải chia lô).
 * - `waiting-network`: mất mạng / server không trả lời; giữ bài, thử lại khi có mạng.
 * - `rate-limited`: server bảo đợi; tự thử lại lúc `until` (epoch ms).
 * - `failed`: server từ chối hẳn (`reason` = mã hoặc `mã:detail`), không gửi lại.
 * - `done`: đã chấm.
 */
export type GraderState =
  | { kind: 'idle' }
  | { kind: 'grading'; sent: number; total: number }
  | { kind: 'waiting-network' }
  | { kind: 'rate-limited'; until: number }
  | { kind: 'failed'; reason: string }
  | { kind: 'done' };

/** Server không trả lời mà trình duyệt vẫn báo online: thử lại sau chừng này. */
export const GRADER_RETRY_MS = 30_000;

export interface ExamGraderOptions {
  /** Phiên hiện tại (đọc lúc gửi, luôn bản mới nhất). */
  sessionRef: { readonly current: Session | null };
  /** Ghi phiên (localStorage) khi có session_id / tiến độ lô / kết quả / thất bại. */
  commit: (next: Session) => void;
  /** Chấm xong: phiên trước khi ghi kết quả + kết quả đầy đủ (đáp án được mở chỉ giữ trong bộ nhớ). */
  onGraded: (session: Session, result: ExamResult) => void;
  /** Phiên hiện tại đang chờ chấm (status pending): bắt đầu / tiếp tục chấm. */
  pending: boolean;
}

/** Phần sống suốt vòng đời hook mà vòng chấm (hàm ngoài React) đọc / ghi. */
interface GraderContext {
  sessionRef: { readonly current: Session | null };
  callbacks: { commit: (next: Session) => void; onGraded: ExamGraderOptions['onGraded'] };
  setState: (state: GraderState) => void;
  running: boolean;
  alive: boolean;
  /** session_id đã thử tạo muộn lại (mỗi phiên một lần). */
  lazyRetried: string | null;
  timer: ReturnType<typeof setTimeout> | null;
}

function clearTimer(ctx: GraderContext): void {
  if (ctx.timer !== null) clearTimeout(ctx.timer);
  ctx.timer = null;
}

function sameAttempt(ctx: GraderContext, attemptId: string | undefined) {
  const current = ctx.sessionRef.current;
  return ctx.alive && isServerExam(current) && current.attemptId === attemptId ? current : null;
}

/** Một vòng chấm: gửi bài, xử lý lỗi (hẹn thử lại / tạo muộn / bỏ hẳn). */
async function gradeOnce(ctx: GraderContext): Promise<void> {
  const start = ctx.sessionRef.current;
  if (ctx.running || !isServerExam(start) || start.exam.status !== 'pending') return;
  ctx.running = true;
  clearTimer(ctx);
  const input = examSubmitInput(start);
  ctx.setState({ kind: 'grading', sent: input.resume?.sent ?? 0, total: input.answers.length });
  try {
    const result = await submitExamChunked(input, (sent, total, sessionId) => {
      const current = sameAttempt(ctx, start.attemptId);
      if (!current) return;
      if (sent < total) {
        ctx.callbacks.commit({ ...current, exam: { ...current.exam, sessionId, sent } });
      }
      ctx.setState({ kind: 'grading', sent, total });
    });
    ctx.running = false;
    const current = sameAttempt(ctx, start.attemptId);
    if (!current) return;
    ctx.setState({ kind: 'done' });
    ctx.callbacks.onGraded(current, result);
  } catch (error) {
    ctx.running = false;
    const current = sameAttempt(ctx, start.attemptId);
    if (!current) return;
    const cls = classifyExamError(error);
    if (cls.kind === 'network') {
      ctx.setState({ kind: 'waiting-network' });
      ctx.timer = setTimeout(() => void gradeOnce(ctx), GRADER_RETRY_MS);
      return;
    }
    if (cls.kind === 'rate_limited') {
      const wait = cls.retryAfterS * 1000;
      ctx.setState({ kind: 'rate-limited', until: Date.now() + wait });
      ctx.timer = setTimeout(() => void gradeOnce(ctx), wait);
      return;
    }
    // Phiên trên server không còn (phiên khách bị xoá 12 giờ sau khi tạo, phiên dở của tài khoản
    // sau 30 ngày; prune_exam_data): tạo muộn một lần. Với khách lần tạo muộn tính một lượt trong
    // trần 10 bài / 24 giờ, và phiên mới không còn giờ bắt đầu thật (time_unverified thay vì late).
    const sessionId = current.exam.sessionId;
    if (
      cls.kind === 'permanent' &&
      cls.code === 'not_found' &&
      sessionId &&
      !current.exam.strict &&
      ctx.lazyRetried !== sessionId
    ) {
      ctx.lazyRetried = sessionId;
      const { sessionId: _id, sent: _sent, ...exam } = current.exam;
      ctx.callbacks.commit({ ...current, exam });
      await gradeOnce(ctx);
      return;
    }
    let reason =
      cls.kind === 'forbidden' ? (cls.reason ? `forbidden:${cls.reason}` : 'forbidden') : cls.code;
    // Bài cố định thời gian không tạo muộn lại được (server giữ giờ bắt đầu).
    if (reason === 'not_found' && current.exam.strict) reason = 'not_found:exam_gone';
    ctx.callbacks.commit({
      ...current,
      exam: { ...current.exam, status: 'failed', failure: reason },
    });
    ctx.setState({ kind: 'failed', reason });
  }
}

/**
 * Chấm bài thi đã nộp trên máy: gửi submit_exam (chia lô ≤ 500 câu), thử lại khi có mạng / hết giờ
 * chờ, ghi tiến độ lô để gửi lại không tốn thêm lượt lưu nháp. Phiên chờ chấm từ lần mở trước được
 * chấm lại ngay khi gắn (mở lại trang).
 */
export function useExamGrader({ sessionRef, commit, onGraded, pending }: ExamGraderOptions) {
  const [state, setState] = useState<GraderState>({ kind: 'idle' });
  const ctxRef = useRef<GraderContext>({
    sessionRef,
    callbacks: { commit, onGraded },
    setState,
    running: false,
    alive: true,
    lazyRetried: null,
    timer: null,
  });
  useEffect(() => {
    ctxRef.current.callbacks = { commit, onGraded };
  });

  useEffect(() => {
    const ctx = ctxRef.current;
    ctx.alive = true;
    return () => {
      ctx.alive = false;
      clearTimer(ctx);
    };
  }, []);

  // Có bài chờ chấm (vừa nộp, hoặc mở lại trang khi còn bài chưa chấm): chấm ngay.
  useEffect(() => {
    if (pending) void gradeOnce(ctxRef.current);
  }, [pending]);

  // Có mạng trở lại: thử lại ngay (không đợi hẹn giờ).
  const waiting = state.kind === 'waiting-network';
  useEffect(() => {
    if (!waiting) return;
    const onOnline = () => void gradeOnce(ctxRef.current);
    window.addEventListener('online', onOnline);
    return () => window.removeEventListener('online', onOnline);
  }, [waiting]);

  /** Thử lại ngay (nút "Thử lại"). */
  const retry = useCallback(() => void gradeOnce(ctxRef.current), []);

  return { state, retry };
}
