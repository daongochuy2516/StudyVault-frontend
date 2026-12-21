// Bỏ ký tự dễ nhìn nhầm (0/O, 1/l/I) vì admin thường đọc mật khẩu tạm cho người dùng qua chat / điện thoại.
const LOWER = 'abcdefghijkmnopqrstuvwxyz';
const UPPER = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
const DIGITS = '23456789';
const ALL = LOWER + UPPER + DIGITS;

export const MIN_PASSWORD = 8;
export const MAX_PASSWORD = 72;
export const GENERATED_LENGTH = 16;

/** Số nguyên ngẫu nhiên đều trong [0, n). Loại bỏ mẫu vượt ngưỡng để không lệch phân bố như `byte % n`. */
function randomIndex(n: number): number {
  const limit = Math.floor(256 / n) * n;
  const buf = new Uint8Array(1);
  for (;;) {
    crypto.getRandomValues(buf);
    const b = buf[0] ?? 0;
    if (b < limit) return b % n;
  }
}

function pick(chars: string): string {
  return chars.charAt(randomIndex(chars.length));
}

/**
 * Mật khẩu tạm ngẫu nhiên (crypto.getRandomValues), luôn có chữ thường, chữ hoa và số.
 * Độ dài tối thiểu 12 theo yêu cầu P1-07.
 */
export function generatePassword(length = GENERATED_LENGTH): string {
  const n = Math.min(MAX_PASSWORD, Math.max(12, Math.floor(length)));
  const chars = [pick(LOWER), pick(UPPER), pick(DIGITS)];
  while (chars.length < n) chars.push(pick(ALL));
  // Fisher–Yates để 3 ký tự bắt buộc không luôn nằm đầu chuỗi.
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    const tmp = chars[i] as string;
    chars[i] = chars[j] as string;
    chars[j] = tmp;
  }
  return chars.join('');
}

/** Lỗi phía client trước khi gửi (Edge Function kiểm lại 8–72 ký tự). */
export function passwordProblem(value: string): 'short' | 'long' | null {
  if (value.length < MIN_PASSWORD) return 'short';
  if (value.length > MAX_PASSWORD) return 'long';
  return null;
}

// Giữ đường import cũ cho các màn đang dùng.
export { copyText } from '../../../lib/clipboard';
