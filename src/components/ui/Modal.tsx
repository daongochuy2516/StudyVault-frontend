import { X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { t } from '../../i18n/t';
import { useExitAnimation } from '../useExitAnimation';
import { cx } from './cx';
import { getFocusable } from './focus';
import { IconButton } from './IconButton';
import { isTopModal, lockBodyScroll, pushModal } from './modalStack';
import { ScrollArea } from './ScrollArea';

export type ModalSize = 'sm' | 'md' | 'lg';

/** Khớp với thời lượng keyframe ra dài nhất của .sv-modal / .sv-overlay trong index.css. */
const EXIT_MS = 200;

const sizes: Record<ModalSize, string> = {
  sm: 'sm:max-w-sm',
  md: 'sm:max-w-lg',
  lg: 'sm:max-w-2xl',
};

export interface ModalProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
  size?: ModalSize;
  /** false: Esc, bấm nền và nút X không đóng được (đang lưu dở, bắt buộc chọn…). */
  dismissible?: boolean;
  /** Ô nhận focus khi mở; mặc định là ô focus được đầu tiên trong phần nội dung. */
  initialFocusRef?: RefObject<HTMLElement | null>;
}

export function Modal(props: ModalProps) {
  const { mounted, state } = useExitAnimation(props.open, EXIT_MS);
  if (!mounted) return null;
  return createPortal(<ModalPanel {...props} state={state} />, document.body);
}

function ModalPanel({
  open,
  onClose,
  title,
  description,
  children,
  footer,
  size = 'md',
  dismissible = true,
  initialFocusRef,
  state,
}: ModalProps & { state: 'open' | 'closed' }) {
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const [stackId] = useState(() => Symbol('modal'));

  // Giữ bản mới nhất trong ref để listener trên document không phải gỡ / gắn lại mỗi lần render.
  const onCloseRef = useRef(onClose);
  const dismissibleRef = useRef(dismissible);
  useEffect(() => {
    onCloseRef.current = onClose;
    dismissibleRef.current = dismissible;
  });

  // Chỉ chạy khi đang mở: lúc hiệu ứng ra đang chạy, focus đã trả về chỗ cũ và trang phía sau
  // phải dùng được ngay, không bị bẫy focus / khoá cuộn thêm 200ms.
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const popStack = pushModal(stackId);
    const unlockScroll = lockBodyScroll();

    const panel = panelRef.current;
    const target =
      initialFocusRef?.current ??
      (bodyRef.current ? getFocusable(bodyRef.current)[0] : undefined) ??
      panel;
    target?.focus({ preventScroll: true });

    function onKeyDown(event: KeyboardEvent) {
      if (!isTopModal(stackId) || !panel) return;
      if (event.key === 'Escape' && !event.isComposing) {
        if (dismissibleRef.current) {
          event.preventDefault();
          onCloseRef.current();
        }
        return;
      }
      if (event.key !== 'Tab') return;
      const items = getFocusable(panel);
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (!first || !last) {
        event.preventDefault();
        panel.focus();
      } else if (
        event.shiftKey &&
        (active === first || active === panel || !panel.contains(active))
      ) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !panel.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    }
    document.addEventListener('keydown', onKeyDown);

    return () => {
      document.removeEventListener('keydown', onKeyDown);
      popStack();
      unlockScroll();
      // Nút mở có thể đã bị gỡ (vd. xoá dòng chứa nút) thì thôi, tránh focus vào node mồ côi.
      if (previous?.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open, stackId, initialFocusRef]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
      <div
        aria-hidden="true"
        data-state={state}
        className="sv-overlay absolute inset-0 bg-bg/75 backdrop-blur-sm"
        onClick={() => {
          if (dismissible && open) onClose();
        }}
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-describedby={description ? descriptionId : undefined}
        tabIndex={-1}
        data-state={state}
        className={cx(
          'sv-modal relative flex max-h-[90dvh] w-full flex-col rounded-t-2xl border border-border bg-surface text-text shadow-xl outline-none sm:max-h-[85dvh] sm:rounded-2xl',
          sizes[size],
        )}
      >
        <div
          className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-border sm:hidden"
          aria-hidden="true"
        />
        <div className="flex items-start gap-3 px-5 pb-2 pt-3 sm:pt-5">
          <div className="min-w-0 flex-1">
            <h2 id={titleId} className="text-lg font-semibold">
              {title}
            </h2>
            {description && (
              <p id={descriptionId} className="mt-1 text-sm text-muted">
                {description}
              </p>
            )}
          </div>
          {dismissible && (
            <IconButton
              label={t('ui.close')}
              size="sm"
              className="-mr-2 -mt-1"
              onClick={onClose}
              icon={<X className="size-5" aria-hidden="true" />}
            />
          )}
        </div>
        <ScrollArea
          viewportRef={bodyRef}
          rootClassName="flex min-h-0 flex-1 flex-col"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-3"
        >
          {children}
        </ScrollArea>
        {footer && (
          <div className="flex flex-col-reverse gap-2 border-t border-border px-5 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:flex-row sm:justify-end sm:pb-3">
            {footer}
          </div>
        )}
        {!footer && <div className="h-[max(0.5rem,env(safe-area-inset-bottom))] shrink-0" />}
      </div>
    </div>
  );
}
