import { useCallback, useState, type ReactNode } from 'react';
import { ApiError, errorMessage } from '../../api/errors';
import { useNotify } from '../../components/ui';

type DialogModule = typeof import('./WallpaperDialog');

/**
 * Mở hộp thoại hình nền; nơi gọi phải render phần tử thứ hai. Chunk chỉ tải ở lần mở đầu. Không dùng
 * React.lazy: nút nằm trên header của cả site, tải chunk lỗi (mất mạng giữa bài quiz) mà ném trong
 * lúc render là cả trang bị thay bằng trang lỗi. Ở đây lỗi chỉ thành thông báo, bấm lại là thử lại.
 */
export function useWallpaperDialog(): [open: () => void, dialog: ReactNode] {
  const notify = useNotify();
  const [mod, setMod] = useState<DialogModule | null>(null);
  const [open, setOpen] = useState(false);
  const show = useCallback(async () => {
    try {
      const loaded = (await import('./WallpaperDialog')) as DialogModule | undefined;
      // undefined: lib/offline/chunkReload.ts đã nhận lỗi và đang tải lại trang.
      if (!loaded) return;
      setMod(loaded);
      setOpen(true);
    } catch (cause) {
      notify.error(errorMessage(new ApiError('network', undefined, { cause })));
    }
  }, [notify]);
  const dialog = mod ? <mod.WallpaperDialog open={open} onClose={() => setOpen(false)} /> : null;
  return [() => void show(), dialog];
}
