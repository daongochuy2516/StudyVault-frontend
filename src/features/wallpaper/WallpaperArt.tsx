import type { CurrentWallpaper } from './useWallpaper';

/**
 * Ảnh cộng lớp màu nền phủ lên, lấp đầy khung cha (khung cha: `relative` / `fixed`, overflow-hidden).
 * `scale`: khung xem trước nhỏ hơn màn hình nên độ mờ thu lại theo.
 */
export function WallpaperArt({
  url,
  cover,
  blur,
  scale = 1,
}: CurrentWallpaper & { scale?: number }) {
  const radius = blur * scale;
  return (
    <>
      <img
        key={url}
        src={url}
        alt=""
        decoding="async"
        draggable={false}
        className="sv-wallpaper-image absolute object-cover"
        // Ảnh mờ lan ra ngoài mép: nới khung ảnh để mép màn hình không bị nhạt đi.
        style={{
          inset: -2 * radius,
          width: `calc(100% + ${4 * radius}px)`,
          height: `calc(100% + ${4 * radius}px)`,
          maxWidth: 'none',
          filter: radius > 0 ? `blur(${radius}px)` : undefined,
        }}
      />
      <div className="absolute inset-0 bg-bg" style={{ opacity: cover / 100 }} />
    </>
  );
}
