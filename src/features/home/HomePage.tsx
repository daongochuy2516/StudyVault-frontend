import { History, Library, Plus } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router';
import { useSiteSettings } from '../../api/settings';
import { useHomeSpaces, type HomeSpace } from '../../api/spaces';
import { useAuth } from '../../auth/AuthContext';
import { ButtonLink, EmptyState, LoadError, PageSkeleton } from '../../components/ui';
import { t } from '../../i18n/t';
import { isSupabaseConfigured } from '../../lib/supabase';
import { markdownToPlainText } from '../space/plainText';
import { readRecent, useRecentScope, type RecentEntry } from '../space/recent';
import { AccessBadge, ItemTypeIcon, SpaceCover, itemTypeLabel } from '../space/spaceArt';

const RECENT_SHOWN = 3;

function SpaceCard({ space }: { space: HomeSpace }) {
  const description = markdownToPlainText(space.description_md);
  return (
    <li>
      <Link
        to={`/s/${space.slug}`}
        className="group flex h-full flex-col overflow-hidden rounded-2xl border border-border bg-surface transition-colors hover:border-accent"
      >
        <SpaceCover space={space} className="h-28 w-full sm:aspect-video sm:h-auto" />
        <div className="flex flex-1 flex-col gap-2 p-4">
          <h3 className="font-semibold text-text group-hover:text-accent">{space.title}</h3>
          {description && <p className="line-clamp-2 text-sm text-muted">{description}</p>}
          <div className="mt-auto flex items-center gap-3 pt-1">
            <AccessBadge visibility={space.visibility} />
            {space.item_count > 0 && (
              <span className="text-xs text-muted">
                {t('home.itemCount', { n: space.item_count })}
              </span>
            )}
          </div>
        </div>
      </Link>
    </li>
  );
}

function RecentList({ entries }: { entries: RecentEntry[] }) {
  return (
    <section aria-labelledby="home-recent" className="space-y-3">
      <h2 id="home-recent" className="flex items-center gap-2 text-lg font-semibold">
        <History className="size-5 text-muted" aria-hidden="true" />
        {t('home.recentHeading')}
      </h2>
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {entries.map((e) => (
          <li key={`${e.spaceSlug}/${e.itemSlug}`}>
            <Link
              to={`/s/${e.spaceSlug}/${e.itemSlug}`}
              className="flex min-h-14 items-center gap-3 rounded-xl border border-border bg-surface p-3 transition-colors hover:bg-surface-2"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
                <ItemTypeIcon type={e.itemType} />
              </span>
              <span className="min-w-0">
                <span className="sr-only">{itemTypeLabel(e.itemType)}: </span>
                <span className="block truncate font-medium">{e.itemTitle}</span>
                <span className="block truncate text-xs text-muted">
                  {t('home.recentIn', { space: e.spaceTitle })}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

function SpaceGrid({ canCreate }: { canCreate: boolean }) {
  const query = useHomeSpaces();

  if (query.isPending) return <PageSkeleton variant="grid" />;
  if (query.isError) {
    return <LoadError onRetry={() => void query.refetch()} retrying={query.isFetching} />;
  }
  if (query.data.length === 0) {
    return (
      <EmptyState
        icon={<Library className="size-6" aria-hidden="true" />}
        title={t('home.empty')}
        body={canCreate ? t('home.emptyAdmin') : undefined}
        action={
          canCreate ? (
            <ButtonLink
              to="/admin/spaces/new"
              icon={<Plus className="size-4" aria-hidden="true" />}
            >
              {t('home.create')}
            </ButtonLink>
          ) : undefined
        }
      />
    );
  }
  return (
    <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {query.data.map((s) => (
        <SpaceCard key={s.id} space={s} />
      ))}
    </ul>
  );
}

/** Trang chủ (P1-20): "Tiếp tục học" + lưới không gian được liệt kê. */
export function HomePage() {
  // Admin và biên tập viên tạo được không gian (can_create_space, D-36).
  const { canCreateSpace } = useAuth();
  const settings = useSiteSettings().data;
  const tagline = settings?.tagline?.trim() || t('app.tagline');
  // Đọc localStorage khi biết người dùng là ai (mỗi danh tính một ngăn); trang chủ không tự ghi
  // "gần đây" nên không cần theo dõi thay đổi khi đang đứng ở đây.
  const recentScope = useRecentScope();
  const recent = useMemo(
    () => (recentScope === undefined ? [] : readRecent(recentScope).slice(0, RECENT_SHOWN)),
    [recentScope],
  );

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <h1 className="text-2xl font-semibold sm:text-3xl">{t('home.title')}</h1>
          <p className="text-muted">{tagline}</p>
        </div>
        {canCreateSpace && (
          <ButtonLink to="/admin/spaces/new" icon={<Plus className="size-4" aria-hidden="true" />}>
            {t('home.create')}
          </ButtonLink>
        )}
      </div>

      {!isSupabaseConfigured ? (
        <p
          role="status"
          className="rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning"
        >
          {t('home.notConfigured')}
        </p>
      ) : (
        <>
          {recent.length > 0 && <RecentList entries={recent} />}
          <section aria-labelledby="home-spaces" className="space-y-3">
            <h2 id="home-spaces" className="text-lg font-semibold">
              {t('home.spacesHeading')}
            </h2>
            <SpaceGrid canCreate={canCreateSpace} />
          </section>
        </>
      )}
    </div>
  );
}
