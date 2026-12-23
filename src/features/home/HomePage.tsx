import { Library, Plus } from 'lucide-react';
import { useMemo } from 'react';
import { Link } from 'react-router';
import { useSiteSettings } from '../../api/settings';
import { useHomeSpaces, type HomeSpace } from '../../api/spaces';
import { useAuth } from '../../auth/AuthContext';
import { ButtonLink, EmptyState, LoadError, PageSkeleton, cx } from '../../components/ui';
import { t } from '../../i18n/t';
import { isSupabaseConfigured } from '../../lib/supabase';
import { markdownToPlainText } from '../space/plainText';
import { readRecent, useRecentScope, type RecentEntry } from '../space/recent';
import { AccessBadge, ItemTypeIcon, SpaceCover, itemTypeLabel } from '../space/spaceArt';

const RECENT_SHOWN = 3;

/** Thẻ nằm ngang: bìa bên trái, chữ bên phải. Thấp hơn thẻ bìa trên nên thấy được nhiều không gian. */
function SpaceCard({ space }: { space: HomeSpace }) {
  const description = markdownToPlainText(space.description_md);
  return (
    <li>
      <Link
        to={`/s/${space.slug}`}
        className="group flex h-full min-h-28 overflow-hidden rounded-lg border border-border bg-surface transition-colors hover:border-accent"
      >
        {/* Ảnh đặt tuyệt đối: chiều cao thẻ theo chữ, không theo tỉ lệ ảnh. */}
        <span className="relative w-24 shrink-0 border-r border-border sm:w-28">
          <SpaceCover
            space={space}
            className="absolute inset-0 size-full"
            iconClassName="text-3xl"
          />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1 p-3">
          <h3 className="line-clamp-2 font-semibold break-words text-text group-hover:text-accent">
            {space.title}
          </h3>
          {description && <p className="line-clamp-2 text-sm text-muted">{description}</p>}
          <div className="mt-auto flex flex-wrap items-center gap-x-3 gap-y-1 pt-1.5">
            <AccessBadge visibility={space.visibility} />
            {space.item_count > 0 && (
              <span className="text-xs text-muted tabular-nums">
                {t('home.itemCount', { n: space.item_count })}
              </span>
            )}
          </div>
        </div>
      </Link>
    </li>
  );
}

// Class viết nguyên chuỗi; ít mục hơn thì chia ít cột để không chừa ô trống.
const RECENT_COLS = ['sm:grid-cols-1', 'sm:grid-cols-2', 'sm:grid-cols-3'];

/** "Tiếp tục học": một dải liền, mỗi mục một ô; dưới 640px xếp thành hàng. */
function RecentList({ entries }: { entries: RecentEntry[] }) {
  return (
    <section
      aria-labelledby="home-recent"
      className="overflow-hidden rounded-lg border border-border bg-surface"
    >
      <h2
        id="home-recent"
        className="border-b border-border bg-surface-2 px-3 py-2 text-sm font-semibold"
      >
        {t('home.recentHeading')}
      </h2>
      <ul
        className={cx(
          'grid grid-cols-1 divide-y divide-border sm:divide-x sm:divide-y-0',
          RECENT_COLS[entries.length - 1],
        )}
      >
        {entries.map((e) => (
          <li key={`${e.spaceSlug}/${e.itemSlug}`} className="min-w-0">
            <Link
              to={`/s/${e.spaceSlug}/${e.itemSlug}`}
              // Viền focus vẽ vào trong: khung ngoài cắt phần tràn.
              className="group flex h-full min-h-14 items-center gap-3 px-3 py-2.5 transition-colors hover:bg-surface-2 focus-visible:-outline-offset-2"
            >
              <ItemTypeIcon type={e.itemType} className="shrink-0 text-accent" />
              <span className="min-w-0">
                <span className="sr-only">{itemTypeLabel(e.itemType)}: </span>
                <span className="block truncate font-medium group-hover:text-accent">
                  {e.itemTitle}
                </span>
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
    <ul className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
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
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h1 className="text-2xl font-semibold">{t('home.title')}</h1>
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
            <h2 id="home-spaces" className="text-base font-semibold">
              {t('home.spacesHeading')}
            </h2>
            <SpaceGrid canCreate={canCreateSpace} />
          </section>
        </>
      )}
    </div>
  );
}
