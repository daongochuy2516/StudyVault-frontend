import { CircleAlert, CloudOff, Hourglass, RotateCw, Server } from 'lucide-react';
import { useEffect, useState } from 'react';
import { ApiError, errorKey } from '../../../api/errors';
import { Button, Spinner } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';
import type { GraderState } from './useExamGrader';

/** Lý do thất bại đã lưu (`mã` hoặc `mã:detail`) → câu báo lỗi. */
export function failureMessage(reason: string): string {
  const at = reason.indexOf(':');
  const code = at < 0 ? reason : reason.slice(0, at);
  const detail = at < 0 ? undefined : reason.slice(at + 1);
  const key = errorKey(new ApiError(code, undefined, { detail }));
  return key === 'error.unknown' ? t('examGrading.failed.unknown') : t(key);
}

/** Thời gian chờ dạng "khoảng N giờ / N phút" (làm tròn lên, tối thiểu 1 phút). */
export function formatWait(seconds: number): string {
  if (seconds >= 3600)
    return t('examGrading.wait.hours', { n: formatCount(Math.ceil(seconds / 3600)) });
  return t('examGrading.wait.minutes', { n: formatCount(Math.max(1, Math.ceil(seconds / 60))) });
}

/**
 * Câu báo khi server trả rate_limited. Khách: trần 10 bài thi / mạng / 24 giờ (023) nên mời đăng
 * nhập; tài khoản: câu cũ theo số giây (`kind` = lúc bắt đầu hay lúc nộp).
 */
export function rateLimitedMessage(
  seconds: number,
  guest: boolean,
  kind: 'start' | 'submit',
): string {
  if (guest) return t('examGrading.guestLimit', { wait: formatWait(seconds) });
  return kind === 'start'
    ? t('examGrading.startRateLimited', { seconds: formatCount(seconds) })
    : t('examGrading.rateLimitedIn', { seconds: formatCount(seconds) });
}

function useSecondsLeft(until: number | null): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (until === null) return;
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [until]);
  return until === null ? 0 : Math.max(0, Math.ceil((until - now) / 1000));
}

export interface GradingPanelProps {
  state: GraderState;
  /** Bài bị server từ chối hẳn (lưu trong phiên): lý do. onRetry khi đó gửi chấm lại. */
  failure: string | null;
  answered: number;
  total: number;
  onRetry: () => void;
  onDiscard: () => void;
  onSetup: () => void;
  /** Khách (không phải tài khoản): câu báo giới hạn mời đăng nhập. */
  guest?: boolean;
}

/**
 * Màn kết quả khi bài thi chưa có điểm: đang chấm trên máy chủ, chờ mạng, bị giới hạn, hoặc bị từ
 * chối hẳn. Bài làm luôn nằm trên máy cho tới khi chấm xong (đóng trang mở lại vẫn chấm tiếp).
 */
export function GradingPanel({
  state,
  failure,
  answered,
  total,
  onRetry,
  onDiscard,
  onSetup,
  guest = false,
}: GradingPanelProps) {
  const until = state.kind === 'rate-limited' ? state.until : null;
  const seconds = useSecondsLeft(until);
  const failed = failure !== null || state.kind === 'failed';
  const reason = failure ?? (state.kind === 'failed' ? state.reason : '');

  let icon = <Spinner size="lg" />;
  let title = t('examGrading.grading.title');
  let body = t('examGrading.grading.body');
  if (failed) {
    icon = <CircleAlert className="size-8 text-danger" aria-hidden="true" />;
    title = t('examGrading.failed.title');
    body = failureMessage(reason);
  } else if (state.kind === 'waiting-network') {
    icon = <CloudOff className="size-8 text-warning" aria-hidden="true" />;
    title = t('examGrading.waiting.title');
    body = t('examGrading.waiting.body');
  } else if (state.kind === 'rate-limited') {
    icon = <Hourglass className="size-8 text-warning" aria-hidden="true" />;
    title = t('examGrading.limited.title');
    body = rateLimitedMessage(seconds, guest, 'submit');
  } else if (state.kind === 'grading' && state.total > 0 && state.sent > 0) {
    body = t('examGrading.grading.progress', {
      sent: formatCount(state.sent),
      total: formatCount(state.total),
    });
  }

  return (
    <div className="mx-auto max-w-3xl">
      <section
        aria-labelledby="exam-grading-title"
        data-testid="exam-grading"
        data-state={failed ? 'failed' : state.kind}
        className="flex flex-col items-center gap-4 rounded-2xl border border-border bg-surface p-6 text-center"
      >
        {icon}
        <div className="space-y-2">
          <h1 id="exam-grading-title" className="text-xl font-semibold">
            {title}
          </h1>
          <p role="status" className="text-muted">
            {body}
          </p>
          <p className="flex items-center justify-center gap-1.5 text-sm text-muted">
            <Server className="size-4 shrink-0" aria-hidden="true" />
            {t('examGrading.grading.answered', {
              answered: formatCount(answered),
              total: formatCount(total),
            })}
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
          {failed ? (
            <>
              <Button onClick={onDiscard}>{t('examGrading.failed.discard')}</Button>
              <Button
                variant="secondary"
                onClick={onRetry}
                icon={<RotateCw className="size-4" aria-hidden="true" />}
              >
                {t('examGrading.failed.retry')}
              </Button>
              <Button variant="ghost" onClick={onSetup}>
                {t('quiz.result.newSetup')}
              </Button>
            </>
          ) : (
            state.kind === 'waiting-network' && (
              <Button
                variant="secondary"
                onClick={onRetry}
                icon={<RotateCw className="size-4" aria-hidden="true" />}
              >
                {t('examGrading.waiting.retry')}
              </Button>
            )
          )}
        </div>
      </section>
    </div>
  );
}
