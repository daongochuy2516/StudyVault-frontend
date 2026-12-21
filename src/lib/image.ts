/** Thu nhỏ (w, h) cho cạnh dài nhất ≤ max, giữ tỉ lệ. Không bao giờ phóng to. */
export function fitWithin(w: number, h: number, max = 1600): { width: number; height: number } {
  if (!(w > 0) || !(h > 0) || !(max > 0) || !Number.isFinite(w) || !Number.isFinite(h)) {
    throw new RangeError('invalid_dimensions');
  }
  const longest = Math.max(w, h);
  if (longest <= max) return { width: Math.round(w), height: Math.round(h) };
  const scale = max / longest;
  // Ảnh rất dẹt (vd 10000×3) không được về 0 px: canvas 0 px ném lỗi khi xuất.
  return {
    width: Math.max(1, Math.round(w * scale)),
    height: Math.max(1, Math.round(h * scale)),
  };
}

type AnyCanvas = OffscreenCanvas | HTMLCanvasElement;
type Ctx2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

function makeCanvas(width: number, height: number): AnyCanvas {
  // OffscreenCanvas không cần DOM và không làm giật luồng vẽ trang; Safari cũ chưa có thì dùng <canvas>.
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function encode(canvas: AnyCanvas, type: string, quality: number): Promise<Blob | null> {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type, quality });
  return new Promise((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * Thu ảnh về cạnh dài ≤ max rồi xuất WebP (trình duyệt không hỗ trợ thì JPEG).
 * Luôn mã hoá lại kể cả ảnh đã nhỏ: việc này cũng xoá EXIF (vị trí GPS trong ảnh chụp điện thoại).
 */
export async function resizeImageToWebp(file: Blob, max = 1600, quality = 0.85): Promise<Blob> {
  if (!file.type.startsWith('image/')) throw new Error('not_an_image');

  let bitmap: ImageBitmap;
  try {
    // from-image: xoay ảnh dọc chụp từ điện thoại cho đúng chiều trước khi mất EXIF.
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    // File hỏng, SVG (createImageBitmap không đọc Blob SVG), định dạng trình duyệt không giải mã được.
    throw new Error('not_an_image');
  }

  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height, max);
    const canvas = makeCanvas(width, height);
    const ctx = canvas.getContext('2d') as Ctx2D | null;
    if (!ctx) throw new Error('canvas_unavailable');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(bitmap, 0, 0, width, height);

    // Trình duyệt không hỗ trợ WebP vẫn trả Blob nhưng là PNG, nên phải kiểm type.
    const webp = await encode(canvas, 'image/webp', quality);
    if (webp && webp.type === 'image/webp') return webp;

    // JPEG không có kênh alpha: lót nền trắng phía dưới, nếu không vùng trong suốt thành đen.
    ctx.globalCompositeOperation = 'destination-over';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    const jpeg = await encode(canvas, 'image/jpeg', quality);
    if (!jpeg) throw new Error('encode_failed');
    return jpeg;
  } finally {
    bitmap.close();
  }
}
