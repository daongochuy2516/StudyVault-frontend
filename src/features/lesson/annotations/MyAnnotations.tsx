import { BookMarked, FileText, NotebookPen, Trash2 } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import {
  useDeleteMyAnnotations,
  useMyBookmarks,
  useMyNotes,
  type MyBookmark,
  type MyNote,
  type MyNoteGroup,
} from '../../../api/annotations';
import { errorMessage } from '../../../api/errors';
import { useAccountIdentity } from '../../../auth/AuthContext';
import { SWATCH_CLASS } from '../../../components/pdf/annotations/styles';
import {
  Badge,
  Button,
  ConfirmDialog,
  LoadError,
  PageSkeleton,
  cx,
  useNotify,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import { headingId } from '../../../lib/slug';

/** Mỗi mục hiện tối đa chừng này dòng, còn lại sau nút "Xem thêm". */
const PER_GROUP = 5;

/** Link tới một chỗ trong mục: bài học `#h-<slug>`, PDF `?page=`. */
export function itemHref(
  spaceSlug: string,
  itemSlug: string,
  where: { heading?: string | null; page?: number | null },
): string {
  const base = `/s/${spaceSlug}/${itemSlug}`;
  if (where.page && where.page > 1) return `${base}?page=${where.page}`;
  if (where.heading) return `${base}#${headingId(where.heading)}`;
  return base;
}

interface BookmarkGroup {
  itemId: string;
  title: string;
  type: 'lesson' | 'pdf';
  itemSlug: string;
  spaceSlug: string;
  spaceTitle: string;
  rows: MyBookmark[];
}

/** Gom dấu trang theo mục, giữ thứ tự mới nhất trước của my_bookmarks(). */
export function groupBookmarks(rows: readonly MyBookmark[]): BookmarkGroup[] {
  const map = new Map<string, BookmarkGroup>();
  for (const b of rows) {
    let g = map.get(b.item_id);
    if (!g) {
      g = {
        itemId: b.item_id,
        title: b.title,
        type: b.type,
        itemSlug: b.item_slug,
        spaceSlug: b.space_slug,
        spaceTitle: b.space_title,
        rows: [],
      };
      map.set(b.item_id, g);
    }
    g.rows.push(b);
  }
  return [...map.values()];
}

function GroupCard({
  title,
  type,
  href,
  spaceTitle,
  children,
  extra,
}: {
  title: string;
  type: 'lesson' | 'pdf';
  href: string;
  spaceTitle: string;
  children: ReactNode;
  extra?: ReactNode;
}) {
  return (
    <li className="flex min-w-0 flex-col gap-2 rounded-xl border border-border bg-surface p-4">
      <div className="flex min-w-0 flex-wrap items-center gap-2">
        <Link
          to={href}
          className="min-w-0 truncate leading-11 font-medium text-text hover:text-accent hover:underline sm:leading-normal"
        >
          {title}
        </Link>
        <Badge>{t(type === 'pdf' ? 'annot.me.pdf' : 'annot.me.lesson')}</Badge>
      </div>
      <p className="truncate text-xs text-muted">{t('annot.me.inSpace', { space: spaceTitle })}</p>
      <ul className="flex flex-col gap-1">{children}</ul>
      {extra}
    </li>
  );
}

function MoreToggle({
  hidden,
  open,
  onToggle,
}: {
  hidden: number;
  open: boolean;
  onToggle: () => void;
}) {
  if (hidden <= 0) return null;
  return (
    <Button size="sm" variant="ghost" onClick={onToggle} className="self-start">
      {open ? t('annot.me.less') : t('annot.me.more', { n: hidden })}
    </Button>
  );
}

function BookmarkGroupCard({ group }: { group: BookmarkGroup }) {
  const [open, setOpen] = useState(false);
  const shown = open ? group.rows : group.rows.slice(0, PER_GROUP);
  return (
    <GroupCard
      title={group.title}
      type={group.type}
      href={itemHref(group.spaceSlug, group.itemSlug, {})}
      spaceTitle={group.spaceTitle}
      extra={
        <MoreToggle
          hidden={group.rows.length - PER_GROUP}
          open={open}
          onToggle={() => setOpen((v) => !v)}
        />
      }
    >
      {shown.map((b) => {
        const heading = typeof b.anchor.heading === 'string' ? b.anchor.heading : null;
        const page = typeof b.anchor.page === 'number' ? b.anchor.page : null;
        const label =
          b.label ??
          (page !== null ? t('annot.panel.page', { page }) : (heading ?? t('annot.panel.top')));
        return (
          <li key={b.id}>
            <Link
              to={itemHref(group.spaceSlug, group.itemSlug, { heading, page })}
              className="flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm text-text hover:bg-surface-2 sm:min-h-9"
            >
              <BookMarked className="size-4 shrink-0 text-muted" aria-hidden="true" />
              <span className="min-w-0 truncate">{label}</span>
            </Link>
          </li>
        );
      })}
    </GroupCard>
  );
}

function NoteRow({ group, note }: { group: MyNoteGroup; note: MyNote }) {
  return (
    <li>
      <Link
        to={itemHref(group.spaceSlug, group.itemSlug, { heading: note.heading, page: note.page })}
        className="flex min-h-11 items-start gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-surface-2"
      >
        <span
          aria-hidden="true"
          className={cx('mt-1.5 size-2.5 shrink-0 rounded-full', SWATCH_CLASS[note.color])}
        />
        <span className="flex min-w-0 flex-col gap-0.5">
          {note.quote && (
            <span className="line-clamp-2 text-text italic break-words">“{note.quote}”</span>
          )}
          {note.noteMd && (
            <span className="line-clamp-3 whitespace-pre-wrap text-muted break-words">
              {note.noteMd}
            </span>
          )}
          {note.page !== null && (
            <span className="text-xs text-muted">{t('annot.panel.page', { page: note.page })}</span>
          )}
        </span>
      </Link>
    </li>
  );
}

function NoteGroupCard({ group }: { group: MyNoteGroup }) {
  const [open, setOpen] = useState(false);
  const shown = open ? group.notes : group.notes.slice(0, PER_GROUP);
  return (
    <GroupCard
      title={group.title}
      type={group.type}
      href={itemHref(group.spaceSlug, group.itemSlug, {})}
      spaceTitle={group.spaceTitle}
      extra={
        <MoreToggle
          hidden={group.notes.length - PER_GROUP}
          open={open}
          onToggle={() => setOpen((v) => !v)}
        />
      }
    >
      {shown.map((n) => (
        <NoteRow key={n.id} group={group} note={n} />
      ))}
    </GroupCard>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted">
      {children}
    </p>
  );
}

/**
 * Trang /me (W9): "Dấu trang" (my_bookmarks) và "Ghi chú của tôi" (my_annotations + tên mục đọc
 * thẳng bảng items có RLS), gom theo mục; nút xoá mọi ghi chú và dấu trang (delete_my_annotations).
 */
export function MyAnnotationsSections() {
  const account = useAccountIdentity();
  const enabled = account !== null;
  const bookmarks = useMyBookmarks(enabled);
  const notes = useMyNotes(enabled);
  const remove = useDeleteMyAnnotations();
  const notify = useNotify();
  const [confirm, setConfirm] = useState(false);
  if (!enabled) return null;

  const bookmarkGroups = groupBookmarks(bookmarks.data ?? []);
  const noteGroups = notes.data ?? [];

  return (
    <div className="flex flex-col gap-8" data-me-annotations="">
      <section aria-labelledby="me-bookmarks" className="flex flex-col gap-3">
        <h2 id="me-bookmarks" className="flex items-center gap-2 text-lg font-semibold text-text">
          <BookMarked className="size-5 text-accent" aria-hidden="true" />
          {t('annot.me.bookmarks')}
        </h2>
        {bookmarks.isPending ? (
          <PageSkeleton variant="list" />
        ) : bookmarks.isError ? (
          <LoadError
            message={t('annot.me.loadFailed')}
            onRetry={() => void bookmarks.refetch()}
            retrying={bookmarks.isFetching}
          />
        ) : bookmarkGroups.length === 0 ? (
          <Empty>{t('annot.me.bookmarksEmpty')}</Empty>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {bookmarkGroups.map((g) => (
              <BookmarkGroupCard key={g.itemId} group={g} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="me-notes" className="flex flex-col gap-3">
        <h2 id="me-notes" className="flex items-center gap-2 text-lg font-semibold text-text">
          <NotebookPen className="size-5 text-accent" aria-hidden="true" />
          {t('annot.me.notes')}
        </h2>
        {notes.isPending ? (
          <PageSkeleton variant="list" />
        ) : notes.isError ? (
          <LoadError
            message={t('annot.me.loadFailed')}
            onRetry={() => void notes.refetch()}
            retrying={notes.isFetching}
          />
        ) : noteGroups.length === 0 ? (
          <Empty>{t('annot.me.notesEmpty')}</Empty>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {noteGroups.map((g) => (
              <NoteGroupCard key={g.itemId} group={g} />
            ))}
          </ul>
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="flex items-center gap-1.5 text-xs text-muted">
            <FileText className="size-3.5" aria-hidden="true" />
            {t('annot.me.privacy')}
          </p>
          {/* Luôn bật: dòng ở mục đã mất quyền xem không hiện ở đây nhưng vẫn thuộc về người dùng. */}
          <Button
            size="sm"
            variant="ghost"
            icon={<Trash2 className="size-4" aria-hidden="true" />}
            onClick={() => setConfirm(true)}
            className="self-start text-danger"
          >
            {t('annot.me.deleteAll')}
          </Button>
        </div>
      </section>

      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={t('annot.me.deleteAllTitle')}
        message={t('annot.me.deleteAllBody')}
        confirmLabel={t('annot.me.deleteAll')}
        danger
        onConfirm={async () => {
          try {
            const n = await remove.mutateAsync({});
            notify.success(t('annot.me.deletedAll', { n }));
          } catch (e) {
            notify.error(errorMessage(e));
            throw e;
          }
        }}
      />
    </div>
  );
}
