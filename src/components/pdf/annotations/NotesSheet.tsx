import { X } from 'lucide-react';
import { useEffect, useId, useRef, type ReactNode } from 'react';
import { t } from '../../../i18n/t';
import { useExitAnimation } from '../../useExitAnimation';
import { IconButton } from '../../ui/IconButton';
import { ScrollArea } from '../../ui';

export interface NotesSheetProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Bảng "Ghi chú": bottom sheet dưới 640px, ngăn kéo bên phải từ 640px. Không portal ra <body>
 * (như TocSheet): khi trình đọc toàn màn hình thật chỉ con của phần tử toàn màn hình được vẽ.
 * Bẫy focus, Esc đóng (capture: chạy trước Esc thoát toàn màn hình), trả focus khi đóng.
 */
export function NotesSheet({ open, onClose, title, children, footer }: NotesSheetProps) {
  const { mounted, state } = useExitAnimation(open, 200);
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    panel?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing) {
        // Esc trong ô soạn ghi chú: NoteForm tự huỷ soạn, không đóng cả bảng.
        if ((e.target as HTMLElement | null)?.tagName === 'TEXTAREA') return;
        e.preventDefault();
        e.stopPropagation();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const items = [...panel.querySelectorAll<HTMLElement>(FOCUSABLE)];
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) {
        e.preventDefault();
        return;
      }
      if (
        e.shiftKey &&
        (document.activeElement === first || !panel.contains(document.activeElement))
      ) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open]);

  if (!mounted) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-stretch sm:justify-end print:hidden">
      <div
        aria-hidden="true"
        data-state={state}
        className="sv-overlay absolute inset-0 bg-bg/75 backdrop-blur-sm"
        onClick={() => open && onClose()}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        tabIndex={-1}
        data-state={state}
        data-annot-panel=""
        className="sv-modal relative flex max-h-[85dvh] w-full flex-col rounded-t-2xl border border-border bg-surface pb-[env(safe-area-inset-bottom)] shadow-xl outline-none sm:max-h-none sm:w-96 sm:rounded-none sm:rounded-l-2xl sm:pb-0"
      >
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2">
          <h2 id={titleId} className="font-semibold text-text">
            {title}
          </h2>
          <IconButton
            label={t('ui.close')}
            icon={<X className="size-5" aria-hidden="true" />}
            onClick={onClose}
          />
        </div>
        <ScrollArea
          rootClassName="flex min-h-0 flex-1 flex-col"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3"
        >
          {children}
        </ScrollArea>
        {footer && <div className="border-t border-border p-3">{footer}</div>}
      </div>
    </div>
  );
}
