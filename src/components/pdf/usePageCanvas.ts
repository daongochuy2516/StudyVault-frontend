import { useEffect, useRef, useState } from 'react';
import type { PdfPageLike, PdfRenderTaskLike } from './types';
import { outputScale } from './zoom';

export type PageLoader = (index: number) => Promise<PdfPageLike>;

/**
 * Đếm số chỗ đang hiển thị một trang (trang chính, ảnh thu nhỏ). Về 0 thì trình xem gọi
 * `page.cleanup()` để pdf.js bỏ ảnh / font đã giải mã của trang đó.
 */
export interface PageRetainer {
  retain: (index: number) => void;
  release: (index: number) => void;
}

export interface PageCanvas {
  hostRef: React.RefObject<HTMLDivElement | null>;
  /** Đã có ít nhất một canvas vẽ xong (ở zoom bất kỳ). */
  rendered: boolean;
  /** Ma trận viewport PDF → px CSS ở zoom hiện tại (để đặt khung tô sáng). */
  transform: number[] | null;
  failed: boolean;
}

/**
 * Trả bộ nhớ của canvas ngay (đặt cỡ 0). Safari iOS giới hạn tổng bộ nhớ canvas (~384 MB) và chỉ
 * thu hồi khi GC chạy: canvas bị gỡ mà không thu nhỏ vẫn chiếm chỗ, đọc lâu thì trang sau trắng.
 */
export function releaseCanvas(canvas: HTMLCanvasElement): void {
  canvas.width = 0;
  canvas.height = 0;
}

function releaseCanvases(host: HTMLElement | null): void {
  host?.querySelectorAll('canvas').forEach(releaseCanvas);
}

/**
 * Vẽ trang `index` vào một canvas mới ở `cssScale`; vẽ xong mới thay canvas cũ (đổi zoom không
 * bị nháy trắng, canvas cũ tạm giãn theo CSS). Huỷ lượt vẽ khi gỡ / đổi zoom; canvas bị thay
 * hoặc bị gỡ được thu nhỏ về 0 để trả bộ nhớ.
 */
export function usePageCanvas(
  loadPage: PageLoader,
  index: number,
  cssScale: number,
  delay = 0,
  retainer?: PageRetainer,
): PageCanvas {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const [rendered, setRendered] = useState(false);
  const [transform, setTransform] = useState<number[] | null>(null);
  const [failed, setFailed] = useState(false);

  // Gỡ ô trang: lúc dọn effect ref đã về null nên giữ phần tử từ lúc gắn.
  useEffect(() => {
    const host = hostRef.current;
    return () => releaseCanvases(host);
  }, []);

  useEffect(() => {
    if (!retainer) return;
    retainer.retain(index);
    return () => retainer.release(index);
  }, [retainer, index]);

  useEffect(() => {
    let cancelled = false;
    let task: PdfRenderTaskLike | undefined;
    let pending: HTMLCanvasElement | undefined;
    const timer = window.setTimeout(() => {
      void (async () => {
        try {
          const page = await loadPage(index);
          if (cancelled) return;
          const viewport = page.getViewport({ scale: cssScale });
          setTransform(viewport.transform);
          const ratio = outputScale(viewport.width, viewport.height, window.devicePixelRatio || 1);
          const canvas = document.createElement('canvas');
          pending = canvas;
          canvas.width = Math.max(1, Math.floor(viewport.width * ratio));
          canvas.height = Math.max(1, Math.floor(viewport.height * ratio));
          canvas.className = 'block size-full';
          canvas.setAttribute('aria-hidden', 'true');
          task = page.render({
            canvas,
            viewport,
            transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : undefined,
          });
          await task.promise;
          if (cancelled) return;
          const host = hostRef.current;
          if (host) {
            releaseCanvases(host);
            host.replaceChildren(canvas);
            pending = undefined;
          }
          setRendered(true);
          setFailed(false);
        } catch {
          // Huỷ giữa chừng (RenderingCancelledException) thì im lặng; lỗi thật thì báo trên trang.
          if (!cancelled) setFailed(true);
        }
      })();
    }, delay);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      task?.cancel();
      // Canvas đang vẽ dở chưa gắn vào trang: bỏ luôn.
      if (pending) releaseCanvas(pending);
    };
  }, [loadPage, index, cssScale, delay]);

  return { hostRef, rendered, transform, failed };
}
