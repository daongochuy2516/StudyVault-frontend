import { useCallback, useEffect, useRef, useState } from 'react';
import {
  buildTextIndex,
  clearHighlights,
  findMatches,
  matchRanges,
  paintHighlights,
  stepMatch,
} from './find';

const NO_RANGES: Range[] = [];

export interface FindInLesson {
  open: boolean;
  query: string;
  /** Số kết quả (tối đa MAX_MATCHES). */
  total: number;
  /** Chỉ số kết quả hiện tại (từ 0), -1 khi không có. */
  current: number;
  setQuery: (q: string) => void;
  next: () => void;
  prev: () => void;
  show: () => void;
  close: () => void;
}

/**
 * Tìm trong phần tử `root` (thân bài). Chỉ mục chữ dựng lại khi câu tìm đổi hoặc DOM của bài đổi
 * (Markdown tải lười, tô màu code, vẽ Mermaid xong…), gộp mỗi 150 ms.
 */
export function useFindInLesson(root: HTMLElement | null): FindInLesson {
  const [open, setOpen] = useState(false);
  const [query, setQueryState] = useState('');
  const [ranges, setRanges] = useState<Range[]>([]);
  const [current, setCurrent] = useState(-1);
  // Lần đổi câu tìm gần nhất cần cuộn tới kết quả đầu (không cuộn khi chỉ dựng lại chỉ mục).
  const scrollPending = useRef(false);

  const setQuery = useCallback((q: string) => {
    scrollPending.current = true;
    setQueryState(q);
    // Câu tìm mới: về kết quả đầu tiên.
    setCurrent(-1);
  }, []);

  const active = open && root !== null && query.trim() !== '';
  useEffect(() => {
    if (!active || !root) return;
    const run = () => {
      const index = buildTextIndex(root);
      const next = matchRanges(index, findMatches(index.text, query));
      setRanges(next);
      setCurrent((c) => (next.length === 0 ? -1 : c >= 0 && c < next.length ? c : 0));
    };
    run();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const observer =
      typeof MutationObserver === 'undefined'
        ? null
        : new MutationObserver(() => {
            if (timer) return;
            timer = setTimeout(() => {
              timer = null;
              run();
            }, 150);
          });
    observer?.observe(root, { childList: true, subtree: true, characterData: true });
    return () => {
      observer?.disconnect();
      if (timer) clearTimeout(timer);
    };
  }, [active, root, query]);

  const shown = active ? ranges : NO_RANGES;
  const shownCurrent = active ? current : -1;

  // Tô sáng + cuộn tới kết quả hiện tại.
  useEffect(() => {
    if (!open) {
      clearHighlights();
      return;
    }
    const painted = paintHighlights(shown, shownCurrent);
    const range = shown[shownCurrent];
    // Chỉ cuộn khi người dùng đổi câu tìm / bấm tới lui, không cuộn khi chỉ mục dựng lại.
    if (range && scrollPending.current) {
      const el =
        range.startContainer instanceof Element
          ? range.startContainer
          : range.startContainer.parentElement;
      el?.scrollIntoView?.({ block: 'center', behavior: 'auto' });
      if (!painted) {
        // Không có Highlight API: chọn chữ để người đọc thấy vị trí.
        const sel = window.getSelection?.();
        sel?.removeAllRanges();
        sel?.addRange(range);
      }
      scrollPending.current = false;
    }
  }, [open, shown, shownCurrent]);

  useEffect(() => () => clearHighlights(), []);

  const total = shown.length;
  const next = useCallback(() => {
    scrollPending.current = true;
    setCurrent((c) => stepMatch(c, total, 1));
  }, [total]);
  const prev = useCallback(() => {
    scrollPending.current = true;
    setCurrent((c) => stepMatch(c, total, -1));
  }, [total]);
  const show = useCallback(() => setOpen(true), []);
  const close = useCallback(() => {
    setOpen(false);
    clearHighlights();
  }, []);

  return { open, query, total, current: shownCurrent, setQuery, next, prev, show, close };
}
