import { useSyncExternalStore } from 'react';
import { getLocale, getPreferredLocale, isEnLoading, subscribeLocale, type Locale } from './locale';

/** Ngôn ngữ đang hiển thị; component dựng lại khi đổi. */
export function useLocale(): Locale {
  return useSyncExternalStore(subscribeLocale, getLocale, () => 'vi');
}

/** Ngôn ngữ đã chọn (khác useLocale() trong lúc chunk tiếng Anh đang tải). */
export function usePreferredLocale(): Locale {
  return useSyncExternalStore(subscribeLocale, getPreferredLocale, () => 'vi');
}

/** Chunk tiếng Anh đang tải. */
export function useEnLoading(): boolean {
  return useSyncExternalStore(subscribeLocale, isEnLoading, () => false);
}
