import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Vẽ danh sách dài theo từng đợt (màn Xem lại, Kho đáp án với 1149 câu): đợt đầu `chunk` mục,
 * cuộn tới đáy (IntersectionObserver) hoặc bấm "Xem thêm" thì vẽ thêm. Đổi `resetKey` (bộ lọc,
 * ô tìm) thì quay về đợt đầu.
 */
export function useChunkedList(total: number, resetKey: string, chunk = 40) {
  const [state, setState] = useState({ key: resetKey, limit: chunk });
  // Đổi bộ lọc: đặt lại ngay trong lúc render (không qua effect để khỏi vẽ thừa một lần).
  if (state.key !== resetKey) setState({ key: resetKey, limit: chunk });
  const limit = state.key === resetKey ? state.limit : chunk;

  const showMore = useCallback(() => setState((s) => ({ ...s, limit: s.limit + chunk })), [chunk]);

  /** Bảo đảm mục thứ `index` đã được vẽ (nhảy tới câu). */
  const ensure = useCallback(
    (index: number) => setState((s) => (index < s.limit ? s : { ...s, limit: index + chunk })),
    [chunk],
  );

  const observer = useRef<IntersectionObserver | null>(null);
  const sentinelRef = useCallback(
    (node: HTMLElement | null) => {
      observer.current?.disconnect();
      observer.current = null;
      if (!node || typeof IntersectionObserver === 'undefined') return;
      observer.current = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) showMore();
        },
        { rootMargin: '600px 0px' },
      );
      observer.current.observe(node);
    },
    [showMore],
  );
  useEffect(() => () => observer.current?.disconnect(), []);

  return { limit: Math.min(limit, total), hasMore: limit < total, showMore, ensure, sentinelRef };
}
