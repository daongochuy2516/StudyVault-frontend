import { CircleAlert, CircleCheck, Info, X } from 'lucide-react';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import { t } from '../../i18n/t';
import { useExitAnimation } from '../useExitAnimation';
import { IconButton } from './IconButton';
import { anyModalOpen, subscribeModals } from './modalStack';
import { NotifyContext, type Notify, type ToastKind } from './toastContext';
import { DESKTOP_QUERY, useMediaQuery } from './useMediaQuery';
import { useToastOffset } from './useToastOffset';

interface ToastData {
  id: number;
  kind: ToastKind;
  message: string;
}

// Lỗi để lâu hơn: người dùng cần đọc hết lý do trước khi sửa form.
const DURATION_MS: Record<ToastKind, number> = {
  success: 4000,
  info: 5000,
  error: 7000,
};
const EXIT_MS = 150;
const MAX_VISIBLE = 4;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastData[]>([]);
  const nextId = useRef(0);

  const push = useCallback((kind: ToastKind, message: string) => {
    nextId.current += 1;
    const toast = { id: nextId.current, kind, message };
    setToasts((list) => [...list, toast].slice(-MAX_VISIBLE));
  }, []);

  const remove = useCallback((id: number) => {
    setToasts((list) => list.filter((toast) => toast.id !== id));
  }, []);

  // Giữ cùng một object để component gọi useNotify() không render lại mỗi khi có toast mới.
  const notify = useMemo<Notify>(
    () => ({
      success: (message) => push('success', message),
      error: (message) => push('error', message),
      info: (message) => push('info', message),
    }),
    [push],
  );

  // Dưới 640px nút chính của trang nằm cuối trang hoặc ở thanh dính đáy, hộp thoại cũng là bottom
  // sheet: toast ở đáy che đúng nút bấm tiếp. Nên trên màn hẹp toast nằm dưới thanh trên và dưới cả
  // thanh dính của trang (data-toast-avoid); có hộp thoại (cao gần hết màn hình) thì lên sát mép
  // trên. Từ 640px: góc dưới phải.
  const modalOpen = useSyncExternalStore(subscribeModals, anyModalOpen, () => false);
  const narrow = !useMediaQuery(DESKTOP_QUERY, true);
  const regionRef = useRef<HTMLElement>(null);
  const offset = useToastOffset(regionRef, narrow && !modalOpen && toasts.length > 0);

  return (
    <NotifyContext value={notify}>
      {children}
      <section
        ref={regionRef}
        style={offset > 0 ? { marginTop: offset } : undefined}
        aria-label={t('ui.toast.region')}
        data-modal-open={modalOpen ? 'true' : undefined}
        className="pointer-events-none fixed inset-x-0 top-[calc(3.5rem+env(safe-area-inset-top))] z-[70] p-4 data-[modal-open=true]:max-sm:top-0 data-[modal-open=true]:max-sm:pt-[max(1rem,env(safe-area-inset-top))] sm:top-auto sm:bottom-0 sm:left-auto sm:w-96 sm:pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        {/* Vùng live luôn có sẵn trong DOM: trình đọc màn hình chỉ báo nội dung thêm vào vùng đã tồn tại. */}
        <ol aria-live="polite" aria-relevant="additions" className="flex flex-col gap-2">
          {toasts.map((toast) => (
            <ToastCard key={toast.id} toast={toast} onRemove={remove} />
          ))}
        </ol>
      </section>
    </NotifyContext>
  );
}

const icons: Record<ToastKind, ReactNode> = {
  success: <CircleCheck className="size-5 text-success" aria-hidden="true" />,
  error: <CircleAlert className="size-5 text-danger" aria-hidden="true" />,
  info: <Info className="size-5 text-accent" aria-hidden="true" />,
};

function ToastCard({ toast, onRemove }: { toast: ToastData; onRemove: (id: number) => void }) {
  const [open, setOpen] = useState(true);
  const [paused, setPaused] = useState(false);
  const { mounted, state } = useExitAnimation(open, EXIT_MS);

  useEffect(() => {
    if (!mounted) onRemove(toast.id);
  }, [mounted, onRemove, toast.id]);

  // Tạm dừng khi rê chuột / focus vào: đang đọc dở hoặc định bấm nút đóng thì không biến mất.
  useEffect(() => {
    if (!open || paused) return;
    const timer = window.setTimeout(() => setOpen(false), DURATION_MS[toast.kind]);
    return () => window.clearTimeout(timer);
  }, [open, paused, toast.kind]);

  return (
    // Rê chuột / focus chỉ để tạm dừng hẹn giờ, không phải một tương tác cần vai trò riêng.
    // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
    <li
      data-state={state}
      onPointerEnter={() => setPaused(true)}
      onPointerLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className="sv-toast pointer-events-auto flex items-start gap-3 rounded-xl border border-border bg-surface py-2 pl-4 pr-2 text-text shadow-lg"
    >
      <span className="mt-2.5 shrink-0 sm:mt-1.5">{icons[toast.kind]}</span>
      <p className="min-w-0 flex-1 py-2.5 text-sm sm:py-1.5">{toast.message}</p>
      <IconButton
        size="sm"
        label={t('ui.toast.dismiss')}
        noTooltip
        onClick={() => setOpen(false)}
        icon={<X className="size-4" aria-hidden="true" />}
      />
    </li>
  );
}
