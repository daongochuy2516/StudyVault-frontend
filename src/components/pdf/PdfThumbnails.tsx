import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { t } from '../../i18n/t';
import { cx } from '../ui/cx';
import { usePageCanvas, type PageLoader, type PageRetainer } from './usePageCanvas';
import { computeLayout, visibleRange } from './virtual';
import { PDF_TO_CSS, type Size } from './zoom';
import { ScrollArea } from '../ui';

const THUMB_WIDTH = 112;
const LABEL = 24;
const GAP = 12;
const PAD = 12;

interface ThumbProps {
  index: number;
  loadPage: PageLoader;
  retainer?: PageRetainer;
  size: Size;
  top: number;
  height: number;
  current: boolean;
  onSelect: (index: number) => void;
}

const Thumb = memo(function Thumb({
  index,
  loadPage,
  retainer,
  size,
  top,
  height,
  current,
  onSelect,
}: ThumbProps) {
  // size là px CSS ở zoom 1 → đổi về điểm PDF rồi lấy hệ số cho bề rộng THUMB_WIDTH.
  const scale = THUMB_WIDTH / Math.max(1, size.width / PDF_TO_CSS);
  const { hostRef } = usePageCanvas(loadPage, index, scale, 120, retainer);
  return (
    <button
      type="button"
      onClick={() => onSelect(index)}
      aria-current={current ? 'page' : undefined}
      aria-label={t('reader.pdf.goToPageN', { page: index + 1 })}
      className="absolute left-1/2 flex -translate-x-1/2 flex-col items-center gap-1 rounded-lg p-1 hover:bg-surface"
      style={{ top, width: THUMB_WIDTH + 8 }}
    >
      <div
        ref={hostRef}
        className={cx(
          'w-full overflow-hidden bg-paper ring-1',
          current ? 'ring-2 ring-accent' : 'ring-border',
        )}
        style={{ height: height - LABEL }}
      />
      <span className={cx('text-xs', current ? 'font-semibold text-accent' : 'text-muted')}>
        {index + 1}
      </span>
    </button>
  );
});

export interface PdfThumbnailsProps {
  sizes: readonly Size[];
  loadPage: PageLoader;
  retainer?: PageRetainer;
  currentIndex: number;
  onSelect: (index: number) => void;
}

/** Danh sách ảnh thu nhỏ, ảo hoá như trang chính (chỉ vẽ ô gần khung nhìn). */
export function PdfThumbnails({
  sizes,
  loadPage,
  retainer,
  currentIndex,
  onSelect,
}: PdfThumbnailsProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewport, setViewport] = useState(600);

  const layout = useMemo(
    () =>
      computeLayout(
        sizes.map((s) => (THUMB_WIDTH * s.height) / Math.max(1, s.width) + LABEL),
        GAP,
        PAD,
      ),
    [sizes],
  );
  const range = visibleRange(layout, scrollTop, viewport, 3);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const measure = () => setViewport(el.clientHeight || 600);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Giữ ô của trang đang đọc trong tầm nhìn.
  useEffect(() => {
    const el = scrollerRef.current;
    const top = layout.tops[currentIndex];
    const height = layout.heights[currentIndex] ?? 0;
    if (!el || top === undefined) return;
    if (top < el.scrollTop || top + height > el.scrollTop + el.clientHeight) {
      el.scrollTop = Math.max(0, top - PAD);
      setScrollTop(el.scrollTop);
    }
  }, [currentIndex, layout]);

  const items = [];
  for (let i = range.first; i <= range.last; i++) {
    const size = sizes[i];
    if (!size) continue;
    items.push(
      <Thumb
        key={i}
        index={i}
        loadPage={loadPage}
        retainer={retainer}
        size={size}
        top={layout.tops[i] ?? 0}
        height={layout.heights[i] ?? 0}
        current={i === currentIndex}
        onSelect={onSelect}
      />,
    );
  }

  return (
    <ScrollArea
      viewportRef={scrollerRef}
      rootClassName="h-full"
      className="h-full overflow-y-auto overscroll-contain"
      onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
    >
      <div className="relative" style={{ height: layout.total }}>
        {items}
      </div>
    </ScrollArea>
  );
}
