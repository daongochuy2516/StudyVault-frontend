import { ChevronRight, Inbox, NotebookText, Pencil } from 'lucide-react';
import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Link } from 'react-router';
import { groupItems, useSpaceItems, type Item } from '../../api/items';
import { useMySpaceProgress, type SpaceItemProgress } from '../../api/progress';
import { useAccountIdentity, useAuth } from '../../auth/AuthContext';
import { MarkdownView } from '../../components/MarkdownView';
import {
  Badge,
  ButtonLink,
  EmptyState,
  LoadError,
  PageSkeleton,
  ScrollArea,
  cx,
} from '../../components/ui';
import { t } from '../../i18n/t';
import { accentClasses, toAccent } from '../../lib/colors';
import { formatCount } from '../../lib/format';
import { ItemProgressBadge } from '../progress/ItemProgressBadge';
import { safeHttpUrl } from './links';
import { AccessBadge, ItemTypeIcon, SpaceCover, SpaceIcon, itemTypeLabel } from './spaceArt';
import type { GateAccess } from './types';

function ItemRow({
  item,
  spaceSlug,
  editHref,
  progress,
}: {
  item: Item;
  spaceSlug: string;
  /** Có giá trị khi người xem sửa được không gian. */
  editHref: string | null;
  /** Tiến độ của tôi (tài khoản) trên mục này, nếu có (P5-09). */
  progress?: SpaceItemProgress;
}) {
  const isDraft = item.status === 'draft';
  const detailHref = `/s/${spaceSlug}/${item.slug}`;
  const url = item.type === 'link' ? safeHttpUrl(item.links?.url) : null;

  // Đã làm dở thì huy hiệu "Đã làm x/y câu" nói rồi, không lặp số câu.
  const started = progress?.type === 'quiz' && progress.seen_count > 0;
  const questionCount = item.type === 'quiz' && !started ? (item.quizzes?.question_count ?? 0) : 0;

  // Từ 640px chỉ số và tiến độ đứng thành cột phải; dưới đó xuống dòng dưới tiêu đề.
  const content = (
    <>
      <ItemTypeIcon type={item.type} className="mt-0.5 shrink-0 text-accent" />
      <span className="min-w-0 flex-1 sm:flex sm:items-start sm:gap-4">
        <span className="block min-w-0 flex-1">
          <span className="sr-only">{itemTypeLabel(item.type)}: </span>
          <span className="block font-medium break-words text-text group-hover:text-accent">
            {item.title}
          </span>
          {item.summary && (
            <span className="mt-0.5 line-clamp-2 block text-sm text-muted">{item.summary}</span>
          )}
        </span>
        {(url || questionCount > 0 || progress) && (
          <span className="mt-1 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted tabular-nums sm:mt-0 sm:min-h-6 sm:max-w-[50%] sm:justify-end">
            {progress && <ItemProgressBadge progress={progress} />}
            {url && <span className="max-w-full truncate">{url.hostname}</span>}
            {questionCount > 0 && (
              <span>{t('quiz.questionCount', { n: formatCount(questionCount) })}</span>
            )}
          </span>
        )}
      </span>
    </>
  );

  // Viền focus vẽ vào trong: khung nhóm cắt phần tràn.
  const rowLink =
    'group flex min-h-12 min-w-0 flex-1 items-start gap-3 px-3 py-2.5 transition-colors hover:bg-surface-2 focus-visible:-outline-offset-2';

  return (
    <li className={cx('flex items-center gap-1 pr-2', isDraft && 'opacity-60')}>
      {url ? (
        // Mục link: bấm cả hàng là mở trang ngoài (đỡ một bước), ghi chú xem ở nút phụ.
        <a href={url.href} target="_blank" rel="noopener noreferrer" className={rowLink}>
          {content}
          <span className="sr-only"> {t('content.opensInNewTab')}</span>
        </a>
      ) : (
        <Link to={detailHref} className={rowLink}>
          {content}
        </Link>
      )}
      {isDraft && <Badge tone="warning">{t('space.draft')}</Badge>}
      {url && (
        <Link
          to={detailHref}
          aria-label={`${t('space.itemDetails')}: ${item.title}`}
          data-tooltip={t('space.itemDetails')}
          className="flex size-11 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-text sm:size-9"
        >
          <NotebookText className="size-4" aria-hidden="true" />
        </Link>
      )}
      {editHref && (
        <ButtonLink
          to={editHref}
          variant="ghost"
          size="sm"
          aria-label={`${t('space.edit')}: ${item.title}`}
          // Dưới 640px chỉ còn icon: min-w-11 giữ vùng chạm 44px.
          className="min-w-11"
          icon={<Pencil className="size-4" aria-hidden="true" />}
        >
          <span className="hidden sm:inline">{t('space.edit')}</span>
        </ButtonLink>
      )}
      {!url && !editHref && (
        <ChevronRight className="size-4 shrink-0 text-muted" aria-hidden="true" />
      )}
    </li>
  );
}

type ProgressMap = ReadonlyMap<string, SpaceItemProgress>;

/** Tải tiến độ của tôi trong không gian (chỉ tài khoản; khách không cần QueryClient cho phần này). */
function WithSpaceProgress({
  spaceId,
  children,
}: {
  spaceId: string;
  children: (progress: ProgressMap | undefined) => ReactNode;
}) {
  const query = useMySpaceProgress(spaceId, true);
  const map = query.data ? new Map(query.data.map((p) => [p.item_id, p])) : undefined;
  return <>{children(map)}</>;
}

function SpaceItems({ access, canEdit }: { access: GateAccess; canEdit: boolean }) {
  const { space } = access;
  const query = useSpaceItems(space.id);
  const account = useAccountIdentity();

  if (query.isPending) return <PageSkeleton variant="list" />;
  if (query.isError) {
    return <LoadError onRetry={() => void query.refetch()} retrying={query.isFetching} />;
  }
  if (query.data.length === 0) {
    return (
      <EmptyState
        icon={<Inbox className="size-6" aria-hidden="true" />}
        title={t('space.itemsEmpty')}
        body={canEdit ? t('space.itemsEmptyAdmin') : t('space.itemsEmptyBody')}
        action={
          canEdit ? (
            <ButtonLink to={`/admin/spaces/${space.id}?tab=items`} variant="secondary">
              {t('space.editSpace')}
            </ButtonLink>
          ) : undefined
        }
      />
    );
  }

  const groups = groupItems(query.data);
  const editHref = canEdit ? `/admin/spaces/${space.id}?tab=items` : null;
  // Một nhóm duy nhất không tên gọi là "Nội dung"; có nhiều nhóm thì nhóm không tên gọi là "Khác".
  const unnamed = groups.length > 1 ? t('space.ungrouped') : t('space.contents');

  const render = (progress: ProgressMap | undefined) => (
    <div className="space-y-4">
      {groups.map((g, i) => (
        <section
          key={g.label ?? ''}
          aria-labelledby={`space-group-${i}`}
          className="overflow-hidden rounded-lg border border-border bg-surface"
        >
          <div className="flex items-center justify-between gap-3 border-b border-border bg-surface-2 px-3 py-2">
            <h2 id={`space-group-${i}`} className="min-w-0 text-sm font-semibold break-words">
              {g.label ?? unnamed}
            </h2>
            <span className="shrink-0 text-xs text-muted tabular-nums">
              {t('home.itemCount', { n: g.items.length })}
            </span>
          </div>
          <ul className="divide-y divide-border">
            {g.items.map((item) => (
              <ItemRow
                key={item.id}
                item={item}
                spaceSlug={space.slug}
                editHref={editHref}
                progress={progress?.get(item.id)}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );

  if (account === null) return render(undefined);
  return <WithSpaceProgress spaceId={space.id}>{render}</WithSpaceProgress>;
}

/** Chiều cao thật của khối tiêu đề (tên dài thì xuống dòng), để cột giới thiệu ghim ngay dưới nó. */
function useHeight() {
  const ref = useRef<HTMLElement>(null);
  const [height, setHeight] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setHeight(el.offsetHeight);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, height] as const;
}

/**
 * Trang không gian (P1-23): tiêu đề trên cùng, giới thiệu (bìa + mô tả) cạnh danh sách mục. Từ 1024px
 * tiêu đề và cột giới thiệu ghim tại chỗ, chỉ danh sách mục cuộn; màn hẹp hơn thì cả trang cuộn.
 */
export function SpacePage({ access }: { access: GateAccess }) {
  const { space } = access;
  // space_access.can_edit = can_edit_space(): admin, chủ không gian hoặc biên tập viên cùng sửa
  // (D-36). isAdmin giữ cho trường hợp server cũ chưa trả can_edit.
  const { isAdmin } = useAuth();
  const canEdit = access.can_edit === true || (access.can_edit === undefined && isAdmin);

  const hasAbout = Boolean(space.cover_path || space.description_md);
  const [headerRef, headerHeight] = useHeight();
  // --space-top: mép dưới header của app (56px + viền). --space-list: mép dưới khối tiêu đề đã ghim.
  const pins = {
    '--space-top': 'calc(3.5rem + 1px + env(safe-area-inset-top))',
    '--space-list': `calc(var(--space-top) + ${headerHeight}px)`,
  } as CSSProperties;

  return (
    <article className="space-y-5" style={pins}>
      {/* -mt-8 pt-8 ăn vào lề trên của <main>: ghim đúng chỗ đang đứng, che mục cuộn phía sau. */}
      <header
        ref={headerRef}
        className={cx(
          'flex flex-wrap items-center gap-3 border-b border-border bg-bg pb-4 lg:sticky lg:top-(--space-top) lg:z-20 lg:-mt-8 lg:pt-8 print:static',
          // Có hình nền (D-78): nền đặc thành một mảng lạc lõng, nên trong suốt; lúc ghim thì mờ phía sau.
          'in-data-wallpaper:bg-transparent lg:in-data-wallpaper:-mx-4 lg:in-data-wallpaper:bg-bg/80 lg:in-data-wallpaper:px-4 lg:in-data-wallpaper:backdrop-blur',
        )}
      >
        <span
          className={cx(
            'flex size-11 shrink-0 items-center justify-center rounded-lg text-xl text-text',
            accentClasses(toAccent(space.accent)).soft,
          )}
        >
          <SpaceIcon space={space} />
        </span>
        <div className="min-w-0 flex-1 space-y-1">
          <h1 className="text-2xl font-semibold break-words">{space.title}</h1>
          <div className="flex flex-wrap gap-2">
            <AccessBadge visibility={space.visibility} />
            {space.status === 'draft' && <Badge tone="warning">{t('space.draft')}</Badge>}
          </div>
        </div>
        {canEdit && (
          <ButtonLink
            to={`/admin/spaces/${space.id}`}
            variant="secondary"
            size="sm"
            icon={<Pencil className="size-4" aria-hidden="true" />}
          >
            {t('space.edit')}
          </ButtonLink>
        )}
      </header>

      <div
        className={cx(
          'grid grid-cols-1 items-start gap-5',
          hasAbout && 'lg:grid-cols-[18rem_minmax(0,1fr)]',
        )}
      >
        {hasAbout && (
          // Mô tả dài hơn màn hình thì cuộn riêng trong khung (chừa 2rem lề dưới của <main>).
          <div className="min-w-0 overflow-hidden rounded-lg border border-border bg-surface lg:sticky lg:top-[calc(var(--space-list)+1.25rem)] lg:flex lg:max-h-[calc(100dvh-var(--space-list)-3.25rem)] lg:flex-col print:static print:max-h-none">
            {space.cover_path && (
              <SpaceCover
                space={space}
                className="aspect-[5/2] w-full shrink-0 sm:aspect-[4/1] lg:aspect-video"
              />
            )}
            {space.description_md && (
              <ScrollArea
                rootClassName="lg:flex lg:min-h-0 lg:flex-col"
                className="lg:min-h-0 lg:overflow-y-auto"
              >
                <MarkdownView className="p-3 text-sm">{space.description_md}</MarkdownView>
              </ScrollArea>
            )}
          </div>
        )}
        {/* scroll-mt: Tab ngược lên mục phía trên thì mục không nằm khuất sau tiêu đề ghim. */}
        <div className="min-w-0 lg:[&_a]:scroll-mt-[calc(var(--space-list)+1.25rem)]">
          <SpaceItems access={access} canEdit={canEdit} />
        </div>
      </div>
    </article>
  );
}
