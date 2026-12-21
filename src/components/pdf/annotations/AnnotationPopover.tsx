import { StickyNote, Trash2, X } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { AnnotationColor } from '../../../api/annotations';
import { t } from '../../../i18n/t';
import { cx } from '../../ui/cx';
import { IconButton } from '../../ui/IconButton';
import { ColorSwatches } from './ColorSwatches';
import { NoteForm } from './NoteForm';

/** Khung (toạ độ khung nhìn) mà ô nổi bám theo: vùng chọn hoặc đoạn đã tô. */
export interface PopoverRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export type PopoverTarget =
  { kind: 'new' } | { kind: 'edit'; color: AnnotationColor; noteMd: string | null };

export interface AnnotationPopoverProps {
  rect: PopoverRect;
  target: PopoverTarget;
  busy?: boolean;
  /** Mở sẵn ô ghi chú (bấm "Sửa ghi chú" trong bảng Ghi chú). */
  startWithNote?: boolean;
  /**
   * Đưa focus vào ô nổi khi mở (vùng chọn làm bằng bàn phím): ô nổi nằm cuối DOM của trình đọc,
   * không thì phải Tab qua cả bài mới tới.
   */
  focusOnOpen?: boolean;
  onPickColor: (color: AnnotationColor) => void;
  /** Lưu ghi chú; '' = bỏ ghi chú. Đoạn mới: tô màu đang chọn (mặc định vàng) kèm ghi chú. */
  onSaveNote: (note: string) => void;
  onDelete?: () => void;
  onClose: () => void;
  className?: string;
}

const GAP = 8;
const MARGIN = 8;

/** Vị trí ô nổi: dưới khung nếu đủ chỗ (trên điện thoại menu chọn chữ của hệ thống nằm phía trên), không thì phía trên; luôn trong khung nhìn. */
export function placePopover(
  rect: PopoverRect,
  size: { width: number; height: number },
  viewport: { width: number; height: number },
): { left: number; top: number } {
  const below = rect.top + rect.height + GAP;
  const above = rect.top - GAP - size.height;
  let top = below;
  if (below + size.height > viewport.height - MARGIN && above >= MARGIN) top = above;
  top = Math.max(MARGIN, Math.min(top, viewport.height - size.height - MARGIN));
  const center = rect.left + rect.width / 2 - size.width / 2;
  const left = Math.max(MARGIN, Math.min(center, viewport.width - size.width - MARGIN));
  return { left, top };
}

/**
 * Ô nổi cạnh đoạn chữ vừa chọn (5 màu + "Thêm ghi chú") hoặc đoạn đã tô (đổi màu, sửa ghi chú,
 * xoá). Không portal (trình đọc toàn màn hình thật chỉ vẽ con của phần tử toàn màn hình). Nút giữ
 * vùng chọn (chặn pointerdown); Esc đóng; với bàn phím, Tab tới được như mọi nút.
 */
export function AnnotationPopover({
  rect,
  target,
  busy,
  startWithNote = false,
  focusOnOpen = false,
  onPickColor,
  onSaveNote,
  onDelete,
  onClose,
  className,
}: AnnotationPopoverProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [editing, setEditing] = useState(startWithNote);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);

  // Đặt lại khi khung đổi (cuộn) hoặc chính ô nổi đổi cỡ (mở / đóng ô soạn ghi chú).
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const place = () =>
      setPos(
        placePopover(
          rect,
          { width: el.offsetWidth, height: el.offsetHeight },
          { width: window.innerWidth, height: window.innerHeight },
        ),
      );
    place();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(place);
    ro.observe(el);
    return () => ro.disconnect();
  }, [rect]);

  // Esc: listener gốc trên chính ô nổi chạy trước listener phím của trình xem PDF (gắn trên
  // khung trình xem), nên Esc chỉ đóng ô nổi, không thoát toàn màn hình. Esc trong ô soạn ghi chú
  // chỉ đóng ô soạn (như nút Huỷ), giữ ô nổi; chặn tại đây nên handler React của NoteForm không
  // nhận phím này (React nghe ở gốc, sau listener này).
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.isComposing) return;
      e.stopPropagation();
      e.preventDefault();
      if ((e.target as HTMLElement | null)?.tagName === 'TEXTAREA') {
        el.querySelector<HTMLElement>('[data-annot-note-toggle]')?.focus();
        setEditing(false);
        return;
      }
      onCloseRef.current();
    };
    el.addEventListener('keydown', onKey);
    return () => el.removeEventListener('keydown', onKey);
  }, []);

  // Chỉ lúc mở (key đổi theo đoạn nên mỗi đoạn một lần).
  const focusOnOpenRef = useRef(focusOnOpen);
  useEffect(() => {
    if (!focusOnOpenRef.current) return;
    ref.current
      ?.querySelector<HTMLElement>('button:not(:disabled)')
      ?.focus({ preventScroll: true });
  }, []);

  const edit = target.kind === 'edit';
  return (
    <div
      ref={ref}
      role="dialog"
      aria-label={t(edit ? 'annot.popover.edit' : 'annot.popover.new')}
      data-annot-popover=""
      className={cx(
        'fixed z-50 flex w-max max-w-[calc(100vw-1rem)] flex-col gap-2 rounded-xl border border-border bg-surface p-1 shadow-xl print:hidden',
        editing && 'w-[min(24rem,calc(100vw-1rem))] p-3',
        className,
      )}
      style={{
        left: pos?.left ?? rect.left,
        top: pos?.top ?? rect.top + rect.height + GAP,
        visibility: pos ? 'visible' : 'hidden',
      }}
    >
      <div
        role="toolbar"
        aria-label={t(edit ? 'annot.popover.edit' : 'annot.popover.new')}
        className="flex flex-wrap items-center gap-0.5"
      >
        <ColorSwatches
          value={edit ? target.color : undefined}
          verb={edit ? 'change' : 'pick'}
          disabled={busy}
          onPick={onPickColor}
        />
        <span aria-hidden="true" className="mx-0.5 h-6 w-px bg-border" />
        <IconButton
          label={t(edit && target.noteMd ? 'annot.note.edit' : 'annot.note.add')}
          icon={<StickyNote className="size-5" aria-hidden="true" />}
          aria-pressed={editing}
          aria-expanded={editing}
          disabled={busy}
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => setEditing((v) => !v)}
          data-annot-note-toggle=""
        />
        {edit && onDelete && (
          <IconButton
            label={t('annot.delete')}
            variant="danger"
            icon={<Trash2 className="size-5" aria-hidden="true" />}
            disabled={busy}
            onClick={onDelete}
            data-annot-delete=""
          />
        )}
        <IconButton
          label={t('annot.close')}
          icon={<X className="size-5" aria-hidden="true" />}
          onPointerDown={(e) => e.preventDefault()}
          onMouseDown={(e) => e.preventDefault()}
          onClick={onClose}
        />
      </div>
      {editing && (
        <NoteForm
          initial={edit ? target.noteMd : ''}
          busy={busy}
          onSave={(note) => {
            onSaveNote(note);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
          onRemove={edit && target.noteMd ? () => onSaveNote('') : undefined}
        />
      )}
    </div>
  );
}
