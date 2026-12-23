import { Eye } from 'lucide-react';
import type { KeyboardEvent } from 'react';
import { Link, useSearchParams } from 'react-router';
import { errorMessage } from '../../../api/errors';
import {
  toViewRange,
  useSpaceViewStats,
  VIEW_RANGES,
  type ViewDay,
  type ViewRange,
} from '../../../api/views';
import { EmptyState, LoadError, PageSkeleton, ScrollArea, cx } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatCount, formatDate } from '../../../lib/format';
import type { SpaceTabProps } from './tabs';

/**
 * Tab "Lượt xem" của trang sửa không gian (P6-24, D-47): biểu đồ cột 30 / 90 ngày (?range=) và
 * bảng theo mục. Số liệu qua space_view_stats (chỉ người sửa được không gian).
 */
export function ViewsTab({ space }: SpaceTabProps) {
  const [params, setParams] = useSearchParams();
  const range = toViewRange(params.get('range'));
  const stats = useSpaceViewStats(space.id, range);

  const setRange = (r: ViewRange) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (r === 30) next.delete('range');
        else next.set('range', String(r));
        return next;
      },
      { replace: true },
    );

  // Mẫu radiogroup của APG: cả nhóm một điểm dừng Tab (nút đang chọn), mũi tên chuyển và chọn luôn.
  const onRangeKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
    const backward = event.key === 'ArrowLeft' || event.key === 'ArrowUp';
    if (!forward && !backward) return;
    event.preventDefault();
    const i = VIEW_RANGES.indexOf(range);
    const next = VIEW_RANGES[(i + (forward ? 1 : -1) + VIEW_RANGES.length) % VIEW_RANGES.length];
    if (next === undefined) return;
    setRange(next);
    const group = event.currentTarget.closest('[role="radiogroup"]');
    group?.querySelector<HTMLButtonElement>(`[data-range="${next}"]`)?.focus();
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">{t('ops.views.intro')}</p>
      <div role="radiogroup" aria-label={t('ops.views.range')} className="flex gap-2">
        {VIEW_RANGES.map((r) => (
          <button
            key={r}
            type="button"
            role="radio"
            aria-checked={range === r}
            tabIndex={range === r ? 0 : -1}
            data-range={r}
            onClick={() => setRange(r)}
            onKeyDown={onRangeKey}
            className={cx(
              'inline-flex h-11 items-center rounded-lg border px-4 text-sm font-medium transition-colors sm:h-9',
              range === r
                ? 'border-accent bg-accent-soft text-accent'
                : 'border-border bg-surface text-text hover:bg-surface-2',
            )}
          >
            {r === 30 ? t('ops.views.range30') : t('ops.views.range90')}
          </button>
        ))}
      </div>

      {stats.isPending ? (
        <PageSkeleton variant="list" />
      ) : stats.isError ? (
        <LoadError
          message={errorMessage(stats.error)}
          onRetry={() => void stats.refetch()}
          retrying={stats.isFetching}
        />
      ) : stats.data.totals.views === 0 ? (
        <EmptyState
          icon={<Eye className="size-6" aria-hidden="true" />}
          title={t('ops.views.empty')}
        />
      ) : (
        <>
          <dl className="grid grid-cols-2 gap-3">
            <div className="flex flex-col gap-1 rounded-xl border border-border bg-surface p-3 sm:p-4">
              <dt className="text-xs text-muted sm:text-sm">{t('ops.views.totalViews')}</dt>
              <dd className="text-2xl font-semibold text-text tabular-nums">
                {formatCount(stats.data.totals.views)}
              </dd>
            </div>
            <div className="flex flex-col gap-1 rounded-xl border border-border bg-surface p-3 sm:p-4">
              <dt
                className="text-xs text-muted sm:text-sm"
                data-tooltip={t('ops.views.visitorsHint')}
              >
                {t('ops.views.totalVisitors')}
              </dt>
              <dd className="text-2xl font-semibold text-text tabular-nums">
                {formatCount(stats.data.totals.visitors)}
              </dd>
            </div>
          </dl>
          <ViewBars days={stats.data.days} from={stats.data.from} to={stats.data.to} />
          <p className="text-xs text-muted">{t('ops.views.utcNote')}</p>

          <section aria-labelledby="views-items" className="flex flex-col gap-2">
            <h3 id="views-items" className="text-base font-semibold text-text">
              {t('ops.views.items')}
            </h3>
            {stats.data.items.length === 0 ? (
              <p className="text-sm text-muted">{t('ops.views.empty')}</p>
            ) : (
              <ScrollArea
                axis="x"
                className="overflow-x-auto rounded-xl border border-border bg-surface"
              >
                <table className="w-full text-left text-sm">
                  <thead className="bg-surface-2 text-xs text-muted">
                    <tr className="border-b border-border">
                      <th scope="col" className="px-4 py-2 font-medium">
                        {t('ops.views.item')}
                      </th>
                      <th scope="col" className="px-4 py-2 text-right font-medium">
                        {t('ops.views.itemViews')}
                      </th>
                      <th
                        scope="col"
                        className="hidden px-4 py-2 text-right font-medium sm:table-cell"
                      >
                        {t('ops.views.lastDay')}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {stats.data.items.map((it) => (
                      <tr key={it.item_id}>
                        <td className="w-full max-w-0 px-4 py-2">
                          {it.deleted || !it.slug ? (
                            <span className="block truncate text-muted">
                              {it.title ?? t('ops.views.deletedItem')}
                            </span>
                          ) : (
                            <Link
                              to={`/s/${space.slug}/${it.slug}`}
                              className="flex min-h-11 items-center truncate text-text hover:text-accent hover:underline sm:min-h-0"
                            >
                              <span className="truncate">{it.title}</span>
                            </Link>
                          )}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2 text-right text-text tabular-nums">
                          {formatCount(it.views)}
                        </td>
                        <td className="hidden px-4 py-2 text-right text-muted tabular-nums sm:table-cell">
                          {formatDate(it.last_day)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </ScrollArea>
            )}
          </section>
        </>
      )}
    </div>
  );
}

/** Biểu đồ cột theo ngày (cột cao nhất = 100%). Tooltip theo cột; nhãn đầy đủ cho trình đọc màn hình. */
export function ViewBars({ days, from, to }: { days: ViewDay[]; from: string; to: string }) {
  const max = Math.max(1, ...days.map((d) => d.views));
  return (
    <figure className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-3 sm:p-4">
      <figcaption className="text-xs text-muted">
        {t('ops.views.chart', { from: formatDate(from), to: formatDate(to) })}
      </figcaption>
      <ol
        className="flex h-28 items-end gap-px"
        aria-label={t('ops.views.chart', { from: formatDate(from), to: formatDate(to) })}
      >
        {days.map((d) => {
          const label = t('ops.views.dayTip', {
            date: formatDate(d.day),
            views: formatCount(d.views),
            visitors: formatCount(d.visitors),
          });
          return (
            <li
              key={d.day}
              className="flex h-full min-w-0 flex-1 items-end"
              data-tooltip={label}
              aria-label={label}
            >
              <span
                className={cx(
                  'block w-full rounded-t-sm',
                  d.views > 0 ? 'bg-accent' : 'bg-surface-2',
                )}
                style={{ height: `${Math.max(d.views > 0 ? 4 : 2, (d.views / max) * 100)}%` }}
              />
            </li>
          );
        })}
      </ol>
    </figure>
  );
}
