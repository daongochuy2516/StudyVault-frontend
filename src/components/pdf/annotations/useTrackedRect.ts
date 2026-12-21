import { useEffect, useState } from 'react';
import type { PopoverRect } from './AnnotationPopover';

function sameRect(a: PopoverRect | null, b: PopoverRect | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    Math.abs(a.left - b.left) < 0.5 &&
    Math.abs(a.top - b.top) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5
  );
}

/**
 * Khung (toạ độ khung nhìn) của thứ ô nổi bám theo, đo lại khi cuộn (mọi khung cuộn: capture) hay
 * đổi cỡ cửa sổ. `measure` null = không bám gì. Khung ra hẳn ngoài khung nhìn → null (ẩn ô nổi).
 */
export function useTrackedRect(measure: (() => PopoverRect | null) | null): PopoverRect | null {
  const [rect, setRect] = useState<PopoverRect | null>(null);
  useEffect(() => {
    if (!measure) return;
    let frame = 0;
    const update = () => {
      frame = 0;
      const r = measure();
      const visible =
        r !== null &&
        r.top + r.height >= 0 &&
        r.top <= window.innerHeight &&
        r.left + r.width >= 0 &&
        r.left <= window.innerWidth;
      const next = visible ? r : null;
      setRect((prev) => (sameRect(prev, next) ? prev : next));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    update();
    document.addEventListener('scroll', schedule, { capture: true, passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      document.removeEventListener('scroll', schedule, { capture: true });
      window.removeEventListener('resize', schedule);
    };
  }, [measure]);
  return measure ? rect : null;
}

/** Khung bao của một Range; jsdom / Range rỗng trả khung 0 nhưng vẫn là khung hợp lệ. */
export function rangeRect(range: Range): PopoverRect {
  // jsdom không có Range.getBoundingClientRect.
  if (typeof range.getBoundingClientRect !== 'function')
    return { left: 0, top: 0, width: 0, height: 0 };
  const r = range.getBoundingClientRect();
  return { left: r.left, top: r.top, width: r.width, height: r.height };
}
