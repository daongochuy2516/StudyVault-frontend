// Nén ảnh trước khi lưu làm hình nền: thử lần lượt từng mức tới khi vừa giới hạn. Luôn mã hoá lại nên
// EXIF (vị trí GPS) mất và SVG / file lạ bị loại.
import { ApiError } from '../../api/errors';
import { resizeImageToWebp } from '../../lib/image';

type Step = readonly [maxSide: number, quality: number];

/** Khớp giới hạn vùng `wallpaper` của Edge Function `files` và user_wallpapers.size_bytes. */
export const ACCOUNT_MAX_BYTES = 3 * 1024 * 1024;
/**
 * localStorage chỉ có khoảng 5 MB cho cả site, dùng chung với bài đang làm dở của khách: ảnh (base64,
 * to thêm một phần ba) chỉ được chiếm khoảng 1,2 MB.
 */
export const GUEST_MAX_BYTES = 900 * 1024;

const ACCOUNT_STEPS: readonly Step[] = [
  [2560, 0.85],
  [2560, 0.7],
  [1920, 0.7],
  [1600, 0.6],
];
const GUEST_STEPS: readonly Step[] = [
  [1920, 0.8],
  [1920, 0.65],
  [1600, 0.6],
  [1280, 0.5],
  [960, 0.5],
];

async function shrink(file: Blob, steps: readonly Step[], maxBytes: number): Promise<Blob> {
  for (const [side, quality] of steps) {
    let blob: Blob;
    try {
      blob = await resizeImageToWebp(file, side, quality);
    } catch (cause) {
      throw new ApiError('not_an_image', undefined, { cause });
    }
    if (blob.size <= maxBytes) return blob;
  }
  throw new ApiError('too_large');
}

export function prepareForAccount(file: Blob): Promise<Blob> {
  return shrink(file, ACCOUNT_STEPS, ACCOUNT_MAX_BYTES);
}

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new ApiError('not_an_image'));
    reader.readAsDataURL(blob);
  });
}

/** Ảnh của khách dạng data URL, vừa chỗ trong localStorage. */
export async function prepareForGuest(file: Blob): Promise<string> {
  return toDataUrl(await shrink(file, GUEST_STEPS, GUEST_MAX_BYTES));
}
