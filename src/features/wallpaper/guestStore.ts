// Hình nền của khách (D-78): một ảnh, chỉ nằm trong localStorage của trình duyệt này. Ảnh và cài đặt
// để hai khoá riêng: kéo thanh độ phủ không phải ghi lại cả MB ảnh.
import { useSyncExternalStore } from 'react';
import { ApiError } from '../../api/errors';
import { cleanLook, DEFAULT_LOOK, type WallpaperLook } from './look';

export const GUEST_IMAGE_KEY = 'sv.wallpaper.guest.image';
export const GUEST_PREFS_KEY = 'sv.wallpaper.guest';

export interface GuestWallpaper extends WallpaperLook {
  /** data URL, null = chưa có ảnh. */
  image: string | null;
  /** Đang dùng ảnh làm hình nền (tắt đi thì ảnh vẫn giữ). */
  active: boolean;
}

const EMPTY: GuestWallpaper = { image: null, active: false, ...DEFAULT_LOOK };
const IMAGE_PREFIX = /^data:image\/(webp|jpeg);base64,/;

function read(): GuestWallpaper {
  try {
    const image = localStorage.getItem(GUEST_IMAGE_KEY);
    const raw: unknown = JSON.parse(localStorage.getItem(GUEST_PREFS_KEY) ?? '{}');
    const prefs = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
    const valid = image !== null && IMAGE_PREFIX.test(image);
    return {
      image: valid ? image : null,
      active: valid && prefs.active !== false,
      ...cleanLook(prefs),
    };
  } catch {
    // localStorage bị chặn hoặc JSON hỏng: coi như chưa có hình nền.
    return EMPTY;
  }
}

let snapshot: GuestWallpaper | null = null;
const listeners = new Set<() => void>();

function refresh() {
  snapshot = null;
  for (const listener of listeners) listener();
}

function onStorage(event: StorageEvent) {
  // key null = localStorage.clear() ở tab khác.
  if (event.key === null || event.key === GUEST_IMAGE_KEY || event.key === GUEST_PREFS_KEY)
    refresh();
}

function subscribe(listener: () => void): () => void {
  if (listeners.size === 0) window.addEventListener('storage', onStorage);
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
    if (listeners.size > 0) return;
    window.removeEventListener('storage', onStorage);
    // Không còn ai nghe sự kiện storage: lần sau đọc lại từ đầu.
    snapshot = null;
  };
}

function getSnapshot(): GuestWallpaper {
  snapshot ??= read();
  return snapshot;
}

export function useGuestWallpaper(): GuestWallpaper {
  return useSyncExternalStore(subscribe, getSnapshot);
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch (cause) {
    throw new ApiError('wallpaper_storage_full', undefined, { cause });
  }
}

/** Đổi cài đặt; phần không nêu giữ nguyên. Ném ApiError khi trình duyệt không cho lưu. */
export function updateGuestPrefs(patch: Partial<WallpaperLook & { active: boolean }>): void {
  const { active, cover, blur } = { ...getSnapshot(), ...patch };
  write(GUEST_PREFS_KEY, JSON.stringify({ active, ...cleanLook({ cover, blur }) }));
  refresh();
}

/** Lưu ảnh (thay ảnh cũ) và dùng luôn. Hết chỗ thì ảnh cũ còn nguyên. */
export function saveGuestImage(image: string): void {
  write(GUEST_IMAGE_KEY, image);
  refresh();
  updateGuestPrefs({ active: true });
}

export function removeGuestImage(): void {
  try {
    localStorage.removeItem(GUEST_IMAGE_KEY);
  } catch {
    // localStorage bị chặn thì cũng không có ảnh nào để xoá
  }
  refresh();
}
