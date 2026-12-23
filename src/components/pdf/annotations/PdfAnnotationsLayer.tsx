import { Eraser, Highlighter, ListTodo, PenLine, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState, type RefObject } from 'react';
import {
  ANNOTATION_LIMITS,
  clipText,
  newAnnotationId,
  type AnnotationColor,
  type ReaderAnnotation,
} from '../../../api/annotations';
import { errorMessage } from '../../../api/errors';
import { t } from '../../../i18n/t';
import { IconButton } from '../../ui/IconButton';
import { LoadError } from '../../ui/LoadError';
import { cx } from '../../ui/cx';
import { Spinner } from '../../ui/Spinner';
import { useNotify } from '../../ui/useNotify';
import { AnnotationPopover, type PopoverRect } from './AnnotationPopover';
import { ClearAllButton } from './ClearAllButton';
import { ColorSwatches } from './ColorSwatches';
import { selectionRects } from './geometry';
import {
  GuestMoveBanner,
  guestPendingIcon,
  guestPendingLabel,
  useGuestMove,
} from './GuestMoveBanner';
import { NoteListItem } from './NoteListItem';
import { NotesSheet } from './NotesSheet';
import type { PdfAnnotations } from './usePdfAnnotations';
import { rangeRect, useTrackedRect } from './useTrackedRect';
import { clearTextSelection, useTextSelection } from './useTextSelection';

/** Nút bật / tắt thanh công cụ ghi chú trên thanh công cụ của trình xem. */
export function PdfAnnotationsToggle({ ctl, controls }: { ctl: PdfAnnotations; controls: string }) {
  const pending = useGuestMove(ctl.itemId, 'pdf', ctl.mode).count;
  return (
    <IconButton
      label={guestPendingLabel(t('annot.pdf.tools'), pending)}
      icon={guestPendingIcon(<Highlighter className="size-5" aria-hidden="true" />, pending)}
      aria-pressed={ctl.barOpen}
      aria-controls={ctl.barOpen ? controls : undefined}
      onClick={() => ctl.setBarOpen(!ctl.barOpen)}
      data-annot-tools=""
    />
  );
}

export interface PdfAnnotationsBarProps {
  ctl: PdfAnnotations;
  id: string;
}

/** Thanh công cụ ghi chú: bút, cục tẩy, màu bút, mở bảng Ghi chú. */
export function PdfAnnotationsBar({ ctl, id }: PdfAnnotationsBarProps) {
  const count = ctl.list.length;
  const drawing = ctl.tool !== 'select';
  const hint =
    ctl.tool === 'pen'
      ? t('annot.pdf.drawHint')
      : ctl.tool === 'eraser'
        ? t('annot.pdf.eraseHint')
        : t('annot.pdf.selectHint');
  return (
    <div
      id={id}
      role="toolbar"
      aria-label={t('annot.pdf.toolsBar')}
      data-annot-bar=""
      data-toast-avoid=""
      className="flex flex-wrap items-center gap-1 border-b border-border bg-surface px-1 py-1 sm:px-2"
    >
      <IconButton
        label={t('annot.pdf.pen')}
        icon={<PenLine className="size-5" aria-hidden="true" />}
        aria-pressed={ctl.tool === 'pen'}
        onClick={() => ctl.setTool(ctl.tool === 'pen' ? 'select' : 'pen')}
        data-annot-pen=""
      />
      <IconButton
        label={t('annot.pdf.eraser')}
        icon={<Eraser className="size-5" aria-hidden="true" />}
        aria-pressed={ctl.tool === 'eraser'}
        onClick={() => ctl.setTool(ctl.tool === 'eraser' ? 'select' : 'eraser')}
        data-annot-eraser=""
      />
      <ColorSwatches value={ctl.penColor} verb="pen" onPick={ctl.setPenColor} />
      <IconButton
        label={t('annot.panel.open', { n: count })}
        icon={<ListTodo className="size-5" aria-hidden="true" />}
        aria-haspopup="dialog"
        onClick={() => ctl.setPanelOpen(true)}
        data-annot-panel-open=""
      />
      {/*
        Dưới 640px: gợi ý chỉ hiện khi đang bút / tẩy (lúc đó ngón tay không cuộn được trang), một
        dòng riêng dưới các nút.
      */}
      <p
        className={cx(
          'min-w-0 px-1 text-xs text-muted max-sm:order-last max-sm:basis-full max-sm:pb-1 sm:block sm:flex-1 sm:truncate',
          drawing ? 'block' : 'hidden',
        )}
        role="status"
        data-annot-hint=""
      >
        {hint}
      </p>
      <IconButton
        label={t('annot.pdf.close')}
        icon={<X className="size-5" aria-hidden="true" />}
        onClick={() => ctl.setBarOpen(false)}
        className="ms-auto sm:ms-0"
      />
    </div>
  );
}

function pageBox(page: number, root: HTMLElement | null): DOMRect | null {
  return (
    root?.querySelector<HTMLElement>(`[data-annot-page="${page}"]`)?.getBoundingClientRect() ?? null
  );
}

/** Khung bao (toạ độ khung nhìn) của một đoạn tô trên trang đang hiển thị. */
function highlightRect(a: ReaderAnnotation<'pdf'>, root: HTMLElement | null): PopoverRect | null {
  const box = pageBox(a.anchor.page, root);
  const rects = a.anchor.rects ?? [];
  if (!box || rects.length === 0) return null;
  let l = 1;
  let tp = 1;
  let r = 0;
  let b = 0;
  for (const [x, y, w, h] of rects) {
    l = Math.min(l, x);
    tp = Math.min(tp, y);
    r = Math.max(r, x + w);
    b = Math.max(b, y + h);
  }
  return {
    left: box.left + l * box.width,
    top: box.top + tp * box.height,
    width: (r - l) * box.width,
    height: (b - tp) * box.height,
  };
}

export interface PdfAnnotationsLayerProps {
  ctl: PdfAnnotations;
  /** Khung cuộn các trang (vùng chọn chữ phải nằm trong đó). */
  scrollerRef: RefObject<HTMLElement | null>;
}

/** Ô nổi (chọn chữ / bấm đoạn đã tô) và bảng Ghi chú của trình xem PDF. */
export function PdfAnnotationsLayer({ ctl, scrollerRef }: PdfAnnotationsLayerProps) {
  const notify = useNotify();
  const acceptRange = useCallback((range: Range) => {
    const start =
      range.startContainer.nodeType === Node.ELEMENT_NODE
        ? (range.startContainer as Element)
        : range.startContainer.parentElement;
    return !!start?.closest('[data-annot-text-layer]');
  }, []);
  const [newRange, setNewRange] = useState<Range | null>(null);

  const { setPop } = ctl;
  useTextSelection(
    scrollerRef,
    ctl.tool === 'select' && ctl.mode !== 'off',
    (selection) => {
      if (selection) {
        const pageEl = selection.startElement?.closest<HTMLElement>('[data-annot-page]');
        const page = Number(pageEl?.dataset.annotPage);
        if (!pageEl || !Number.isInteger(page) || page < 1) return;
        const box = pageEl.getBoundingClientRect();
        const client =
          typeof selection.range.getClientRects === 'function'
            ? Array.from(selection.range.getClientRects())
            : [];
        const rects = selectionRects(client, box);
        if (rects.length === 0) return;
        // Cắt không tách đôi cặp surrogate; cỡ byte của cả anchor do fitAnchor (api) lo.
        const quote = clipText(
          selection.range.toString().replace(/\s+/g, ' ').trim(),
          ANNOTATION_LIMITS.quote,
        ).trim();
        setNewRange(selection.range);
        setPop({
          kind: 'new',
          anchor: quote ? { page, rects, quote } : { page, rects },
          keyboard: selection.viaKeyboard,
        });
        return;
      }
      if (document.activeElement?.closest('[data-annot-popover]')) return;
      setNewRange(null);
      setPop((p) => (p?.kind === 'new' ? null : p));
    },
    acceptRange,
  );

  // Đoạn đang sửa đã bị xoá (bảng Ghi chú, xoá hết, tải lại mất dòng): không vẽ ô nổi nữa và
  // dọn trạng thái sau khi commit. setPop là state của component cha (usePdfAnnotationState):
  // gọi ngay trong lúc render sẽ bị React cảnh báo "Cannot update a component while rendering".
  const current = ctl.pop;
  const editing =
    current?.kind === 'edit' ? (ctl.list.find((a) => a.id === current.id) ?? null) : null;
  const staleId = current?.kind === 'edit' && !editing ? current.id : null;
  const pop = staleId ? null : ctl.pop;
  useEffect(() => {
    if (staleId) setPop((p) => (p?.kind === 'edit' && p.id === staleId ? null : p));
  }, [staleId, setPop]);

  const measure = useMemo(() => {
    if (pop?.kind === 'new' && newRange) return () => rangeRect(newRange);
    if (pop?.kind === 'edit' && editing) return () => highlightRect(editing, scrollerRef.current);
    return null;
  }, [pop, newRange, editing, scrollerRef]);
  const rect = useTrackedRect(measure);

  const fail = (e: unknown) => notify.error(errorMessage(e));
  const [lastColor, setLastColor] = useState<AnnotationColor>('yellow');

  const create = (color: AnnotationColor, noteMd: string | null) => {
    if (pop?.kind !== 'new') return;
    ctl.add.mutate(
      { id: newAnnotationId(), kind: 'highlight', anchor: pop.anchor, color, noteMd },
      {
        onSuccess: () => notify.success(t(noteMd ? 'annot.noteSaved' : 'annot.added')),
        onError: fail,
      },
    );
    clearTextSelection();
    setNewRange(null);
    setPop(null);
  };

  // ---- Bảng Ghi chú ----------------------------------------------------------------------------
  const marks = ctl.list
    .filter((a) => a.kind !== 'ink')
    .sort(
      (a, b) =>
        a.anchor.page - b.anchor.page ||
        (a.anchor.rects?.[0]?.[1] ?? 0) - (b.anchor.rects?.[0]?.[1] ?? 0),
    );
  const inkPages = new Map<number, number>();
  for (const a of ctl.list) {
    if (a.kind === 'ink') inkPages.set(a.anchor.page, (inkPages.get(a.anchor.page) ?? 0) + 1);
  }
  const count = ctl.list.length;
  const loading = ctl.mode !== 'off' && ctl.query.isPending;
  const where = (page: number) =>
    page > ctl.numPages ? t('annot.panel.pageMissing', { page }) : t('annot.panel.page', { page });
  const jump = (page: number, frac: number) => {
    ctl.setPanelOpen(false);
    ctl.goTo(Math.min(page, ctl.numPages), frac);
  };

  return (
    <>
      {pop && rect && (
        <AnnotationPopover
          key={pop.kind === 'edit' ? pop.id : 'new'}
          rect={rect}
          focusOnOpen={pop.kind === 'new' && pop.keyboard === true}
          target={
            pop.kind === 'edit' && editing
              ? { kind: 'edit', color: editing.color, noteMd: editing.noteMd }
              : { kind: 'new' }
          }
          busy={ctl.add.isPending || ctl.update.isPending}
          onPickColor={(color) => {
            setLastColor(color);
            if (pop.kind === 'new') create(color, null);
            else ctl.update.mutate({ id: pop.id, color }, { onError: fail });
          }}
          onSaveNote={(note) => {
            if (pop.kind === 'new') {
              create(lastColor, note || null);
              return;
            }
            ctl.update.mutate(
              { id: pop.id, noteMd: note },
              { onSuccess: () => notify.success(t('annot.noteSaved')), onError: fail },
            );
          }}
          onDelete={
            pop.kind === 'edit'
              ? () => {
                  ctl.remove.mutate(pop.id, {
                    onSuccess: () => notify.info(t('annot.deleted')),
                    onError: fail,
                  });
                  setPop(null);
                }
              : undefined
          }
          onClose={() => {
            if (pop.kind === 'new') clearTextSelection();
            setNewRange(null);
            setPop(null);
          }}
        />
      )}

      <NotesSheet
        open={ctl.panelOpen}
        onClose={() => ctl.setPanelOpen(false)}
        title={`${t('annot.panel.title')} (${count})`}
        footer={
          <div className="flex flex-col gap-2">
            {ctl.mode !== 'off' && (
              <p className="text-xs text-muted">
                {t(ctl.mode === 'guest' ? 'annot.panel.guestNote' : 'annot.panel.privateNote')}
              </p>
            )}
            <ClearAllButton
              count={count}
              pending={ctl.clear.isPending}
              onConfirm={() =>
                ctl.clear.mutate(undefined, {
                  onSuccess: () => notify.info(t('annot.panel.deletedAll')),
                  onError: fail,
                })
              }
            />
          </div>
        }
      >
        <GuestMoveBanner itemId={ctl.itemId} target="pdf" mode={ctl.mode} />
        {loading ? (
          <div className="flex justify-center py-6">
            <Spinner label={t('annot.panel.loading')} />
          </div>
        ) : ctl.query.isError ? (
          <LoadError
            message={errorMessage(ctl.query.error)}
            onRetry={() => void ctl.query.refetch()}
            retrying={ctl.query.isFetching}
          />
        ) : count === 0 ? (
          <p className="text-sm text-muted">{t('annot.panel.emptyPdf')}</p>
        ) : (
          <div className="flex flex-col gap-3">
            {marks.length > 0 && (
              <ul className="flex flex-col gap-2" data-annot-list="">
                {marks.map((a) => (
                  <NoteListItem
                    key={a.id}
                    id={a.id}
                    color={a.color}
                    quote={a.anchor.quote ?? null}
                    noteMd={a.noteMd}
                    where={where(a.anchor.page)}
                    onJump={() => jump(a.anchor.page, a.anchor.rects?.[0]?.[1] ?? 0)}
                    jumpLabel={t('annot.panel.jumpPage', {
                      page: Math.min(a.anchor.page, ctl.numPages),
                    })}
                    onColor={(color) => ctl.update.mutate({ id: a.id, color }, { onError: fail })}
                    onSaveNote={(noteMd) =>
                      ctl.update.mutate(
                        { id: a.id, noteMd },
                        { onSuccess: () => notify.success(t('annot.noteSaved')), onError: fail },
                      )
                    }
                    onDelete={() =>
                      ctl.remove.mutate(a.id, {
                        onSuccess: () => notify.info(t('annot.deleted')),
                        onError: fail,
                      })
                    }
                    deleting={ctl.remove.isPending && ctl.remove.variables === a.id}
                  />
                ))}
              </ul>
            )}
            {inkPages.size > 0 && (
              <ul className="flex flex-col gap-1 text-sm" data-annot-ink-pages="">
                {[...inkPages.entries()]
                  .sort((a, b) => a[0] - b[0])
                  .map(([page, n]) => (
                    <li key={page}>
                      <button
                        type="button"
                        onClick={() => jump(page, 0)}
                        className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left text-text hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-9"
                      >
                        <PenLine className="size-4 text-muted" aria-hidden="true" />
                        <span className="min-w-0 flex-1 truncate">
                          {where(page)} · {t('annot.panel.ink', { n })}
                        </span>
                      </button>
                    </li>
                  ))}
              </ul>
            )}
          </div>
        )}
      </NotesSheet>
    </>
  );
}
