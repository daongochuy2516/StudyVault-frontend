import { useEffect, useState } from 'react';
import { ScrollbarTrack } from './ScrollArea';
import { pageSource } from './scrollbar';
import { useMediaQuery } from './useMediaQuery';

/** Phần tử cố định mà thanh cuộn trang phải né: `data-scrollbar-avoid="top"` hoặc `"bottom"`. */
const AVOID_SELECTOR = '[data-scrollbar-avoid]';

interface Insets {
  top: number;
  bottom: number;
}

/** Khoảng trên / dưới bị các phần tử cố định (header, BottomNav) chiếm ở mép phải màn hình. */
function measureInsets(): Insets {
  let top = 0;
  let bottom = 0;
  const height = window.innerHeight;
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(AVOID_SELECTOR))) {
    const rect = el.getBoundingClientRect();
    if (rect.height === 0) continue; // đang ẩn (BottomNav từ 640px)
    if (el.dataset.scrollbarAvoid === 'bottom') bottom = Math.max(bottom, height - rect.top);
    else top = Math.max(top, rect.bottom);
  }
  return { top: Math.max(0, Math.round(top)), bottom: Math.max(0, Math.round(bottom)) };
}

/**
 * Thanh cuộn của cả trang, tự vẽ (D-61): nằm dưới header và trên BottomNav thay vì chạy suốt mép
 * phải như thanh gốc. Chỉ dùng với chuột / bút (`pointer: fine`); màn hình cảm ứng giữ thanh gốc
 * dạng phủ, vốn chỉ hiện thoáng qua khi vuốt.
 */
export function PageScrollbar() {
  const finePointer = useMediaQuery('(pointer: fine)', false);
  const [insets, setInsets] = useState<Insets>({ top: 0, bottom: 0 });

  useEffect(() => {
    if (!finePointer) return;
    const root = document.documentElement;
    root.classList.add('sb-page-custom');

    let frame = 0;
    const update = () => {
      frame = 0;
      const next = measureInsets();
      setInsets((prev) => (prev.top === next.top && prev.bottom === next.bottom ? prev : next));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
    for (const el of Array.from(document.querySelectorAll(AVOID_SELECTOR))) observer?.observe(el);
    window.addEventListener('resize', schedule);
    return () => {
      root.classList.remove('sb-page-custom');
      observer?.disconnect();
      window.removeEventListener('resize', schedule);
      cancelAnimationFrame(frame);
    };
  }, [finePointer]);

  if (!finePointer) return null;
  return (
    <ScrollbarTrack
      axis="y"
      source={pageSource}
      mode="always"
      className="sb-page"
      style={{ top: insets.top, bottom: insets.bottom }}
    />
  );
}
