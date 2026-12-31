// Cách bày hình nền (D-78): lớp màu nền phủ lên ảnh (%) và độ mờ (px). Khoảng khớp ràng buộc check của
// wallpaper_prefs (040_wallpapers).
export interface WallpaperLook {
  cover: number;
  blur: number;
}

export const COVER = { min: 30, max: 95, step: 5 } as const;
export const BLUR = { min: 0, max: 20, step: 1 } as const;
export const DEFAULT_LOOK: WallpaperLook = { cover: 75, blur: 0 };

function clamp(value: unknown, range: { min: number; max: number }, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(range.max, Math.max(range.min, Math.round(value)));
}

/** Đưa giá trị lạ (localStorage bị sửa tay) về khoảng cho phép. */
export function cleanLook(raw: { cover?: unknown; blur?: unknown }): WallpaperLook {
  return {
    cover: clamp(raw.cover, COVER, DEFAULT_LOOK.cover),
    blur: clamp(raw.blur, BLUR, DEFAULT_LOOK.blur),
  };
}
