// Chuẩn bị ảnh trước khi upload làm asset (P4-05): thu về cạnh dài ≤ 2000 px và mã hoá WebP bằng
// canvas (cũng xoá EXIF / vị trí GPS), giữ nguyên GIF (ảnh động) và PDF, đặt tên asset hợp lệ, không
// trùng. Upload thật do `uploadAsset` (src/api/assets.ts) làm.
import {
  ASSET_MAX_BYTES,
  assetMime,
  assetNameFromFileName,
  isValidAssetName,
  uniqueAssetName,
  type AssetMime,
} from '../../../api/assets';
import { ApiError } from '../../../api/errors';
import { SVLF_LIMITS } from '../../../formats/svlf';
import { resizeImageToWebp } from '../../../lib/image';

/** Cạnh dài tối đa của ảnh chèn vào bài (P4-05). */
export const IMAGE_MAX_SIDE = 2000;
export const IMAGE_QUALITY = 0.85;

const MIME_EXT: Record<AssetMime, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
  'application/pdf': 'pdf',
};

export interface PreparedAsset {
  blob: Blob;
  name: string;
  mime: AssetMime;
  /** true = đã thu nhỏ / mã hoá lại bằng canvas. */
  converted: boolean;
}

export interface PrepareOptions {
  /** Tên đã có trong không gian (và tên đang upload dở) để không đặt trùng. */
  taken: Iterable<string>;
  /** Nhận cả PDF (trình quản lý asset); trình soạn chỉ nhận ảnh. */
  allowPdf?: boolean;
  /** Thay bộ thu nhỏ (test). */
  resize?: (file: Blob, max: number, quality: number) => Promise<Blob>;
}

/** Cách xử lý một file theo loại: mã hoá lại, giữ nguyên hay từ chối. */
export type ImageDecision = 'convert' | 'keep' | 'reject';

export function imageDecision(mime: AssetMime | null, allowPdf = false): ImageDecision {
  if (!mime) return 'reject';
  if (mime === 'application/pdf') return allowPdf ? 'keep' : 'reject';
  // GIF có thể là ảnh động: canvas chỉ lấy khung đầu.
  if (mime === 'image/gif') return 'keep';
  return 'convert';
}

/** Đổi đuôi tên asset (giữ tên hợp lệ, ≤ 120 ký tự). */
export function withExtension(name: string, ext: string): string {
  const dot = name.lastIndexOf('.');
  const base = (dot > 0 ? name.slice(0, dot) : name).replace(/[._-]+$/, '') || 'anh';
  const out = `${base.slice(0, SVLF_LIMITS.assetName - ext.length - 1)}.${ext}`;
  return isValidAssetName(out) ? out : `anh.${ext}`;
}

/**
 * Tên asset gợi ý cho file: theo tên file (bỏ dấu, chữ thường), ảnh dán từ clipboard ("image.png")
 * thì "anh"; đuôi theo loại sau khi mã hoá lại; trùng thì thêm -2, -3…
 */
export function suggestAssetName(
  fileName: string,
  mime: AssetMime,
  taken: Iterable<string>,
): string {
  const generic = fileName.trim() === '' || /^image\.[a-z0-9]+$/i.test(fileName.trim());
  const base = generic ? 'anh' : assetNameFromFileName(fileName);
  return uniqueAssetName(withExtension(base, MIME_EXT[mime]), taken);
}

function fileNameOf(file: Blob): string {
  return file instanceof File ? file.name : '';
}

/**
 * Chuẩn bị một file để upload làm asset. Ném ApiError('unsupported_type') nếu không nhận loại này,
 * ApiError('too_large') nếu sau khi thu nhỏ vẫn > 10 MiB. Trình duyệt không giải mã được ảnh (vd.
 * AVIF trên trình duyệt cũ) thì upload nguyên bản nếu loại và cỡ hợp lệ.
 */
export async function prepareAsset(file: Blob, options: PrepareOptions): Promise<PreparedAsset> {
  const name = fileNameOf(file);
  const mime = assetMime(file, name);
  const decision = imageDecision(mime, options.allowPdf);
  if (decision === 'reject' || !mime) throw new ApiError('unsupported_type');

  let blob: Blob = file;
  let outMime: AssetMime = mime;
  let converted = false;
  if (decision === 'convert') {
    const resize = options.resize ?? resizeImageToWebp;
    try {
      const out = await resize(file, IMAGE_MAX_SIDE, IMAGE_QUALITY);
      const type = assetMime(out);
      if (type) {
        blob = out;
        outMime = type;
        converted = true;
      }
    } catch {
      // Không giải mã được: giữ file gốc (kiểm cỡ bên dưới).
    }
  }
  if (blob.size === 0) throw new ApiError('invalid_asset', undefined, { detail: 'size_bytes' });
  if (blob.size > ASSET_MAX_BYTES) throw new ApiError('too_large');
  return { blob, mime: outMime, converted, name: suggestAssetName(name, outMime, options.taken) };
}

/** Lấy các file ảnh từ sự kiện dán / thả (DataTransfer). */
export function filesFromTransfer(data: DataTransfer | null): File[] {
  if (!data) return [];
  const files = Array.from(data.files ?? []);
  if (files.length > 0) return files;
  // Một số trình duyệt chỉ để ảnh dán trong items.
  const out: File[] = [];
  for (const item of Array.from(data.items ?? [])) {
    if (item.kind !== 'file') continue;
    const f = item.getAsFile();
    if (f) out.push(f);
  }
  return out;
}
