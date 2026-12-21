import { ChevronRight, Inbox, NotebookText, Pencil } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';
import { groupItems, useSpaceItems, type Item } from '../../api/items';
import { useMySpaceProgress, type SpaceItemProgress } from '../../api/progress';
import { useAccountIdentity, useAuth } from '../../auth/AuthContext';
import { MarkdownView } from '../../components/MarkdownView';
import { Badge, ButtonLink, EmptyState, LoadError, PageSkeleton, cx } from '../../components/ui';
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

  const content = (
    <>
      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
        <ItemTypeIcon type={item.type} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="sr-only">{itemTypeLabel(item.type)}: </span>
        <span className="block font-medium text-text">{item.title}</span>
        {item.summary && (
          <span className="mt-0.5 line-clamp-2 block text-sm text-muted">{item.summary}</span>
        )}
        {url && <span className="mt-0.5 block truncate text-xs text-muted">{url.hostname}</span>}
        {item.type === 'quiz' && item.quizzes && item.quizzes.question_count > 0 && (
          <span className="mt-0.5 block text-xs text-muted">
            {t('quiz.questionCount', { n: formatCount(item.quizzes.question_count) })}
          </span>
        )}
        {progress && <ItemProgressBadge progress={progress} />}
      </span>
    </>
  );

  const rowLink =
    'flex min-h-14 min-w-0 flex-1 items-start gap-3 rounded-xl p-3 transition-colors hover:bg-surface-2';

  return (
    <li className={cx('flex items-center gap-1', isDraft && 'opacity-60')}>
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
  // Chỉ có một nhóm không tên thì bỏ tiêu đề nhóm; có nhiều nhóm thì nhóm không tên gọi là "Khác".
  const showHeadings = groups.length > 1 || groups[0]?.label != null;

  const render = (progress: ProgressMap | undefined) => (
    <div className="space-y-6">
      {groups.map((g, i) => (
        // Chỉ đặt tên cho section khi có tiêu đề nhóm: một nhóm duy nhất không tên mà đọc là
        // "Khác" thì vô nghĩa.
        <section
          key={g.label ?? ''}
          aria-labelledby={showHeadings ? `space-group-${i}` : undefined}
        >
          {showHeadings && (
            <h2
              id={`space-group-${i}`}
              className="mb-2 px-3 text-sm font-semibold uppercase tracking-wide text-muted"
            >
              {g.label ?? t('space.ungrouped')}
            </h2>
          )}
          <ul className="divide-y divide-border rounded-2xl border border-border bg-surface p-1">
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

/** Trang không gian (P1-23): bìa, tiêu đề, mô tả, danh sách mục theo nhóm. */
export function SpacePage({ access }: { access: GateAccess }) {
  const { space } = access;
  // space_access.can_edit = can_edit_space(): admin, chủ không gian hoặc biên tập viên cùng sửa
  // (D-36). isAdmin giữ cho trường hợp server cũ chưa trả can_edit.
  const { isAdmin } = useAuth();
  const canEdit = access.can_edit === true || (access.can_edit === undefined && isAdmin);

  return (
    <article className="space-y-6">
      <header className="overflow-hidden rounded-2xl border border-border bg-surface">
        {space.cover_path ? (
          <SpaceCover space={space} className="aspect-[2/1] w-full sm:aspect-[3/1]" />
        ) : (
          // Không có bìa: dải màu nhấn mỏng, icon đã nằm cạnh tiêu đề nên không lặp ở đây.
          <div
            aria-hidden="true"
            className={cx('h-16 w-full sm:h-20', accentClasses(toAccent(space.accent)).gradient)}
          />
        )}
        <div className="space-y-3 p-5 sm:p-6">
          <div className="flex flex-wrap items-start gap-3">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-xl text-text">
              <SpaceIcon space={space} />
            </span>
            <div className="min-w-0 flex-1 space-y-1">
              <h1 className="text-2xl font-bold break-words sm:text-3xl">{space.title}</h1>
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
          </div>
          {space.description_md && <MarkdownView>{space.description_md}</MarkdownView>}
        </div>
      </header>

      <SpaceItems access={access} canEdit={canEdit} />
    </article>
  );
}
