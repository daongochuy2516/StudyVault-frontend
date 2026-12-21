import { StickyNote } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  newAnnotationId,
  useAddAnnotation,
  useClearItemAnnotations,
  useDeleteAnnotation,
  useItemAnnotations,
  useUpdateAnnotation,
  type AnnotationColor,
  type LessonAnchor,
  type ReaderAnnotation,
} from '../../../api/annotations';
import { errorMessage } from '../../../api/errors';
import { AnnotationPopover } from '../../../components/pdf/annotations/AnnotationPopover';
import { ClearAllButton } from '../../../components/pdf/annotations/ClearAllButton';
import {
  GuestMoveBanner,
  guestPendingIcon,
  guestPendingLabel,
  useGuestMove,
} from '../../../components/pdf/annotations/GuestMoveBanner';
import { NoteListItem } from '../../../components/pdf/annotations/NoteListItem';
import { NotesSheet } from '../../../components/pdf/annotations/NotesSheet';
import { rangeRect, useTrackedRect } from '../../../components/pdf/annotations/useTrackedRect';
import {
  caretAt,
  clearTextSelection,
  useTextSelection,
} from '../../../components/pdf/annotations/useTextSelection';
import { useBookmarkMode } from '../../../components/pdf/BookmarkButton';
import { IconButton, LoadError, Spinner, cx, useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { TocEntryLike } from '../LessonToc';
import { flashRange } from './dom';
import { useLessonAnnotationLayer } from './useLessonAnnotationLayer';

const EMPTY: ReaderAnnotation<'lesson'>[] = [];

type Pop =
  | { kind: 'new'; anchor: LessonAnchor; range: Range; keyboard: boolean }
  | { kind: 'edit'; id: string; range: Range };

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

/** Số tô sáng / ghi chú của bài (cho nút "Ghi chú" trên thanh công cụ). */
export function useLessonAnnotationCount(itemId: string): number {
  const mode = useBookmarkMode(itemId);
  const list = useItemAnnotations(itemId, 'lesson', mode);
  return (list.data ?? EMPTY).filter((a) => a.kind !== 'ink').length;
}

export interface LessonNotesButtonProps {
  itemId: string;
  onClick: () => void;
  className?: string;
}

/** Nút mở bảng Ghi chú trên thanh công cụ đọc (từ 640px; dưới 640px là nút nổi). */
export function LessonNotesButton({ itemId, onClick, className }: LessonNotesButtonProps) {
  const n = useLessonAnnotationCount(itemId);
  const mode = useBookmarkMode(itemId);
  const pending = useGuestMove(itemId, 'lesson', mode).count;
  return (
    <IconButton
      label={guestPendingLabel(t('annot.panel.open', { n }), pending)}
      icon={guestPendingIcon(<StickyNote className="size-5" aria-hidden="true" />, pending)}
      aria-haspopup="dialog"
      onClick={onClick}
      className={className}
      data-annot-panel-open=""
    />
  );
}

export interface LessonAnnotationsProps {
  itemId: string;
  /** Phần tử thân bài (cùng phần tử của tìm trong bài / đọc to). */
  article: HTMLElement | null;
  toc: readonly TocEntryLike[];
  panelOpen: boolean;
  onPanelOpenChange: (open: boolean) => void;
  /**
   * Vị trí nút nổi mở bảng Ghi chú dưới 640px (`bottom-*`); chỉ hiện khi đã có ghi chú hoặc có
   * ghi chú khách chờ chuyển. Không truyền = không có nút nổi.
   */
  fabClassName?: string;
}

/**
 * Tô sáng / ghi chú trong trình đọc bài học (P6-14): chọn chữ → ô nổi (màu, ghi chú); bấm đoạn đã
 * tô → đổi màu / sửa / xoá; bảng Ghi chú (bottom sheet dưới 640px) liệt kê theo thứ tự trong bài,
 * cuối cùng là đoạn mồ côi (không còn khớp sau khi bài được sửa).
 */
export function LessonAnnotations({
  itemId,
  article,
  toc,
  panelOpen,
  onPanelOpenChange,
  fabClassName,
}: LessonAnnotationsProps) {
  const mode = useBookmarkMode(itemId);
  const list = useItemAnnotations(itemId, 'lesson', mode);
  const items = list.data ?? EMPTY;
  const layer = useLessonAnnotationLayer(article, items);
  const add = useAddAnnotation(itemId, 'lesson', mode);
  const update = useUpdateAnnotation(itemId, 'lesson', mode);
  const remove = useDeleteAnnotation(itemId, 'lesson', mode);
  const clear = useClearItemAnnotations(itemId, 'lesson', mode);
  const guest = useGuestMove(itemId, 'lesson', mode);
  const notify = useNotify();
  const [pop, setPop] = useState<Pop | null>(null);
  const [lastColor, setLastColor] = useState<AnnotationColor>('yellow');

  // Vùng chọn mới → ô nổi "tô sáng"; bỏ chọn → đóng ô nổi (trừ khi đang gõ ghi chú trong đó).
  const describe = layer.describe;
  useTextSelection(article, mode !== 'off', (selection) => {
    if (selection) {
      const anchor = describe(selection.range);
      if (anchor === 'tooLong') {
        notify.info(t('annot.tooLong'));
        return;
      }
      if (anchor)
        setPop({ kind: 'new', anchor, range: selection.range, keyboard: selection.viaKeyboard });
      return;
    }
    if (document.activeElement?.closest('[data-annot-popover]')) return;
    setPop((p) => (p?.kind === 'new' ? null : p));
  });

  // Bấm vào đoạn đã tô (không đang chọn chữ) → ô nổi sửa.
  const { annotationAt, rangeOf } = layer;
  useEffect(() => {
    if (!article) return;
    const onClick = (e: MouseEvent) => {
      const sel = article.ownerDocument.getSelection?.();
      if (sel && !sel.isCollapsed) return;
      const caret = caretAt(article.ownerDocument, e.clientX, e.clientY) ?? {
        node: e.target as Node,
        offset: 0,
      };
      const hit = annotationAt(caret.node, caret.offset);
      if (!hit) return;
      const range = rangeOf(hit.id);
      if (range) setPop({ kind: 'edit', id: hit.id, range });
    };
    article.addEventListener('click', onClick);
    return () => article.removeEventListener('click', onClick);
  }, [article, annotationAt, rangeOf]);

  // Ghi chú đang sửa đã bị xoá (ở bảng Ghi chú, ở tab khác…): đóng ô nổi.
  const editing = pop?.kind === 'edit' ? (items.find((a) => a.id === pop.id) ?? null) : null;
  if (pop?.kind === 'edit' && !editing) setPop(null);

  const popRange = pop?.range ?? null;
  const measure = useMemo(() => (popRange ? () => rangeRect(popRange) : null), [popRange]);
  const rect = useTrackedRect(measure);

  const fail = useCallback((e: unknown) => notify.error(errorMessage(e)), [notify]);

  const create = (color: AnnotationColor, noteMd: string | null) => {
    if (pop?.kind !== 'new') return;
    if (mode === 'off') {
      notify.info(t('annot.locked'));
      return;
    }
    add.mutate(
      { id: newAnnotationId(), kind: 'highlight', anchor: pop.anchor, color, noteMd },
      {
        onSuccess: () => notify.success(t(noteMd ? 'annot.noteSaved' : 'annot.added')),
        onError: fail,
      },
    );
    clearTextSelection();
    setPop(null);
  };

  const jumpTo = (id: string) => {
    const range = rangeOf(id);
    onPanelOpenChange(false);
    if (!range) return;
    requestAnimationFrame(() => {
      const el =
        range.startContainer.nodeType === Node.ELEMENT_NODE
          ? (range.startContainer as Element)
          : range.startContainer.parentElement;
      el?.scrollIntoView?.({
        block: 'center',
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
      flashRange(range);
    });
  };

  const headingText = (slug: string | undefined) =>
    slug === undefined
      ? t('annot.panel.top')
      : (toc.find((e) => e.slug === slug)?.text ?? t('annot.panel.top'));

  const entry = (a: ReaderAnnotation<'lesson'>, placed: boolean) => (
    <NoteListItem
      key={a.id}
      id={a.id}
      color={a.color}
      quote={a.anchor.quote ?? null}
      noteMd={a.noteMd}
      where={placed ? headingText(a.anchor.heading) : undefined}
      onJump={placed ? () => jumpTo(a.id) : undefined}
      onColor={(color) => update.mutate({ id: a.id, color }, { onError: fail })}
      onSaveNote={(noteMd) =>
        update.mutate(
          { id: a.id, noteMd },
          { onSuccess: () => notify.success(t('annot.noteSaved')), onError: fail },
        )
      }
      onDelete={() =>
        remove.mutate(a.id, {
          onSuccess: () => notify.info(t('annot.deleted')),
          onError: fail,
        })
      }
      deleting={remove.isPending && remove.variables === a.id}
    />
  );

  const count = items.filter((a) => a.kind !== 'ink').length;
  const loading = mode !== 'off' && list.isPending;
  const busy = add.isPending || update.isPending;
  const showFab = fabClassName !== undefined && (count > 0 || guest.count > 0);

  return (
    <>
      {pop && rect && (
        <AnnotationPopover
          // Ô nổi mới cho mỗi đoạn: trạng thái "đang soạn ghi chú" không dính sang đoạn khác.
          key={pop.kind === 'edit' ? pop.id : 'new'}
          rect={rect}
          focusOnOpen={pop.kind === 'new' && pop.keyboard}
          target={
            pop.kind === 'edit' && editing
              ? { kind: 'edit', color: editing.color, noteMd: editing.noteMd }
              : { kind: 'new' }
          }
          busy={busy}
          onPickColor={(color) => {
            setLastColor(color);
            if (pop.kind === 'new') create(color, null);
            else update.mutate({ id: pop.id, color }, { onError: fail });
          }}
          onSaveNote={(note) => {
            if (pop.kind === 'new') {
              create(lastColor, note || null);
              return;
            }
            update.mutate(
              { id: pop.id, noteMd: note },
              { onSuccess: () => notify.success(t('annot.noteSaved')), onError: fail },
            );
          }}
          onDelete={
            pop.kind === 'edit'
              ? () => {
                  remove.mutate(pop.id, {
                    onSuccess: () => notify.info(t('annot.deleted')),
                    onError: fail,
                  });
                  setPop(null);
                }
              : undefined
          }
          onClose={() => {
            if (pop.kind === 'new') clearTextSelection();
            setPop(null);
          }}
        />
      )}

      {showFab && (
        <IconButton
          variant="secondary"
          label={guestPendingLabel(t('annot.panel.open', { n: count }), guest.count)}
          icon={guestPendingIcon(<StickyNote className="size-5" aria-hidden="true" />, guest.count)}
          aria-haspopup="dialog"
          onClick={() => onPanelOpenChange(true)}
          className={cx('fixed left-4 z-30 shadow-lg sm:hidden print:hidden', fabClassName)}
          data-annot-fab=""
        />
      )}

      <NotesSheet
        open={panelOpen}
        onClose={() => onPanelOpenChange(false)}
        title={`${t('annot.panel.title')} (${count})`}
        footer={
          <div className="flex flex-col gap-2">
            {mode !== 'off' && (
              <p className="text-xs text-muted">
                {t(mode === 'guest' ? 'annot.panel.guestNote' : 'annot.panel.privateNote')}
              </p>
            )}
            <ClearAllButton
              count={count}
              pending={clear.isPending}
              onConfirm={() =>
                clear.mutate(undefined, {
                  onSuccess: () => notify.info(t('annot.panel.deletedAll')),
                  onError: fail,
                })
              }
            />
          </div>
        }
      >
        <GuestMoveBanner itemId={itemId} target="lesson" mode={mode} />
        {loading ? (
          <div className="flex justify-center py-6">
            <Spinner label={t('annot.panel.loading')} />
          </div>
        ) : list.isError ? (
          <LoadError
            message={errorMessage(list.error)}
            onRetry={() => void list.refetch()}
            retrying={list.isFetching}
          />
        ) : count === 0 ? (
          <p className="text-sm text-muted">{t('annot.panel.empty')}</p>
        ) : (
          <div className="flex flex-col gap-4">
            {layer.placed.length > 0 && (
              <ul className="flex flex-col gap-2" data-annot-list="">
                {layer.placed.map((p) => entry(p.annotation, true))}
              </ul>
            )}
            {layer.orphans.length > 0 && (
              <section aria-labelledby={`orphans-${itemId}`} className="flex flex-col gap-2">
                <h3 id={`orphans-${itemId}`} className="text-sm font-semibold text-text">
                  {t('annot.panel.orphans', { n: layer.orphans.length })}
                </h3>
                <p className="text-xs text-muted">{t('annot.panel.orphansHint')}</p>
                <ul className="flex flex-col gap-2" data-annot-orphans="">
                  {layer.orphans.map((a) => entry(a, false))}
                </ul>
              </section>
            )}
          </div>
        )}
      </NotesSheet>
    </>
  );
}
