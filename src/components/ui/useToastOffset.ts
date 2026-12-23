import { useEffect, useState, type RefObject } from 'react';

/** Thanh dính dưới header (thanh công cụ trình đọc, đếm giờ quiz…) mà toast phải nằm bên dưới. */
export const TOAST_AVOID_SELECTOR = '[data-toast-avoid]';

interface Band {
  top: number;
  bottom: number;
}

/**
 * Khoảng phải đẩy vùng toast (mép trên `top`, cao `height`) xuống để không đè lên thanh nào.
 * Xét từ trên xuống: né một thanh xong có thể chạm thanh kế tiếp.
 */
export function offsetBelowBars(top: number, height: number, bars: readonly Band[]): number {
  let y = top;
  for (const bar of [...bars].sort((a, b) => a.top - b.top)) {
    if (bar.bottom > bar.top && bar.top < y + height && bar.bottom > y) y = bar.bottom;
  }
  return Math.max(0, Math.round(y - top));
}

/**
 * Lề trên thêm cho vùng toast khi nó nằm dưới header (màn hẹp). Chỉ đo khi `active` (đang có toast),
 * đo lại khi cuộn vì thanh dính đổi chỗ.
 */
export function useToastOffset(ref: RefObject<HTMLElement | null>, active: boolean): number {
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    if (!active) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const region = ref.current;
      if (!region) return;
      const rect = region.getBoundingClientRect();
      // Vùng có lề trên bằng offset đang áp dụng: trừ ra để được vị trí gốc theo CSS.
      const base = rect.top - (parseFloat(getComputedStyle(region).marginTop) || 0);
      const bars = Array.from(document.querySelectorAll(TOAST_AVOID_SELECTOR), (el) =>
        el.getBoundingClientRect(),
      );
      setOffset(offsetBelowBars(base, rect.height, bars));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    // capture: trình đọc toàn màn hình cuộn trong khung riêng, sự kiện scroll không nổi bọt.
    window.addEventListener('scroll', schedule, { capture: true, passive: true });
    window.addEventListener('resize', schedule);
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
    observer?.observe(document.body);
    return () => {
      window.removeEventListener('scroll', schedule, { capture: true });
      window.removeEventListener('resize', schedule);
      observer?.disconnect();
      cancelAnimationFrame(frame);
    };
  }, [active, ref]);

  return active ? offset : 0;
}
