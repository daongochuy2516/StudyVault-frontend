import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../../../api/errors';
import {
  classifyExamError,
  EXAM_ANSWERS_PER_CALL,
  getExamState,
  submitExam,
  type ExamAnswer,
  type ExamServerState,
} from '../../../api/exams';
import type { Session } from '../engine';
import { applyServerClock, examAnswers, isServerExam, serverRemainingMs } from './examSession';

/** Hỏi lại giờ server trong lúc làm bài. */
export const CLOCK_SYNC_MS = 60_000;
/** Hết giờ trên máy: chờ server xác nhận tối đa chừng này rồi nộp luôn. */
export const TIME_UP_WAIT_MS = 5_000;
/** Lưu câu trả lời: gom thay đổi trong chừng này, và khoảng cách tối thiểu giữa hai lần. */
export const SAVE_DELAY_MS = 2_000;
export const SAVE_GAP_MS = 10_000;
export const SAVE_RETRY_MS = 15_000;
/** Lần lưu treo quá chừng này (mạng yếu, không báo lỗi) coi như mất mạng. */
export const SAVE_TIMEOUT_MS = 15_000;
/** Server báo còn hơn chừng này thì đồng hồ máy chạy sai: làm tiếp. Ít hơn thì nộp. */
const STILL_TIME_MS = 2_000;

export interface ExamClockOptions {
  sessionRef: { readonly current: Session | null };
  session: Session | null;
  commit: (next: Session) => void;
  /** Nộp bài đang làm (true = hết giờ). */
  finish: (timedOut: boolean) => void;
  /** Lấy bản lưu mới hơn do tab khác ghi, nếu có. Gọi trước mọi lần trang tự ghi hoặc tự nộp. */
  adoptSaved: () => void;
}

export interface ExamClock {
  /** Màn làm bài báo hết giờ (QuizTimer). */
  onTimeUp: () => void;
  /** Bài thi cố định thời gian: câu trả lời mới chưa lưu được lên server. */
  unsaved: boolean;
}

interface OpenExam {
  session: Session;
  sessionId: string;
  secret?: string;
}

/** Phiên thi đang làm, đã mở trên server. */
function openExam(session: Session | null): OpenExam | null {
  if (!isServerExam(session) || session.finishedAt !== null || session.exam.status !== 'open')
    return null;
  if (!session.exam.sessionId) return null;
  return { session, sessionId: session.exam.sessionId, secret: session.exam.secret };
}

function online(): boolean {
  return typeof navigator === 'undefined' || navigator.onLine !== false;
}

function within<T>(promise: Promise<T>, ms: number): Promise<T | null> {
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      () => {
        clearTimeout(timer);
        resolve(null);
      },
    );
  });
}

/** Như `promise`, nhưng quá `ms` thì ném lỗi mạng. */
function orNetworkError<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new ApiError('network')), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** Câu trả lời khác bản đã lưu (`saved`: id câu → JSON lựa chọn). */
export function unsavedAnswers(session: Session, saved: ReadonlyMap<string, string>): ExamAnswer[] {
  const answers = examAnswers(session);
  // Vừa mở, chưa trả lời câu nào: không có gì để lưu.
  if (saved.size === 0 && answers.every((a) => a.c === null)) return [];
  return answers.filter((a) => saved.get(a.q) !== JSON.stringify(a.c));
}

/** Không phải JSON nên luôn khác lựa chọn hiện tại. */
const UNKNOWN = '';

/** Phần lưu tự động ngoài React: một lần gửi tại một thời điểm, giãn cách, thử lại. */
class AnswerSaver {
  private readonly saved = new Map<string, string>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private running = false;
  private stopped = false;
  private lastStart = 0;
  private readonly sessionId: string;
  private readonly read: () => OpenExam | null;
  private readonly onUnsaved: (unsaved: boolean) => void;
  private readonly onSubmitted: () => void;

  constructor(
    sessionId: string,
    read: () => OpenExam | null,
    onUnsaved: (unsaved: boolean) => void,
    onSubmitted: () => void,
  ) {
    this.sessionId = sessionId;
    this.read = read;
    this.onUnsaved = onUnsaved;
    this.onSubmitted = onSubmitted;
  }

  private pending(): { exam: OpenExam; answers: ExamAnswer[] } | null {
    const exam = this.read();
    if (this.stopped || exam?.sessionId !== this.sessionId) return null;
    const answers = unsavedAnswers(exam.session, this.saved);
    return answers.length > 0 ? { exam, answers } : null;
  }

  /** Có thay đổi: hẹn lưu (giữ giãn cách với lần trước). Đã hẹn thì thôi, kẻo làm liên tục bị dời mãi. */
  changed(): void {
    if (this.running || this.timer !== null || !this.pending()) return;
    this.schedule(Math.max(SAVE_DELAY_MS, this.lastStart + SAVE_GAP_MS - Date.now()));
  }

  /** Lưu ngay (rời trang, có mạng lại). */
  flush(): void {
    this.schedule(null);
    void this.save();
  }

  stop(): void {
    this.stopped = true;
    this.schedule(null);
  }

  private schedule(delay: number | null): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer =
      delay === null
        ? null
        : setTimeout(() => {
            this.timer = null;
            void this.save();
          }, delay);
  }

  private forget(lot: readonly ExamAnswer[]): void {
    for (const a of lot) this.saved.set(a.q, UNKNOWN);
  }

  private async save(): Promise<void> {
    if (this.running) return;
    const work = this.pending();
    if (!work) return;
    this.running = true;
    this.lastStart = Date.now();
    const lot = work.answers.slice(0, EXAM_ANSWERS_PER_CALL);
    let next: number | null = null;
    let failed = false;
    const request = submitExam(
      { session_id: this.sessionId, secret: work.exam.secret, answers: lot },
      false,
    );
    // Lần gửi đã bị coi là hỏng mà về sau mới tới server có thể đè bản mới hơn: gửi lại các câu đó.
    const settled = () => {
      if (!failed) return;
      this.forget(lot);
      this.changed();
    };
    request.then(settled, settled);
    try {
      const out = await orNetworkError(request, SAVE_TIMEOUT_MS);
      if (this.stopped) return;
      if (out.final) {
        this.onSubmitted();
        return;
      }
      for (const a of lot) this.saved.set(a.q, JSON.stringify(a.c));
      this.onUnsaved(false);
      if (this.pending()) next = SAVE_GAP_MS;
    } catch (error) {
      failed = true;
      if (this.stopped) return;
      // Không rõ server đã nhận chưa: gửi lại cả khi người học đổi về lựa chọn cũ.
      this.forget(lot);
      this.onUnsaved(true);
      const cls = classifyExamError(error);
      if (cls.kind === 'network') next = SAVE_RETRY_MS;
      else if (cls.kind === 'rate_limited') next = cls.retryAfterS * 1000;
      // Bị từ chối hẳn: thôi lưu tự động, lúc nộp vẫn gửi đủ câu trả lời.
      else this.stopped = true;
    } finally {
      this.running = false;
    }
    if (next !== null) this.schedule(next);
  }
}

/**
 * Giờ thi theo server (D-68). Mọi bài thi có giờ đã mở trên server: chỉnh đồng hồ khi mở lại trang, có
 * mạng lại, quay lại tab và mỗi phút. Quiz cố định thời gian (`strict`): thêm lưu câu trả lời lên server
 * trong lúc làm (quá hạn server chỉ chấm câu đã lưu) và tự nộp khi hết giờ dù đang ở màn nào.
 */
export function useExamClock({
  sessionRef,
  session,
  commit,
  finish,
  adoptSaved,
}: ExamClockOptions): ExamClock {
  const callbacks = useRef({ commit, finish, adoptSaved });
  useEffect(() => {
    callbacks.current = { commit, finish, adoptSaved };
  });
  const endingRef = useRef(false);
  /** Phiên có câu chưa lưu được (theo session_id, để phiên sau không thừa hưởng cảnh báo). */
  const [unsavedOf, setUnsavedOf] = useState<string | null>(null);

  const exam = openExam(session);
  const sessionId = exam?.sessionId ?? null;
  const strict = exam?.session.exam?.strict === true;
  const limited = exam !== null && exam.session.config.timeLimitSec !== null;

  const finishNow = useCallback(
    (timedOut: boolean) => {
      const ending = openExam(sessionRef.current)?.sessionId;
      callbacks.current.adoptSaved();
      // Tab khác đã nộp bài này hoặc đã sang bài khác: không ghi đè.
      if (openExam(sessionRef.current)?.sessionId !== ending) return;
      callbacks.current.finish(timedOut);
    },
    [sessionRef],
  );

  /** Đọc giờ server rồi chỉnh đồng hồ; server đã nộp thì chuyển sang chấm. null = không hỏi được. */
  const sync = useCallback(async (): Promise<ExamServerState | null> => {
    const asked = openExam(sessionRef.current);
    if (!asked) return null;
    let state: ExamServerState;
    try {
      state = await getExamState(asked.sessionId, asked.secret);
    } catch {
      return null;
    }
    callbacks.current.adoptSaved();
    const current = openExam(sessionRef.current);
    if (current?.sessionId !== asked.sessionId) return null;
    if (state.submitted) {
      finishNow((serverRemainingMs(state) ?? 1) <= 0);
      return state;
    }
    let next = applyServerClock(current.session, state);
    // Bản lưu của trang cũ không có cờ: theo server, để bật tự lưu và tự nộp.
    if (state.strict && next.exam && !next.exam.strict)
      next = { ...next, exam: { ...next.exam, strict: true } };
    if (next !== current.session) callbacks.current.commit(next);
    return state;
  }, [sessionRef, finishNow]);

  const onTimeUp = useCallback(() => {
    if (endingRef.current) return;
    const ending = openExam(sessionRef.current);
    if (!ending || !online()) {
      finishNow(true);
      return;
    }
    endingRef.current = true;
    void within(sync(), TIME_UP_WAIT_MS).then((state) => {
      endingRef.current = false;
      if (openExam(sessionRef.current)?.sessionId !== ending.sessionId) return;
      if (state && (serverRemainingMs(state) ?? 0) > STILL_TIME_MS) return;
      finishNow(true);
    });
  }, [sessionRef, sync, finishNow]);

  // Cùng bài thi mở ở nhiều tab: theo tab vừa ghi. Tab bị đóng băng không nhận `storage` nên đọc lại
  // khi được mở lên.
  useEffect(() => {
    if (sessionId === null) return;
    const adopt = () => callbacks.current.adoptSaved();
    window.addEventListener('storage', adopt);
    window.addEventListener('pageshow', adopt);
    document.addEventListener('visibilitychange', adopt);
    return () => {
      window.removeEventListener('storage', adopt);
      window.removeEventListener('pageshow', adopt);
      document.removeEventListener('visibilitychange', adopt);
    };
  }, [sessionId]);

  useEffect(() => {
    if (sessionId === null) return;
    const run = () => void sync();
    const onVisible = () => {
      if (document.visibilityState === 'visible') run();
    };
    run();
    // Bài không giới hạn giờ: chỉ hỏi một lần khi mở trang.
    if (!limited) return;
    const id = window.setInterval(run, CLOCK_SYNC_MS);
    window.addEventListener('online', run);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(id);
      window.removeEventListener('online', run);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [sessionId, limited, sync]);

  // Hết giờ ở màn không có QuizTimer (Thiết lập): tự nộp. Đồng hồ được chỉnh thì hẹn lại.
  const startedAt = session?.startedAt ?? 0;
  const limit = session?.config.timeLimitSec ?? null;
  useEffect(() => {
    if (sessionId === null || !strict || limit === null) return;
    const left = startedAt + limit * 1000 - Date.now();
    const id = window.setTimeout(onTimeUp, Math.max(0, left));
    return () => window.clearTimeout(id);
  }, [sessionId, strict, startedAt, limit, onTimeUp]);

  // ---- Lưu câu trả lời (strict) ------------------------------------------------------------------

  const saverRef = useRef<AnswerSaver | null>(null);
  useEffect(() => {
    if (sessionId === null || !strict) return;
    const saver = new AnswerSaver(
      sessionId,
      () => openExam(sessionRef.current),
      (unsaved) => setUnsavedOf(unsaved ? sessionId : null),
      () => void sync(),
    );
    saverRef.current = saver;
    // Mở lại trang: câu trả lời trên máy có thể chưa kịp lưu.
    saver.changed();
    const flush = () => saver.flush();
    const onHidden = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    window.addEventListener('online', flush);
    window.addEventListener('pagehide', flush);
    document.addEventListener('visibilitychange', onHidden);
    return () => {
      window.removeEventListener('online', flush);
      window.removeEventListener('pagehide', flush);
      document.removeEventListener('visibilitychange', onHidden);
      // Rời trang quiz: lưu nốt rồi mới thôi.
      saver.flush();
      saver.stop();
      saverRef.current = null;
    };
  }, [sessionId, strict, sessionRef, sync]);

  const answers = session?.answers;
  useEffect(() => {
    if (answers) saverRef.current?.changed();
  }, [answers]);

  return { onTimeUp, unsaved: unsavedOf !== null && unsavedOf === sessionId };
}
