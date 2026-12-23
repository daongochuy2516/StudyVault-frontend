import { EthernetPort, Eye } from 'lucide-react';
import { Link } from 'react-router';
import { useSiteViewTop } from '../../../api/views';
import { Badge, LoadError } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';

/** Thẻ "Không gian xem nhiều" ở trang Tổng quan (P6-24, D-47; site_view_top, chỉ admin). */
export function TopSpacesCard() {
  const top = useSiteViewTop(30, 5);
  return (
    <section aria-labelledby="admin-top-views" className="flex min-w-0 flex-col gap-2">
      <div className="flex min-h-6 items-center justify-between gap-2">
        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2">
          <h2 id="admin-top-views" className="text-sm font-semibold text-text">
            {t('ops.top.title')}
          </h2>
          <p className="text-xs text-muted">{t('ops.top.subtitle')}</p>
        </div>
        <Link
          to="/admin/status"
          className="inline-flex h-11 shrink-0 items-center gap-1 text-sm font-medium text-accent hover:underline sm:h-auto"
        >
          <EthernetPort className="size-4" aria-hidden="true" />
          {t('ops.top.status')}
        </Link>
      </div>
      {top.isPending ? (
        <div className="h-24 animate-pulse rounded-xl border border-border bg-surface" />
      ) : top.isError ? (
        <LoadError onRetry={() => void top.refetch()} retrying={top.isFetching} />
      ) : top.data.length === 0 ? (
        <p className="rounded-xl border border-border bg-surface px-4 py-3 text-sm text-muted">
          {t('ops.top.empty')}
        </p>
      ) : (
        <ol className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
          {top.data.map((s) => (
            <li key={s.space_id}>
              <Link
                to={`/admin/spaces/${s.space_id}?tab=views`}
                className="flex min-h-13 items-center gap-3 px-4 py-2 transition-colors hover:bg-surface-2"
              >
                <span className="min-w-0 flex-1 truncate text-sm font-medium text-text">
                  {s.title}
                </span>
                {s.deleted && <Badge tone="warning">{t('ops.top.trashed')}</Badge>}
                <span className="inline-flex shrink-0 items-center gap-1 text-sm text-muted tabular-nums">
                  <Eye className="size-4" aria-hidden="true" />
                  {t('ops.top.views', { count: formatCount(s.views) })}
                </span>
              </Link>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
