import { CalendarCheck, CalendarClock, CloudAlert, HelpCircle, RotateCw } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router';
import { DUE_SESSION_LIMIT } from '../../api/progress';
import { Button, Spinner, cx } from '../../components/ui';
import { t } from '../../i18n/t';
import { formatCount, formatDate, formatRelative } from '../../lib/format';

/** Dữ liệu ôn tập đến hạn của tài khoản cho màn Thiết lập (P6-12). Khách: không truyền. */
export interface DueReviewInfo {
  /** Id câu đến hạn còn trong quiz; null = đang tải hoặc tải lỗi. */
  ids: readonly string[] | null;
  failed: boolean;
  onRetry: () => void;
  /** Lần ôn tới (câu chưa tới hạn gần nhất); null = không có / chưa tải. */
  nextDueAt: string | null;
  /** Mở từ /me (`?preset=due`): làm nổi thẻ, và khi không còn câu nào thì vẫn báo. */
  highlighted: boolean;
  onStart: () => void;
}

export type DueCardState = 'hidden' | 'loading' | 'failed' | 'ready' | 'empty';

/** Thẻ hiện gì: không làm rối màn Thiết lập khi không có câu đến hạn, trừ khi người học vào từ /me. */
export function dueCardState(
  info: Pick<DueReviewInfo, 'ids' | 'failed' | 'highlighted'>,
): DueCardState {
  if (info.ids !== null && info.ids.length > 0) return 'ready';
  if (!info.highlighted) return 'hidden';
  if (info.ids !== null) return 'empty';
  return info.failed ? 'failed' : 'loading';
}

/** "Lần ôn tới: sau 3 ngày nữa" (tooltip: ngày cụ thể). Dùng ở màn Thiết lập và màn kết quả. */
export function NextReview({ iso, className }: { iso: string; className?: string }) {
  return (
    <span className={className}>
      {t('review.nextLabel')}{' '}
      <time dateTime={iso} data-tooltip={formatDate(iso)} className="font-medium text-text">
        {formatRelative(iso)}
      </time>
    </span>
  );
}

/** Thẻ "Ôn tập đến hạn (N)" trên màn Thiết lập (chỉ tài khoản). */
export function DueReviewCard(info: DueReviewInfo) {
  const state = dueCardState(info);
  const ref = useRef<HTMLElement>(null);
  const scrolled = useRef(false);

  // Vào từ /me: đưa thẻ vào khung nhìn một lần khi đã có dữ liệu.
  useEffect(() => {
    if (!info.highlighted || scrolled.current || state === 'hidden' || state === 'loading') return;
    scrolled.current = true;
    ref.current?.scrollIntoView?.({ block: 'nearest' });
  }, [info.highlighted, state]);

  if (state === 'hidden') return null;

  const count = info.ids?.length ?? 0;
  return (
    <section
      ref={ref}
      aria-labelledby="quiz-due-title"
      data-testid="due-review-card"
      className={cx(
        'flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center',
        info.highlighted ? 'border-accent bg-accent-soft' : 'border-border bg-surface',
      )}
    >
      {state === 'empty' ? (
        <CalendarCheck
          className="hidden size-6 shrink-0 text-success sm:block"
          aria-hidden="true"
        />
      ) : (
        <CalendarClock className="hidden size-6 shrink-0 text-accent sm:block" aria-hidden="true" />
      )}
      <div className="min-w-0 flex-1 space-y-1">
        <h2 id="quiz-due-title" className="font-semibold">
          {t('review.setup.title')}
        </h2>
        {state === 'ready' && (
          <>
            <p className="text-sm text-muted">
              {t('review.setup.body', { n: formatCount(count) })}
            </p>
            {count >= DUE_SESSION_LIMIT && (
              <p className="text-sm text-muted">
                {t('review.setup.capped', { max: DUE_SESSION_LIMIT })}
              </p>
            )}
          </>
        )}
        {state === 'empty' && (
          <>
            <p className="text-sm text-muted" role="status">
              {t('review.setup.empty')}
            </p>
            {info.nextDueAt && (
              <p className="text-sm text-muted">
                <NextReview iso={info.nextDueAt} />
              </p>
            )}
          </>
        )}
        {state === 'loading' && (
          <p className="flex items-center gap-2 text-sm text-muted" role="status">
            <Spinner size="sm" />
            {t('review.setup.loading')}
          </p>
        )}
        {state === 'failed' && (
          <p className="flex items-start gap-2 text-sm text-warning" role="alert">
            <CloudAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('review.setup.failed')}
          </p>
        )}
        <Link
          to="/help#on-tap-ngat-quang"
          className="inline-flex min-h-11 items-center gap-1 text-sm text-accent underline-offset-2 hover:underline sm:min-h-0"
        >
          <HelpCircle className="size-4" aria-hidden="true" />
          {t('review.setup.howItWorks')}
        </Link>
      </div>
      {state === 'ready' && (
        <Button
          onClick={info.onStart}
          icon={<CalendarClock className="size-4" aria-hidden="true" />}
        >
          {t('review.setup.start', { n: formatCount(count) })}
        </Button>
      )}
      {state === 'failed' && (
        <Button
          variant="secondary"
          size="sm"
          onClick={info.onRetry}
          icon={<RotateCw className="size-4" aria-hidden="true" />}
        >
          {t('review.setup.retry')}
        </Button>
      )}
    </section>
  );
}
