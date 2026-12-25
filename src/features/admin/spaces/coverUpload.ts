// Chuẩn bị ảnh bìa trước khi upload: ảnh tĩnh thu nhỏ và mã hoá WebP, GIF giữ nguyên bản.
import { resizeImageToWebp } from '../../../lib/image';

export const COVER_GIF_MAX_MB = 3;
/** GIF không nén lại được nên giới hạn thấp hơn mức 5 MiB của Edge Function `files` (khu public). */
export const COVER_GIF_MAX_BYTES = COVER_GIF_MAX_MB * 1024 * 1024;

export interface PreparedCover {
  blob: Blob;
  ext: 'webp' | 'jpg' | 'gif';
}

/** Nhận GIF theo chữ ký đầu file: đuôi và MIME do hệ điều hành đoán có thể sai. */
async function isGif(file: Blob): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, 6).arrayBuffer());
  const signature = String.fromCharCode(...head);
  return signature === 'GIF87a' || signature === 'GIF89a';
}

/** Ném Error('gif_too_large') khi GIF quá cỡ, lỗi của resizeImageToWebp khi không đọc được ảnh. */
export async function prepareCover(file: Blob): Promise<PreparedCover> {
  if (await isGif(file)) {
    if (file.size > COVER_GIF_MAX_BYTES) throw new Error('gif_too_large');
    // Canvas chỉ lấy khung đầu, nên GIF phải upload nguyên bản mới còn chuyển động.
    return {
      blob: file.type === 'image/gif' ? file : new Blob([file], { type: 'image/gif' }),
      ext: 'gif',
    };
  }
  const blob = await resizeImageToWebp(file);
  // Trình duyệt không mã hoá được WebP thì image.ts trả JPEG: đuôi file theo đúng kiểu.
  return { blob, ext: blob.type === 'image/webp' ? 'webp' : 'jpg' };
}
