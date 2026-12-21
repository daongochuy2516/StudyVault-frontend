// Tiện ích nhỏ của phần làm quiz (không phụ thuộc React).

/** 75 → "01:15"; 3725 → "1:02:05". */
export function formatDuration(totalSec: number): string {
  const sec = Math.max(0, Math.floor(Number.isFinite(totalSec) ? totalSec : 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const mm = String(m).padStart(2, '0');
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

// Ký tự có thể mang nghĩa Markdown / KaTeX. Chuỗi không có ký tự nào trong số này thì render
// thẳng thành chữ, khỏi dựng cây Markdown: kho 1149 câu × 4 phương án nhẹ đi rất nhiều.
const MARKDOWN_HINT =
  /[\\`*_~[\]<>$&\n]|^\s*(?:[-+#>]|\d+[.)])(?:\s|$)|^\s{4}|https?:|www\.|^\s*[-=]{3,}/i;

export function isPlainText(md: string): boolean {
  return !MARKDOWN_HINT.test(md);
}

/** Chuỗi ô nhập → số nguyên dương hoặc null (trống / không hợp lệ). */
export function parsePositiveInt(value: string): number | null {
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return null;
  const n = Number(trimmed);
  return Number.isSafeInteger(n) && n >= 1 ? n : null;
}

/** Phần tử đang gõ chữ: phím tắt của quiz phải nhường. */
export function isTypingTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  if (target.isContentEditable) return true;
  const tag = target.tagName;
  if (tag === 'TEXTAREA' || tag === 'SELECT') return true;
  if (tag !== 'INPUT') return false;
  const type = (target as HTMLInputElement).type;
  return !['checkbox', 'radio', 'button', 'submit', 'reset', 'range', 'color', 'file'].includes(
    type,
  );
}

/** Đang có hộp thoại mở (Modal): phím tắt của màn phía sau không được chạy. */
export function isDialogOpen(): boolean {
  return document.querySelector('[role="dialog"][aria-modal="true"]') !== null;
}

/** Ngày theo giờ máy người dùng, dạng YYYY-MM-DD (tên file sao lưu; toISOString là ngày UTC). */
export function localDateStamp(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Tải một chuỗi thành file (sao lưu JSON). Môi trường không có Blob URL thì trả false. */
export function downloadText(filename: string, text: string, type = 'application/json'): boolean {
  if (typeof URL.createObjectURL !== 'function') return false;
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
  return true;
}
