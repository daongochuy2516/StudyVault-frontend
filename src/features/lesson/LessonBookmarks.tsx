import { BookMarked } from 'lucide-react';
import { useState } from 'react';
import {
  useAddBookmark,
  useDeleteBookmark,
  useItemBookmarks,
  type Bookmark,
} from '../../api/annotations';
import { errorMessage } from '../../api/errors';
import {
  BookmarkButton,
  BookmarkListDialog,
  bookmarkFootnote,
  useBookmarkMode,
} from '../../components/pdf/BookmarkButton';
import { Button, IconButton, useNotify } from '../../components/ui';
import { t } from '../../i18n/t';
import type { TocEntryLike } from './LessonToc';

export interface LessonBookmarkControlsProps {
  itemId: string;
  /** Slug heading đang đọc (null = đầu bài, trước heading đầu tiên). */
  activeSlug: string | null;
  toc: readonly TocEntryLike[];
  /** Nhảy tới heading (null = đầu bài). */
  onJump: (slug: string | null) => void;
}

/** Thứ tự trong bài: đầu bài trước, rồi theo mục lục; heading không còn trong bài xếp cuối. */
export function sortLessonBookmarks(
  list: readonly Bookmark<'lesson'>[],
  toc: readonly TocEntryLike[],
): Bookmark<'lesson'>[] {
  const order = new Map(toc.map((e, i) => [e.slug, i] as const));
  const pos = (b: Bookmark<'lesson'>) =>
    b.anchor.heading === undefined ? -1 : (order.get(b.anchor.heading) ?? Number.MAX_SAFE_INTEGER);
  return [...list].sort(
    (a, b) =>
      pos(a) - pos(b) || (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0),
  );
}

/**
 * Dấu trang trong trình đọc bài học (P6-17): nút bật / tắt cho mục đang đọc (từ 640px; dưới 640px
 * nằm trong hộp danh sách để thanh công cụ vừa màn hình) và nút mở danh sách dấu trang.
 */
export function LessonBookmarkControls({
  itemId,
  activeSlug,
  toc,
  onJump,
}: LessonBookmarkControlsProps) {
  const mode = useBookmarkMode(itemId);
  const list = useItemBookmarks(itemId, 'lesson', mode);
  const add = useAddBookmark(itemId, 'lesson', mode);
  const remove = useDeleteBookmark(itemId, 'lesson', mode);
  const notify = useNotify();
  const [open, setOpen] = useState(false);

  const bookmarks = list.data ?? [];
  const slug = activeSlug ?? undefined;
  const here = bookmarks.find((b) => b.anchor.heading === slug);
  const headingText = (s: string | undefined) =>
    s === undefined ? t('bookmarks.lessonTop') : toc.find((e) => e.slug === s)?.text;
  const currentLabel = headingText(slug) ?? t('bookmarks.lessonTop');
  const busy = add.isPending || remove.isPending;
  // 'off' (đang đọc phiên): truy vấn tắt nên isPending mãi true; không quay vòng, chỉ khoá nút.
  const loading = mode !== 'off' && list.isPending;
  const locked = mode === 'off' || loading;

  const toggle = () => {
    if (busy || locked) return;
    if (here) {
      remove.mutate(here.id, {
        onSuccess: () => notify.info(t('bookmarks.removed')),
        onError: (e) => notify.error(errorMessage(e)),
      });
      return;
    }
    add.mutate(
      { anchor: slug === undefined ? {} : { heading: slug }, label: currentLabel },
      {
        onSuccess: () => notify.success(t('bookmarks.added')),
        onError: (e) => notify.error(errorMessage(e)),
      },
    );
  };

  const entries = sortLessonBookmarks(bookmarks, toc).map((b) => {
    const known = headingText(b.anchor.heading);
    return {
      id: b.id,
      primary: b.label ?? known ?? t('bookmarks.lessonTop'),
      secondary:
        known === undefined
          ? t('bookmarks.headingMissing')
          : b.label && b.label !== known
            ? known
            : undefined,
    };
  });

  return (
    <>
      <BookmarkButton
        active={here !== undefined}
        pending={busy}
        disabled={locked}
        onToggle={toggle}
        labelAdd={t('bookmarks.addHeading', { heading: currentLabel })}
        labelRemove={t('bookmarks.removeHeading', { heading: currentLabel })}
        className="max-sm:hidden"
      />
      <IconButton
        label={t('bookmarks.open', { n: bookmarks.length })}
        icon={<BookMarked className="size-5" aria-hidden="true" />}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
        data-bookmark-list-open=""
      />
      <BookmarkListDialog
        open={open}
        onClose={() => setOpen(false)}
        entries={entries}
        loading={loading}
        error={list.isError ? errorMessage(list.error) : null}
        onOpenEntry={(id) => {
          const b = bookmarks.find((x) => x.id === id);
          setOpen(false);
          if (!b) return;
          const target = b.anchor.heading;
          onJump(target !== undefined && toc.some((e) => e.slug === target) ? target : null);
        }}
        onDeleteEntry={(id) => remove.mutate(id, { onError: (e) => notify.error(errorMessage(e)) })}
        deletingId={remove.isPending ? (remove.variables ?? null) : null}
        footnote={bookmarkFootnote(mode)}
        addSlot={
          <Button
            variant="secondary"
            size="sm"
            loading={busy}
            disabled={locked}
            onClick={toggle}
            className="w-full max-sm:h-11"
          >
            {here
              ? t('bookmarks.removeHeading', { heading: currentLabel })
              : t('bookmarks.addHeading', { heading: currentLabel })}
          </Button>
        }
      />
    </>
  );
}
