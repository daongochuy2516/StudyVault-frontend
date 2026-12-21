import { useState, useSyncExternalStore, type ReactNode } from 'react';
import {
  dismissGuestMove,
  guestAnnotationCount,
  isGuestMoveDismissed,
  useMoveGuestAnnotations,
  type AnnotationTarget,
  type BookmarkMode,
} from '../../../api/annotations';
import { errorMessage } from '../../../api/errors';
import { t } from '../../../i18n/t';
import { Button } from '../../ui/Button';
import { useNotify } from '../../ui/useNotify';

// Mọi nơi dùng useGuestMove (lời mời trong bảng, nút nổi, nút trên thanh công cụ) đọc lại cùng
// lúc sau khi chuyển / "Để sau": một bộ đếm phiên bản dùng chung thay vì mỗi nơi một bản sao.
const listeners = new Set<() => void>();
let version = 0;
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
const getVersion = () => version;
function bumpGuestMove() {
  version++;
  for (const listener of listeners) listener();
}

/**
 * Ghi chú khách để lại trên máy cho mục này mà người dùng nay đã đăng nhập: số dòng cần mời
 * chuyển lên tài khoản (0 = không mời: không phải tài khoản, không có gì, hoặc đã "Để sau").
 */
export function useGuestMove(itemId: string, target: AnnotationTarget, mode: BookmarkMode) {
  const move = useMoveGuestAnnotations(itemId, target);
  const v = useSyncExternalStore(subscribe, getVersion, getVersion);
  const compute = () =>
    mode !== 'account' || isGuestMoveDismissed(itemId) ? 0 : guestAnnotationCount(itemId, target);
  // Đọc lại khi đổi mục / danh tính (vd. phiên đăng nhập đọc xong: 'off' → 'account') hoặc khi
  // một nơi khác vừa chuyển / "Để sau".
  const key = `${itemId}|${target}|${mode}|${v}`;
  const [state, setState] = useState({ key: '', count: 0 });
  let count = state.count;
  if (state.key !== key) {
    count = compute();
    setState({ key, count });
  }
  return {
    count,
    move,
    /** Đọc lại (ở mọi nơi đang dùng) sau khi chuyển / "Để sau". */
    refresh: bumpGuestMove,
  };
}

/**
 * Icon nút mở Ghi chú kèm chấm báo khi có ghi chú khách chờ chuyển (vừa đăng nhập: tô sáng cũ
 * không còn hiện trên trang, chấm này cho biết chúng vẫn còn, ở trong bảng Ghi chú).
 */
export function guestPendingIcon(icon: ReactNode, pending: number): ReactNode {
  if (pending === 0) return icon;
  return (
    <span className="relative inline-flex" data-annot-pending="">
      {icon}
      <span
        aria-hidden="true"
        className="absolute -top-0.5 -right-0.5 size-2 rounded-full bg-accent ring-2 ring-surface"
      />
    </span>
  );
}

/** Nhãn nút mở Ghi chú, thêm "có n ghi chú trên máy chờ chuyển" khi có. */
export function guestPendingLabel(label: string, pending: number): string {
  return pending === 0 ? label : t('annot.move.pendingLabel', { label, n: pending });
}

export interface GuestMoveBannerProps {
  itemId: string;
  target: AnnotationTarget;
  mode: BookmarkMode;
}

/** Lời mời "Chuyển vào tài khoản" ở đầu bảng Ghi chú (mẫu GuestMergePrompt của tiến độ quiz). */
export function GuestMoveBanner({ itemId, target, mode }: GuestMoveBannerProps) {
  const { count, move, refresh } = useGuestMove(itemId, target, mode);
  const notify = useNotify();
  if (count === 0) return null;
  return (
    <div
      role="status"
      data-annot-move=""
      className="mb-3 flex flex-col gap-2 rounded-xl border border-accent/40 bg-accent-soft p-3 text-sm"
    >
      <p className="text-text">{t('annot.move.body', { n: count })}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          size="sm"
          loading={move.isPending}
          onClick={() =>
            move.mutate(undefined, {
              onSuccess: (n) => {
                notify.success(t('annot.move.done', { n }));
                refresh();
              },
              onError: (e) => notify.error(errorMessage(e)),
            })
          }
        >
          {t('annot.move.go')}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          disabled={move.isPending}
          onClick={() => {
            dismissGuestMove(itemId);
            refresh();
          }}
        >
          {t('annot.move.later')}
        </Button>
      </div>
    </div>
  );
}
