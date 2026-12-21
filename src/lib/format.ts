// Tạo Intl.NumberFormat tốn kém, dùng lại một bản cho mọi lần gọi (danh sách dài gọi liên tục).
const countFormat = new Intl.NumberFormat('vi-VN');
const sizeFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 1 });

const BYTE_UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

// Dùng Intl thay date-fns: đủ cho ba kiểu hiển thị ở đây, không thêm vào bundle của người học.
const dateFormat = new Intl.DateTimeFormat('vi-VN', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
});
const timeFormat = new Intl.DateTimeFormat('vi-VN', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
});
const relativeFormat = new Intl.RelativeTimeFormat('vi', { numeric: 'always' });

// Chỉ nhận chuỗi ISO (ngày, hoặc ngày + giờ). Chuỗi chỉ có ngày hiểu theo giờ địa phương, như parseISO.
const ISO =
  /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}(?::?\d{2})?)?)?$/;

function toDate(iso: string): Date | null {
  if (!ISO.test(iso)) return null;
  const date = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** "2026-12-21T08:00:00Z" → "21/12/2026" (giờ máy người xem). Chuỗi hỏng → "". */
export function formatDate(iso: string): string {
  const date = toDate(iso);
  return date ? dateFormat.format(date) : '';
}

/** Date → "08:05" (24 giờ, giờ máy người xem). */
export function formatTime(date: Date): string {
  return timeFormat.format(date);
}

const RELATIVE_STEPS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['second', 60],
  ['minute', 60],
  ['hour', 24],
  ['day', 30],
  ['month', 12],
  ['year', Number.POSITIVE_INFINITY],
];

/** "5 phút trước", "3 giờ trước", "sau 3 ngày nữa". `now` để test được mà không giả lập đồng hồ. */
export function formatRelative(iso: string, now: Date = new Date()): string {
  const date = toDate(iso);
  if (!date) return '';
  let value = (date.getTime() - now.getTime()) / 1000;
  for (const [unit, size] of RELATIVE_STEPS) {
    if (Math.abs(value) < size) return relativeFormat.format(Math.round(value), unit);
    value /= size;
  }
  return '';
}

/** 1258291 → "1,2 MB" (cơ số 1024, dấu phẩy thập phân kiểu Việt). */
export function formatBytes(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  let value = n;
  let unit = 0;
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024;
    unit++;
  }
  // Byte lẻ không có phần thập phân có nghĩa.
  const shown = unit === 0 ? Math.round(value) : value;
  return `${sizeFormat.format(shown)} ${BYTE_UNITS[unit]}`;
}

/** 1234567 → "1.234.567". */
export function formatCount(n: number): string {
  return countFormat.format(n);
}
