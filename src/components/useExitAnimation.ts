import { useEffect, useState } from 'react';

export type ExitAnimationState = 'open' | 'closed';

function prefersReducedMotion(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/**
 * Giữ node trong DOM thêm `durationMs` sau khi `open` thành false để CSS kịp chạy hiệu ứng ra
 * (đặt `data-state={state}` lên node, keyframe ra viết cho `[data-state='closed']`).
 * Người dùng tắt chuyển động thì gỡ ngay, không bắt chờ một hiệu ứng họ không thấy.
 */
export function useExitAnimation(
  open: boolean,
  durationMs: number,
): { mounted: boolean; state: ExitAnimationState } {
  const [mounted, setMounted] = useState(open);
  // Cập nhật ngay trong lúc render (mẫu "điều chỉnh state theo prop" của React) để lần mở đầu
  // tiên đã có node, không trễ một nhịp effect.
  if (open && !mounted) setMounted(true);

  useEffect(() => {
    if (open || !mounted) return;
    const timer = window.setTimeout(
      () => setMounted(false),
      prefersReducedMotion() ? 0 : durationMs,
    );
    return () => window.clearTimeout(timer);
  }, [open, mounted, durationMs]);

  return { mounted: open || mounted, state: open ? 'open' : 'closed' };
}
