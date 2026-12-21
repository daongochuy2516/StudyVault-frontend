import { useCallback, useEffect, useRef, useState } from 'react';
import type { LessonAnchor, ReaderAnnotation } from '../../../api/annotations';
import { buildTextIndex } from '../find';
import { createAnchorIndex } from './anchoring';
import {
  clearAnnotationHighlights,
  clearOverlay,
  headingSections,
  isOverlayMutation,
  paintOverlay,
  paintWithHighlights,
  rangeToSpan,
  spanToRange,
  supportsAnnotationHighlights,
  type PaintedRange,
} from './dom';

export interface PlacedAnnotation {
  annotation: ReaderAnnotation<'lesson'>;
  range: Range;
  /** Vị trí [start, end) trong chữ của bài (xếp theo thứ tự đọc). */
  start: number;
  end: number;
}

export interface LessonAnnotationLayer {
  /** Đoạn đã neo được, theo thứ tự trong bài. */
  placed: PlacedAnnotation[];
  /** Không neo được (bài đã sửa): liệt kê trong bảng Ghi chú, không bỏ. */
  orphans: ReaderAnnotation<'lesson'>[];
  /** Neo cho một vùng chọn trong thân bài (dựng chỉ mục mới, không dùng bản cũ). */
  describe: (range: Range) => LessonAnchor | 'tooLong' | null;
  /** Range hiện tại của một ghi chú đã neo. */
  rangeOf: (id: string) => Range | null;
  /** Ghi chú tại một điểm (bấm vào đoạn đã tô), đoạn ngắn nhất thắng khi chồng nhau. */
  annotationAt: (node: Node, offset: number) => ReaderAnnotation<'lesson'> | null;
}

const EMPTY_PLACED: PlacedAnnotation[] = [];
const EMPTY_ORPHANS: ReaderAnnotation<'lesson'>[] = [];

/**
 * Neo + tô các ghi chú của bài trong phần tử thân bài `article`. Neo lại khi danh sách đổi hoặc
 * DOM của bài đổi (Markdown tải lười, đổi chế độ trang, tô màu code xong…; gộp mỗi 150 ms). Không
 * bao giờ sửa DOM do React quản lý: Highlight API, hoặc lớp phủ riêng (dom.ts).
 */
export function useLessonAnnotationLayer(
  article: HTMLElement | null,
  list: readonly ReaderAnnotation<'lesson'>[],
): LessonAnnotationLayer {
  const [state, setState] = useState<{
    placed: PlacedAnnotation[];
    orphans: ReaderAnnotation<'lesson'>[];
  }>({ placed: EMPTY_PLACED, orphans: EMPTY_ORPHANS });
  const placedRef = useRef<PlacedAnnotation[]>(EMPTY_PLACED);

  useEffect(() => {
    if (!article) return;
    const native = supportsAnnotationHighlights();
    let timer: ReturnType<typeof setTimeout> | null = null;
    let frame: number | null = null;
    let painted: PaintedRange[] = [];
    let observer: MutationObserver | null = null;
    const observe = () =>
      observer?.observe(article, { childList: true, subtree: true, characterData: true });

    const run = () => {
      const index = buildTextIndex(article);
      const anchors = createAnchorIndex(index.text, headingSections(article, index));
      const placed: PlacedAnnotation[] = [];
      const orphans: ReaderAnnotation<'lesson'>[] = [];
      for (const annotation of list) {
        if (annotation.kind === 'ink') continue;
        const span = anchors.locate(annotation.anchor);
        const range = span ? spanToRange(index, span) : null;
        if (span && range) placed.push({ annotation, range, start: span.start, end: span.end });
        else orphans.push(annotation);
      }
      placed.sort((a, b) => a.start - b.start);
      painted = placed.map((p) => ({
        id: p.annotation.id,
        color: p.annotation.color,
        hasNote: !!p.annotation.noteMd,
        range: p.range,
      }));
      // Dự phòng: lớp phủ khung màu, không bọc text node (xem dom.ts).
      if (native) paintWithHighlights(painted);
      else paintOverlay(article, painted);
      placedRef.current = placed;
      setState({ placed, orphans });
    };

    observer =
      typeof MutationObserver === 'undefined'
        ? null
        : new MutationObserver((records) => {
            // Chính lớp phủ vẽ lại: không neo lại (tránh vòng lặp).
            if (records.every(isOverlayMutation)) return;
            if (timer) return;
            timer = setTimeout(() => {
              timer = null;
              run();
            }, 150);
          });
    run();
    observe();

    // Dự phòng: khung đặt theo px, bố cục đổi (cỡ chữ, bề rộng, ảnh tải xong, xoay máy) thì đặt lại.
    let resize: ResizeObserver | null = null;
    const reposition = () => {
      if (frame !== null) return;
      frame = requestAnimationFrame(() => {
        frame = null;
        paintOverlay(article, painted);
      });
    };
    if (!native) {
      if (typeof ResizeObserver !== 'undefined') {
        resize = new ResizeObserver(reposition);
        resize.observe(article);
      }
      window.addEventListener('resize', reposition);
    }
    return () => {
      observer?.disconnect();
      resize?.disconnect();
      if (!native) window.removeEventListener('resize', reposition);
      if (timer) clearTimeout(timer);
      if (frame !== null) cancelAnimationFrame(frame);
      if (native) clearAnnotationHighlights();
      else clearOverlay(article);
      placedRef.current = EMPTY_PLACED;
    };
  }, [article, list]);

  const describe = useCallback(
    (range: Range) => {
      if (!article) return null;
      const index = buildTextIndex(article);
      const span = rangeToSpan(index, article, range);
      if (!span) return null;
      return createAnchorIndex(index.text, headingSections(article, index)).describe(
        span.start,
        span.end,
      );
    },
    [article],
  );

  // Range sống theo DOM (không còn tách text node), dùng thẳng.
  const rangeOf = useCallback(
    (id: string) => placedRef.current.find((p) => p.annotation.id === id)?.range ?? null,
    [],
  );

  const annotationAt = useCallback((node: Node, offset: number) => {
    let best: PlacedAnnotation | null = null;
    for (const p of placedRef.current) {
      let inside = false;
      try {
        inside = p.range.comparePoint(node, offset) === 0;
      } catch {
        inside = false;
      }
      if (!inside) continue;
      if (!best || p.end - p.start < best.end - best.start) best = p;
    }
    return best?.annotation ?? null;
  }, []);

  return {
    placed: state.placed,
    orphans: state.orphans,
    describe,
    rangeOf,
    annotationAt,
  };
}
