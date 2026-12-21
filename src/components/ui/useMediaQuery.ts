import { useCallback, useSyncExternalStore } from 'react';

/**
 * Theo dõi một media query. `fallback` dùng khi môi trường không có matchMedia (jsdom trong test,
 * SSR) để component vẫn chọn được một nhánh hợp lý thay vì lỗi.
 */
export function useMediaQuery(query: string, fallback: boolean): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof window.matchMedia !== 'function') return () => {};
      const mql = window.matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    [query],
  );
  const getSnapshot = () =>
    typeof window.matchMedia === 'function' ? window.matchMedia(query).matches : fallback;
  return useSyncExternalStore(subscribe, getSnapshot, () => fallback);
}

/** Mốc mobile của dự án là `sm` (40rem = 640px). */
export const DESKTOP_QUERY = '(min-width: 40rem)';
