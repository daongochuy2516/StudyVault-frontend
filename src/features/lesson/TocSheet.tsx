import { X } from 'lucide-react';
import { useEffect, useId, useRef } from 'react';
import { IconButton, ScrollArea, useExitAnimation } from '../../components/ui';
import { t } from '../../i18n/t';
import { LessonToc, type TocEntryLike } from './LessonToc';

export interface TocSheetProps {
  open: boolean;
  onClose: () => void;
  toc: readonly TocEntryLike[];
  active: string | null;
  onNavigate: (slug: string) => void;
}

/**
 * Mục lục dạng bottom sheet (dưới 1024px). Không portal ra <body> như Modal: khi trình đọc đang
 * toàn màn hình thật (Fullscreen API) chỉ phần tử toàn màn hình và con của nó được vẽ.
 */
export function TocSheet({ open, onClose, toc, active, onNavigate }: TocSheetProps) {
  const { mounted, state } = useExitAnimation(open, 200);
  const titleId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const onCloseRef = useRef(onClose);
  // Đóng vì chọn một mục: trình đọc tự đưa focus tới heading, không trả về nút mở.
  const navigated = useRef(false);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  useEffect(() => {
    if (!open) return;
    navigated.current = false;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const panel = panelRef.current;
    const current = panel?.querySelector<HTMLElement>('[aria-current="location"]');
    (current ?? panel?.querySelector<HTMLElement>('a[href]') ?? panel)?.focus({
      preventScroll: false,
    });
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.isComposing) {
        e.preventDefault();
        onCloseRef.current();
        return;
      }
      if (e.key !== 'Tab' || !panel) return;
      const items = [...panel.querySelectorAll<HTMLElement>('a[href], button:not([disabled])')];
      const first = items[0];
      const last = items[items.length - 1];
      if (!first || !last) return;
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
    // Capture: chạy trước listener Esc của lớp phủ toàn màn hình (useFullscreen), để Esc chỉ đóng sheet.
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('keydown', onKey, true);
      if (!navigated.current && previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open]);

  if (!mounted) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center print:hidden">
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
        className="sv-modal relative flex max-h-[80dvh] w-full flex-col rounded-t-2xl border border-border bg-surface pb-[env(safe-area-inset-bottom)] shadow-xl outline-none sm:max-w-lg"
      >
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-2">
          <h2 id={titleId} className="font-semibold">
            {t('lessonReader.toc.title')}
          </h2>
          <IconButton
            label={t('ui.close')}
            icon={<X className="size-5" aria-hidden="true" />}
            onClick={onClose}
          />
        </div>
        <ScrollArea
          rootClassName="flex min-h-0 flex-col"
          className="min-h-0 flex-1 overflow-y-auto p-2"
        >
          <LessonToc
            toc={toc}
            active={active}
            onNavigate={(slug) => {
              navigated.current = true;
              onNavigate(slug);
            }}
          />
        </ScrollArea>
      </div>
    </div>
  );
}
