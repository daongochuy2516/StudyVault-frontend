import { useCallback, useEffect, useRef, useState } from 'react';
import {
  browserStorage,
  createMemoryStorage,
  loadProgress,
  saveProgress,
  type GuestProgress,
  type StorageLike,
} from './engine';

// Trình duyệt chặn localStorage (Safari riêng tư, iframe…) thì vẫn làm bài được, chỉ không lưu
// qua lần mở sau: dùng một kho trong bộ nhớ sống hết vòng đời trang.
let memoryFallback: StorageLike | null = null;

export function quizStorage(): StorageLike {
  const storage = browserStorage();
  if (storage) return storage;
  memoryFallback ??= createMemoryStorage();
  return memoryFallback;
}

/**
 * Sự kiện trên window: tiến độ khách trong localStorage vừa bị đổi từ ngoài trình làm bài (vd. đã
 * đưa câu sai lên tài khoản, P5-05). Trình làm bài đang mở đọc lại để không ghi đè bản cũ xuống.
 */
export const GUEST_PROGRESS_CHANGED = 'sv:guest-progress-changed';

export function notifyGuestProgressChanged(): void {
  window.dispatchEvent(new Event(GUEST_PROGRESS_CHANGED));
}

export interface GuestProgressStore {
  progress: GuestProgress;
  /** Đổi tiến độ và ghi ngay xuống storage. */
  update: (fn: (progress: GuestProgress) => GuestProgress) => void;
  /** Đọc lại từ storage (sau khi xoá toàn bộ dữ liệu / nhập sao lưu). */
  reload: () => void;
}

/**
 * Tiến độ của khách (tập câu sai, tuỳ chọn Thiết lập) trong `sv:progress:v1`. `storage` cố định
 * suốt vòng đời component (xem trước trong wizard nhập dùng kho trong bộ nhớ).
 */
export function useGuestProgress(storage?: StorageLike): GuestProgressStore {
  const [initialStorage] = useState(() => storage ?? quizStorage());
  const storageRef = useRef(initialStorage);
  const [progress, setProgress] = useState(() => loadProgress(initialStorage));
  // Bản mới nhất cho các lần update liên tiếp trong cùng một sự kiện (không đợi render).
  const latest = useRef(progress);

  const update = useCallback((fn: (p: GuestProgress) => GuestProgress) => {
    const next = fn(latest.current);
    if (next === latest.current) return;
    latest.current = next;
    saveProgress(storageRef.current, next);
    setProgress(next);
  }, []);

  const reload = useCallback(() => {
    const next = loadProgress(storageRef.current);
    latest.current = next;
    setProgress(next);
  }, []);

  useEffect(() => {
    window.addEventListener(GUEST_PROGRESS_CHANGED, reload);
    return () => window.removeEventListener(GUEST_PROGRESS_CHANGED, reload);
  }, [reload]);

  return { progress, update, reload };
}
