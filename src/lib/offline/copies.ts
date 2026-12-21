// Dữ liệu trả về từ bản lưu offline (P6-20) → thời điểm lưu (ms). WeakMap gắn vào chính object
// (QuizData…) nên không phải đổi kiểu dữ liệu của query; object bị thu gom thì dòng tự mất.
const copies = new WeakMap<object, number>();

export function markOfflineCopy(data: object, cachedAt: number): void {
  copies.set(data, cachedAt);
}

/** Object này lấy từ bản lưu offline? Trả thời điểm lưu (ms), không thì null. */
export function offlineCopyCachedAt(data: object | null | undefined): number | null {
  return data ? (copies.get(data) ?? null) : null;
}
