import { useLayoutEffect, useMemo, useRef } from 'react';
import { itemPartRect, toViewportRect } from '../search';
import type { TextEntry } from '../textIndex';

export interface PdfTextLayerProps {
  entry: TextEntry;
  /** Ma trận viewport PDF → px CSS ở zoom hiện tại. */
  transform: readonly number[];
}

/**
 * Lớp chữ trong suốt đặt chồng lên canvas của trang (giống text layer của pdf.js, bản tối giản):
 * mỗi mục chữ một <span> đặt đúng chỗ, giãn ngang cho khớp bề rộng thật, để chọn chữ (tô sáng,
 * sao chép) và để trình đọc màn hình đọc được chữ của trang. Chữ xoay bị bỏ qua như ô tìm.
 */
export function PdfTextLayer({ entry, transform }: PdfTextLayerProps) {
  const ref = useRef<HTMLDivElement>(null);
  const spans = useMemo(() => {
    const out: {
      key: number;
      str: string;
      eol: boolean;
      left: number;
      top: number;
      width: number;
      height: number;
    }[] = [];
    entry.items.forEach((item, i) => {
      const str = typeof item.str === 'string' ? item.str : '';
      if (!str) return;
      const rect = itemPartRect(item, 0, str.length);
      if (!rect) return;
      const css = toViewportRect(transform, rect);
      if (css.width <= 0 || css.height <= 0) return;
      out.push({ key: i, str, eol: !!item.hasEOL, ...css });
    });
    return out;
  }, [entry, transform]);

  // Giãn ngang từng span cho bằng bề rộng chữ trên trang (font của trình duyệt khác font PDF).
  // offsetWidth không bị ảnh hưởng bởi transform (kể cả lúc đang chụm hai ngón phóng to).
  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const els = Array.from(root.querySelectorAll<HTMLElement>('span[data-w]'));
    if (els.length !== spans.length) return;
    for (const el of els) el.style.transform = '';
    const widths = els.map((el) => el.offsetWidth);
    els.forEach((el, i) => {
      const target = spans[i]?.width ?? 0;
      const w = widths[i] ?? 0;
      if (w > 0 && target > 0) el.style.transform = `scaleX(${target / w})`;
    });
  }, [spans]);

  return (
    <div
      ref={ref}
      data-annot-text-layer=""
      className="sv-pdf-text absolute inset-0 overflow-hidden leading-none select-text"
    >
      {spans.map((s) => (
        <span key={s.key}>
          <span
            data-w={s.width}
            className="absolute origin-top-left cursor-text whitespace-pre"
            style={{
              left: s.left,
              top: s.top,
              height: s.height,
              fontSize: s.height / 1.2,
              lineHeight: `${s.height}px`,
            }}
          >
            {s.str}
          </span>
          {/* Hết dòng: dấu cách để chữ hai dòng không dính nhau khi chép / trích. */}
          {s.eol ? ' ' : null}
        </span>
      ))}
    </div>
  );
}
