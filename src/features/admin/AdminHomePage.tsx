import { Bot, FolderPlus, Plus, Sparkles, Ticket } from 'lucide-react';
import { Link, Navigate } from 'react-router';
import { useAdminSpaces, type Space } from '../../api/spaces';
import { useAuth } from '../../auth/AuthContext';
import { Badge, ButtonLink, EmptyState, LoadError, PageSkeleton } from '../../components/ui';
import { t } from '../../i18n/t';
import { formatCount, formatRelative } from '../../lib/format';
import {
  statusLabelKey,
  statusTone,
  toStatus,
  toVisibility,
  visibilityLabelKey,
  visibilityTone,
} from './spaces/spaceMeta';
import { TopSpacesCard } from './status/TopSpacesCard';

const RECENT_LIMIT = 5;

/** Mức hiện trong bảng số liệu (bấm vào mở danh sách đã lọc). */
const COUNTED_VISIBILITIES = ['public', 'password', 'members', 'restricted', 'private'] as const;

/** Trang Tổng quan chỉ cho admin; biên tập viên vào /admin thì sang danh sách không gian (D-36). */
export default function AdminHomePage() {
  const { isAdmin } = useAuth();
  if (!isAdmin) return <Navigate to="/admin/spaces" replace />;
  return <AdminOverview />;
}

function AdminOverview() {
  const spaces = useAdminSpaces();

  if (spaces.isPending) return <PageSkeleton variant="grid" />;
  if (spaces.isError)
    return <LoadError onRetry={() => void spaces.refetch()} retrying={spaces.isFetching} />;

  const all = spaces.data;
  const published = all.filter((s) => toStatus(s.status) === 'published').length;
  const recent = [...all]
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at))
    .slice(0, RECENT_LIMIT);

  return (
    <div className="flex flex-col gap-4">
      <section
        aria-labelledby="admin-stats"
        className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4"
      >
        <h2 id="admin-stats" className="sr-only">
          {t('admin.home.stats')}
        </h2>
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
          <dl className="flex gap-8">
            <Stat label={t('admin.home.total')} value={all.length} />
            <Stat label={t('admin.home.published')} value={published} />
            <Stat label={t('admin.home.draft')} value={all.length - published} />
          </dl>
          <section aria-labelledby="admin-shortcuts" className="flex flex-wrap gap-2">
            <h2 id="admin-shortcuts" className="sr-only">
              {t('admin.home.shortcuts')}
            </h2>
            <ButtonLink
              to="/admin/spaces/new"
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              {t('admin.spaces.create')}
            </ButtonLink>
            <ButtonLink
              to="/admin/import"
              variant="secondary"
              icon={<Sparkles className="size-4" aria-hidden="true" />}
            >
              {t('import.open')}
            </ButtonLink>
            <ButtonLink
              to="/admin/invites"
              variant="secondary"
              icon={<Ticket className="size-4" aria-hidden="true" />}
            >
              {t('admin.home.createInvite')}
            </ButtonLink>
          </section>
        </div>
        <ul aria-label={t('admin.home.byVisibility')} className="flex flex-wrap gap-2">
          {COUNTED_VISIBILITIES.map((v) => (
            <li key={v}>
              {/* Bấm vào ô số liệu mở danh sách đã lọc sẵn theo mức đó. */}
              <Link
                to={`/admin/spaces?visibility=${v}`}
                className="inline-flex h-11 items-center gap-2 rounded-lg border border-border px-3 text-sm text-text transition-colors hover:bg-surface-2 sm:h-7 sm:px-2.5 sm:text-xs"
              >
                {t(visibilityLabelKey(v))}
                <span className="font-semibold tabular-nums">
                  {formatCount(all.filter((s) => s.visibility === v).length)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <section aria-labelledby="admin-recent" className="flex min-w-0 flex-col gap-2">
          <div className="flex min-h-6 items-center justify-between gap-2">
            <h2 id="admin-recent" className="text-sm font-semibold text-text">
              {t('admin.home.recent')}
            </h2>
            {all.length > 0 && (
              <Link
                to="/admin/spaces"
                className="inline-flex h-11 items-center text-sm font-medium text-accent hover:underline sm:h-auto"
              >
                {t('admin.home.viewAll')}
              </Link>
            )}
          </div>
          {recent.length === 0 ? (
            <EmptyState
              icon={<FolderPlus className="size-6" aria-hidden="true" />}
              title={t('admin.spaces.empty')}
              body={t('admin.spaces.emptyBody')}
              action={<ButtonLink to="/admin/spaces/new">{t('admin.spaces.create')}</ButtonLink>}
            />
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
              {recent.map((s) => (
                <RecentRow key={s.id} space={s} />
              ))}
            </ul>
          )}
        </section>
        <TopSpacesCard />
      </div>

      <AgentCard />
    </div>
  );
}

/** Thẻ dẫn tới trang "Hướng dẫn AI của bạn" (Phase 7, D-54). */
function AgentCard() {
  return (
    <section
      aria-labelledby="admin-agent"
      className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:flex-row sm:items-center"
    >
      <Bot className="size-6 shrink-0 text-accent" aria-hidden="true" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 id="admin-agent" className="text-sm font-semibold text-text">
          {t('onboarding.home.title')}
        </h2>
        <p className="text-sm text-muted">{t('onboarding.home.body')}</p>
      </div>
      <ButtonLink to="/admin/agent" variant="secondary" className="w-fit shrink-0">
        {t('onboarding.home.cta')}
      </ButtonLink>
    </section>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-2xl font-semibold text-text tabular-nums">{formatCount(value)}</dd>
    </div>
  );
}

function RecentRow({ space }: { space: Space }) {
  const status = toStatus(space.status);
  return (
    <li>
      <Link
        to={`/admin/spaces/${space.id}`}
        className="flex min-h-11 items-center gap-3 px-4 py-2 transition-colors hover:bg-surface-2"
      >
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-text">{space.title}</p>
          <p className="truncate text-xs text-muted">
            {t('admin.home.updated', { when: formatRelative(space.updated_at) })}
          </p>
        </div>
        <Badge tone={statusTone(status)}>{t(statusLabelKey(status))}</Badge>
        <span className="hidden sm:inline-flex">
          <Badge tone={visibilityTone(toVisibility(space.visibility))}>
            {t(visibilityLabelKey(toVisibility(space.visibility)))}
          </Badge>
        </span>
      </Link>
    </li>
  );
}
