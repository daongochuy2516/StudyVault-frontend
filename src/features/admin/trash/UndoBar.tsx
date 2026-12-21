import { RotateCcw, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button, IconButton } from '../../../components/ui';
import { t } from '../../../i18n/t';

/** Thời gian thanh hoàn tác tự ẩn (tạm dừng khi rê chuột / focus vào). */
export const UNDO_MS = 10_000;

/** Lần hoàn tác mới: nơi gọi đổi `key` để hẹn giờ chạy lại từ đầu. */
export interface UndoBarProps {
  message: string;
  onUndo: () => void;
  onDismiss: () => void;
  undoing?: boolean;
}

/**
 * Thanh "Đã chuyển vào thùng rác · Hoàn tác". Toast chung không có nút hành động nên thanh này
 * nằm riêng: giữa cạnh dưới trên desktop (toast ở góc phải, lời mời cập nhật PWA ở góc trái, nên
 * không chồng lên nhau), trên thanh điều hướng dưới ở điện thoại.
 */
export function UndoBar({ message, onUndo, onDismiss, undoing = false }: UndoBarProps) {
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || undoing) return;
    const timer = window.setTimeout(onDismiss, UNDO_MS);
    return () => window.clearTimeout(timer);
  }, [paused, undoing, onDismiss]);

  return (
    <section
      aria-label={t('trash.undo.region')}
      className="pointer-events-none fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-[65] p-4 sm:inset-x-auto sm:bottom-0 sm:left-1/2 sm:w-96 sm:-translate-x-1/2 sm:pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      {/* Rê chuột / focus chỉ để tạm dừng hẹn giờ, không phải một tương tác cần vai trò riêng. */}
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions */}
      <div
        role="status"
        onPointerEnter={() => setPaused(true)}
        onPointerLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
        className="pointer-events-auto flex items-center gap-2 rounded-xl border border-border bg-surface py-2 pl-4 pr-2 text-text shadow-lg"
      >
        <p className="min-w-0 flex-1 py-1.5 text-sm">{message}</p>
        <Button
          size="sm"
          variant="secondary"
          loading={undoing}
          onClick={onUndo}
          icon={<RotateCcw className="size-4" aria-hidden="true" />}
        >
          {t('trash.undo.action')}
        </Button>
        <IconButton
          size="sm"
          label={t('trash.undo.dismiss')}
          noTooltip
          onClick={onDismiss}
          icon={<X className="size-4" aria-hidden="true" />}
        />
      </div>
    </section>
  );
}
