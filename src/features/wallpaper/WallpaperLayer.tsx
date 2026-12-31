import { useEffect, useLayoutEffect } from 'react';
import { pruneWallpapers } from '../../api/wallpapers';
import { useAuth } from '../../auth/AuthContext';
import { useWallpaper, wallpaperUid } from './useWallpaper';
import { WallpaperArt } from './WallpaperArt';

/** Hình nền của cả site, nằm dưới mọi nội dung (z âm, trên màu nền của body). Không in ra giấy. */
export function WallpaperLayer() {
  const auth = useAuth();
  const wallpaper = useWallpaper();
  const uid = wallpaperUid(auth);
  const ready = auth.status === 'ready';

  // Người khác vừa dùng máy này: xoá ảnh của họ khỏi trình duyệt.
  useEffect(() => {
    if (ready) void pruneWallpapers(uid);
  }, [ready, uid]);

  // index.css tăng tương phản chữ phụ khi có hình nền.
  const shown = wallpaper !== null;
  useLayoutEffect(() => {
    if (!shown) return;
    const root = document.documentElement;
    root.dataset.wallpaper = '';
    return () => {
      delete root.dataset.wallpaper;
    };
  }, [shown]);

  if (!wallpaper) return null;
  return (
    <div
      aria-hidden="true"
      data-testid="wallpaper"
      className="pointer-events-none fixed inset-x-0 top-0 -z-10 h-lvh overflow-hidden print:hidden"
    >
      <WallpaperArt {...wallpaper} />
    </div>
  );
}
