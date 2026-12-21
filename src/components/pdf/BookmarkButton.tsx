import { Bookmark, BookmarkCheck, BookMarked, Trash2 } from 'lucide-react';
import { useContext, useState, type ReactNode } from 'react';
import {
  useAddBookmark,
  useDeleteBookmark,
  useItemBookmarks,
  type BookmarkMode,
} from '../../api/annotations';
import { errorMessage } from '../../api/errors';
import { AuthContext, useAccountIdentity } from '../../auth/AuthContext';
import { t } from '../../i18n/t';
import { Button } from '../ui/Button';
import { cx } from '../ui/cx';
import { IconButton } from '../ui/IconButton';
import { Modal } from '../ui/Modal';
import { Spinner } from '../ui/Spinner';
import { useNotify } from '../ui/useNotify';

/*
  Dấu trang (P6-17), phần dùng chung giữa trình đọc bài học và trình xem PDF:
  - BookmarkButton: nút bật / tắt dấu trang cho vị trí hiện tại (heading / trang).
  - BookmarkListDialog: danh sách dấu trang của mục (mở tới, xoá).
  - PdfBookmarks: hai nút trên thanh công cụ của PdfViewer (trang hiện tại + danh sách).
  Tài khoản lưu trên server (014_annotations, riêng tư kể cả với admin); khách lưu trên máy.
*/

/**
 * Nguồn dấu trang theo danh tính hiện tại: tài khoản thật → server, còn lại → máy này. Đang đọc
 * phiên (AuthProvider 'loading') → 'off': chưa biết là ai thì không hiện dấu trang của khách, và
 * không ghi nhầm vào máy thay vì tài khoản. Không có AuthProvider (xem trước, test) → theo danh tính.
 */
export function useBookmarkMode(itemId: string | undefined): BookmarkMode {
  const auth = useContext(AuthContext);
  const account = useAccountIdentity();
  if (!itemId || auth?.status === 'loading') return 'off';
  return account ? 'account' : 'guest';
}

/** Ghi chú dưới danh sách theo nguồn ('off' = chưa biết danh tính: không ghi chú). */
export function bookmarkFootnote(mode: BookmarkMode): string | undefined {
  if (mode === 'guest') return t('bookmarks.guestNote');
  if (mode === 'account') return t('bookmarks.privateNote');
  return undefined;
}

export interface BookmarkButtonProps {
  /** Vị trí hiện tại đã có dấu trang. */
  active: boolean;
  pending?: boolean;
  disabled?: boolean;
  onToggle: () => void;
  labelAdd: string;
  labelRemove: string;
  className?: string;
}

export function BookmarkButton({
  active,
  pending,
  disabled,
  onToggle,
  labelAdd,
  labelRemove,
  className,
}: BookmarkButtonProps) {
  return (
    <IconButton
      label={active ? labelRemove : labelAdd}
      icon={
        active ? (
          <BookmarkCheck className="size-5 text-accent" aria-hidden="true" />
        ) : (
          <Bookmark className="size-5" aria-hidden="true" />
        )
      }
      aria-pressed={active}
      loading={pending}
      disabled={disabled}
      onClick={onToggle}
      className={className}
      data-bookmark-toggle=""
    />
  );
}

export interface BookmarkListEntry {
  id: string;
  primary: string;
  secondary?: string;
}

export interface BookmarkListDialogProps {
  open: boolean;
  onClose: () => void;
  entries: readonly BookmarkListEntry[];
  loading?: boolean;
  error?: string | null;
  onOpenEntry: (id: string) => void;
  onDeleteEntry: (id: string) => void;
  deletingId?: string | null;
  /** Ghi chú dưới danh sách (vd. "Dấu trang chỉ lưu trên máy này"). */
  footnote?: ReactNode;
  /** Nút thêm dấu trang cho vị trí hiện tại (đặt trên đầu danh sách). */
  addSlot?: ReactNode;
}

export function BookmarkListDialog({
  open,
  onClose,
  entries,
  loading,
  error,
  onOpenEntry,
  onDeleteEntry,
  deletingId,
  footnote,
  addSlot,
}: BookmarkListDialogProps) {
  return (
    <Modal open={open} onClose={onClose} title={t('bookmarks.title')} size="sm">
      <div className="flex flex-col gap-3">
        {addSlot}
        {loading ? (
          <div className="flex justify-center py-4">
            <Spinner label={t('bookmarks.loading')} />
          </div>
        ) : error ? (
          <p role="alert" className="text-sm text-danger">
            {error}
          </p>
        ) : entries.length === 0 ? (
          <p className="text-sm text-muted">{t('bookmarks.empty')}</p>
        ) : (
          <ul className="-mx-2 flex flex-col" data-bookmark-list="">
            {entries.map((e) => (
              <li key={e.id} className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onOpenEntry(e.id)}
                  className="flex min-h-11 min-w-0 flex-1 flex-col items-start justify-center rounded-lg px-2 py-1.5 text-left hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  <span className="w-full truncate text-sm font-medium text-text">{e.primary}</span>
                  {e.secondary && (
                    <span className="w-full truncate text-xs text-muted">{e.secondary}</span>
                  )}
                </button>
                <IconButton
                  label={t('bookmarks.delete', { label: e.primary })}
                  icon={<Trash2 className="size-4" aria-hidden="true" />}
                  loading={deletingId === e.id}
                  onClick={() => onDeleteEntry(e.id)}
                />
              </li>
            ))}
          </ul>
        )}
        {footnote && <p className="text-xs text-muted">{footnote}</p>}
      </div>
    </Modal>
  );
}

export interface PdfBookmarksProps {
  itemId: string;
  /** Trang đang xem, đếm từ 1. */
  page: number;
  numPages: number;
  onGoTo: (page: number) => void;
  className?: string;
}

/** Nút dấu trang cho trang hiện tại + danh sách dấu trang, trên thanh công cụ PdfViewer. */
export function PdfBookmarks({ itemId, page, numPages, onGoTo, className }: PdfBookmarksProps) {
  const mode = useBookmarkMode(itemId);
  const list = useItemBookmarks(itemId, 'pdf', mode);
  const add = useAddBookmark(itemId, 'pdf', mode);
  const remove = useDeleteBookmark(itemId, 'pdf', mode);
  const notify = useNotify();
  const [open, setOpen] = useState(false);

  const bookmarks = list.data ?? [];
  const here = bookmarks.find((b) => b.anchor.page === page);
  const busy = add.isPending || remove.isPending;
  // 'off': truy vấn tắt nên isPending mãi true; không quay vòng, chỉ khoá nút.
  const loading = mode !== 'off' && list.isPending;
  const locked = mode === 'off' || loading;

  const toggle = () => {
    if (busy || locked) return;
    if (here) {
      remove.mutate(here.id, {
        onSuccess: () => notify.info(t('bookmarks.removed')),
        onError: (e) => notify.error(errorMessage(e)),
      });
    } else {
      add.mutate(
        { anchor: { page }, label: t('bookmarks.pdfPage', { page }) },
        {
          onSuccess: () => notify.success(t('bookmarks.added')),
          onError: (e) => notify.error(errorMessage(e)),
        },
      );
    }
  };

  const entries = [...bookmarks]
    .sort((a, b) => a.anchor.page - b.anchor.page)
    .map((b) => ({
      id: b.id,
      primary: b.label ?? t('bookmarks.pdfPage', { page: b.anchor.page }),
      secondary:
        b.anchor.page > numPages
          ? t('bookmarks.pageMissing')
          : t('bookmarks.pdfPageOf', { page: b.anchor.page, total: numPages }),
    }));

  return (
    <span className={cx('inline-flex items-center gap-1', className)}>
      <BookmarkButton
        active={here !== undefined}
        pending={busy}
        disabled={locked}
        onToggle={toggle}
        labelAdd={t('bookmarks.addPage', { page })}
        labelRemove={t('bookmarks.removePage', { page })}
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
          if (b) onGoTo(Math.min(numPages, b.anchor.page));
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
            {here ? t('bookmarks.removePage', { page }) : t('bookmarks.addPage', { page })}
          </Button>
        }
      />
    </span>
  );
}
