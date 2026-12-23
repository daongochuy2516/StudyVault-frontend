/**
 * Thanh cuộn tự vẽ (09-ui-ux §6, D-61). Thanh cuộn gốc của trình duyệt bị ẩn; app vẽ rãnh + thanh
 * kéo của mình để đặt được ở đâu tuỳ ý (thanh cuộn trang nằm dưới header, trên BottomNav) và cùng
 * một kiểu ở mọi trình duyệt. Việc cuộn vẫn là cuộn thật của trình duyệt (bánh xe, bàn phím, chạm):
 * phần này chỉ đọc vị trí để vẽ và đổi vị trí khi kéo / bấm rãnh.
 *
 * File không dùng React: cập nhật thanh kéo đi thẳng vào style, không render lại mỗi lần cuộn.
 */

export type ScrollAxis = 'x' | 'y';

/** Nguồn cuộn: một phần tử hoặc cả trang. */
export interface ScrollSource {
  measure(): { viewport: number; content: number; scroll: number };
  scrollTo(position: number, smooth: boolean): void;
  /** `onResize`: kích thước khung / nội dung có thể đã đổi. `onScroll`: vị trí đã đổi. */
  subscribe(onResize: () => void, onScroll: () => void): () => void;
}

/** Thanh kéo không ngắn hơn mức này để vẫn kéo được trên trang rất dài. */
export const MIN_THUMB = 28;

export interface ThumbMetrics {
  size: number;
  offset: number;
}

/** Kích thước và vị trí thanh kéo trong rãnh dài `track`; `null` khi không có gì để cuộn. */
export function thumbMetrics(
  viewport: number,
  content: number,
  track: number,
  scroll: number,
): ThumbMetrics | null {
  // Lệch 1px do làm tròn (zoom, dpr lẻ) không tính là cuộn được.
  if (track <= 0 || viewport <= 0 || content - viewport < 1) return null;
  const size = Math.min(track, Math.max(MIN_THUMB, Math.round((track * viewport) / content)));
  const ratio = Math.min(1, Math.max(0, scroll / (content - viewport)));
  return { size, offset: (track - size) * ratio };
}

/** Số px nội dung cuộn ứng với 1px thanh kéo di chuyển. */
export function dragRatio(viewport: number, content: number, track: number, size: number): number {
  return (content - viewport) / Math.max(1, track - size);
}

/** Thời gian thanh cuộn kiểu tự ẩn còn hiện sau lần cuộn cuối. */
const ACTIVE_MS = 900;

export interface BindOptions {
  /** Bấm vào rãnh (ngoài thanh kéo) thì lật một trang, như thanh cuộn Windows. */
  pageOnTrackClick: boolean;
}

/**
 * Gắn rãnh `track` (chứa `thumb`) vào nguồn cuộn. Trạng thái đưa ra qua thuộc tính data- trên
 * rãnh để CSS (`.sb-track` trong index.css) quyết định cách hiện:
 * `data-idle` không có gì để cuộn · `data-active` vừa cuộn · `data-dragging` đang kéo.
 */
export function bindScrollbar(
  track: HTMLElement,
  thumb: HTMLElement,
  axis: ScrollAxis,
  source: ScrollSource,
  options: BindOptions,
): () => void {
  const horizontal = axis === 'x';
  let size = 0;
  let frame = 0;
  let activeTimer: ReturnType<typeof setTimeout> | undefined;
  let endDrag: (() => void) | null = null;

  const trackLength = () => (horizontal ? track.clientWidth : track.clientHeight);

  const update = () => {
    frame = 0;
    const m = source.measure();
    const metrics = thumbMetrics(m.viewport, m.content, trackLength(), m.scroll);
    track.toggleAttribute('data-idle', metrics === null);
    if (!metrics) return;
    size = metrics.size;
    if (horizontal) {
      thumb.style.width = `${size}px`;
      thumb.style.transform = `translateX(${metrics.offset}px)`;
    } else {
      thumb.style.height = `${size}px`;
      thumb.style.transform = `translateY(${metrics.offset}px)`;
    }
  };

  const schedule = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };

  const onScroll = () => {
    update();
    track.setAttribute('data-active', '');
    clearTimeout(activeTimer);
    activeTimer = setTimeout(() => track.removeAttribute('data-active'), ACTIVE_MS);
  };

  const onThumbDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const m = source.measure();
    const ratio = dragRatio(m.viewport, m.content, trackLength(), size);
    const start = horizontal ? e.clientX : e.clientY;
    const root = document.documentElement;
    const savedSelect = root.style.userSelect;
    // Kéo nhanh ra ngoài thanh không được bôi đen chữ trên trang.
    root.style.userSelect = 'none';
    try {
      // Giữ sự kiện khi chuột ra khỏi thanh. Con trỏ không còn hoạt động thì trình duyệt ném lỗi.
      thumb.setPointerCapture(e.pointerId);
    } catch {
      /* kéo vẫn chạy khi chuột còn trên thanh */
    }
    track.setAttribute('data-dragging', '');

    const onMove = (ev: PointerEvent) => {
      const delta = (horizontal ? ev.clientX : ev.clientY) - start;
      source.scrollTo(m.scroll + delta * ratio, false);
    };
    const finish = () => {
      thumb.removeEventListener('pointermove', onMove);
      thumb.removeEventListener('pointerup', finish);
      thumb.removeEventListener('pointercancel', finish);
      thumb.removeEventListener('lostpointercapture', finish);
      track.removeAttribute('data-dragging');
      root.style.userSelect = savedSelect;
      endDrag = null;
    };
    thumb.addEventListener('pointermove', onMove);
    thumb.addEventListener('pointerup', finish);
    thumb.addEventListener('pointercancel', finish);
    thumb.addEventListener('lostpointercapture', finish);
    endDrag = finish;
  };

  const onTrackDown = (e: PointerEvent) => {
    if (e.button !== 0 || e.target !== track || !options.pageOnTrackClick) return;
    e.preventDefault();
    const rect = thumb.getBoundingClientRect();
    const before = horizontal ? e.clientX < rect.left : e.clientY < rect.top;
    const m = source.measure();
    source.scrollTo(m.scroll + (before ? -1 : 1) * m.viewport * 0.9, true);
  };

  thumb.addEventListener('pointerdown', onThumbDown);
  track.addEventListener('pointerdown', onTrackDown);
  const unsubscribe = source.subscribe(schedule, onScroll);
  const trackObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : null;
  trackObserver?.observe(track);
  update();

  return () => {
    endDrag?.();
    unsubscribe();
    trackObserver?.disconnect();
    thumb.removeEventListener('pointerdown', onThumbDown);
    track.removeEventListener('pointerdown', onTrackDown);
    cancelAnimationFrame(frame);
    clearTimeout(activeTimer);
  };
}

/** Nguồn cuộn là một phần tử (`overflow-*-auto`). */
export function elementSource(el: HTMLElement, axis: ScrollAxis): ScrollSource {
  const horizontal = axis === 'x';
  return {
    measure: () =>
      horizontal
        ? { viewport: el.clientWidth, content: el.scrollWidth, scroll: el.scrollLeft }
        : { viewport: el.clientHeight, content: el.scrollHeight, scroll: el.scrollTop },
    scrollTo: (position, smooth) =>
      el.scrollTo({
        [horizontal ? 'left' : 'top']: position,
        behavior: smooth ? 'smooth' : 'instant',
      }),
    subscribe(onResize, onScroll) {
      el.addEventListener('scroll', onScroll, { passive: true });
      // Nội dung đổi cỡ mà khung không đổi (thêm hàng, ảnh tải xong): theo dõi khung và các con
      // trực tiếp; danh sách con đổi thì theo dõi lại.
      const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(onResize) : null;
      const observeChildren = () => {
        if (!resize) return;
        resize.disconnect();
        resize.observe(el);
        for (const child of Array.from(el.children)) resize.observe(child);
      };
      observeChildren();
      const mutations =
        typeof MutationObserver === 'function'
          ? new MutationObserver(() => {
              observeChildren();
              onResize();
            })
          : null;
      mutations?.observe(el, { childList: true, subtree: true, characterData: true });
      return () => {
        el.removeEventListener('scroll', onScroll);
        resize?.disconnect();
        mutations?.disconnect();
      };
    },
  };
}

/** Nguồn cuộn là cả trang (cửa sổ). */
export const pageSource: ScrollSource = {
  measure: () => {
    const root = document.documentElement;
    return { viewport: root.clientHeight, content: root.scrollHeight, scroll: window.scrollY };
  },
  scrollTo: (position, smooth) =>
    window.scrollTo({ top: position, behavior: smooth ? 'smooth' : 'instant' }),
  subscribe(onResize, onScroll) {
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onResize);
    const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(onResize) : null;
    resize?.observe(document.body);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onResize);
      resize?.disconnect();
    };
  },
};
