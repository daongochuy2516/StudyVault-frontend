import { safeFileName } from './files';

// Tiện ích chung cho file trong khu `content` của R2 (D-28, 009_lessons_files).

/**
 * Đường dẫn R2 tương đối của file mới, đúng dạng trigger 009 bắt:
 * `{space_id}/{item_id}/{uuid}-{tên}` hoặc `{space_id}/_shared/{uuid}-{tên}` (itemId null).
 * Tên đã làm sạch bằng safeFileName ([a-z0-9._-]); uuid mới mỗi lần nên không bao giờ ghi đè.
 */
export function contentPath(spaceId: string, itemId: string | null, fileName: string): string {
  return `${spaceId}/${itemId ?? '_shared'}/${crypto.randomUUID()}-${safeFileName(fileName)}`;
}

/** SHA-256 (hex chữ thường) của nội dung file; null nếu trình duyệt không có crypto.subtle. */
export async function sha256Hex(blob: Blob): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) return null;
  try {
    const digest = await subtle.digest('SHA-256', await blob.arrayBuffer());
    return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  } catch {
    return null;
  }
}

/** Kiểu MIME đã chuẩn hoá (bỏ tham số `; charset=…`, chữ thường). */
export function normalizeMime(type: string): string {
  return type.split(';')[0]!.trim().toLowerCase();
}

/** Blob mang đúng `type` (Edge Function ký upload theo content-type này). Không sao chép dữ liệu. */
export function withType(blob: Blob, type: string): Blob {
  return blob.type === type ? blob : blob.slice(0, blob.size, type);
}
