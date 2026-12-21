import { z } from 'zod';
import { EMAIL_LINK_TYPES, type EmailLinkType } from '../../api/auth';

/** Tham số của link trong thư: /auth/confirm?token_hash=…&type=…&email=…&next=… (10 §4b, D-58). */
export interface ConfirmParams {
  tokenHash: string;
  type: EmailLinkType;
  /**
   * Email đích ghi trên link (mẫu thư `{{ .Email }}`, admin-users ghi email người được mời). Hiện
   * trước khi bấm; sau verifyOtp phải khớp email của tài khoản vừa đăng nhập, lệch thì đăng xuất.
   */
  email: string;
  /** Trang muốn về sau khi đăng nhập (đã kiểm: đường dẫn trong app, cùng origin), hoặc null. */
  next: string | null;
}

export const CONFIRM_PATH = '/auth/confirm';
/** Khoá trong history state: giữ link sau khi xoá khỏi thanh địa chỉ, tải lại trang vẫn còn. */
export const CONFIRM_STATE_KEY = 'svConfirm';

/** token_hash của GoTrue: chuỗi hex (sha224) hoặc `pkce_…`. Chặn chuỗi lạ trước khi gửi đi. */
const TOKEN_HASH = /^[A-Za-z0-9_-]{6,256}$/;
const TYPES = new Set<string>(EMAIL_LINK_TYPES);
/** Đủ để hiện và so sánh, không thay kiểm tra của GoTrue: một `@`, không khoảng trắng. */
const EMAIL = /^[^\s@]+@[^\s@]+$/;

function hasControlChar(value: string): boolean {
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return true;
  }
  return false;
}

/**
 * Trang về sau khi xác nhận, chỉ nhận đường dẫn trong chính app: `/…` (không `//`, không `\`) hoặc
 * URL tuyệt đối cùng origin (mẫu thư gửi `{{ .RedirectTo }}`). Trả về đường dẫn tương đối
 * (pathname + search + hash); khác origin, scheme lạ, ký tự điều khiển, vòng lại /auth/confirm →
 * null. Chống open redirect: link do người khác gửi không đưa người dùng ra trang ngoài.
 */
export function safeNext(raw: unknown, origin: string): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (!value || value.length > 1000 || hasControlChar(value) || value.includes('\\')) return null;
  if (value.startsWith('/')) {
    if (value.startsWith('//')) return null;
  } else if (!/^https?:\/\//i.test(value)) {
    return null;
  }
  let url: URL;
  try {
    url = new URL(value, origin);
  } catch {
    return null;
  }
  if (url.origin !== origin) return null;
  // `/..//evil.com`, `/%2e%2e//evil.com`… cùng origin nhưng chuẩn hoá ra pathname `//evil.com`:
  // trả về như vậy là URL tương đối theo giao thức (protocol-relative), trỏ ra ngoài.
  if (url.pathname.startsWith('//')) return null;
  if (url.pathname === CONFIRM_PATH || url.pathname.startsWith(`${CONFIRM_PATH}/`)) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}

/** Email đích trên link: chuỗi có dạng email, ≤ 320 ký tự, không ký tự điều khiển; sai → null. */
export function safeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const value = raw.trim();
  if (value.length > 320 || hasControlChar(value) || !EMAIL.test(value)) return null;
  return value;
}

/** So email không phân biệt hoa thường (GoTrue lưu email chữ thường). */
export function sameEmail(a: string | null | undefined, b: string | null | undefined): boolean {
  return Boolean(a && b && a.trim().toLowerCase() === b.trim().toLowerCase());
}

function build(
  tokenHash: unknown,
  type: unknown,
  email: unknown,
  next: unknown,
  origin: string,
): ConfirmParams | null {
  if (typeof tokenHash !== 'string' || !TOKEN_HASH.test(tokenHash)) return null;
  if (typeof type !== 'string' || !TYPES.has(type)) return null;
  // Thiếu email = không hiện được email đích trước khi bấm: không nhận link (10 §4b).
  const target = safeEmail(email);
  if (!target) return null;
  return { tokenHash, type: type as EmailLinkType, email: target, next: safeNext(next, origin) };
}

/** Đọc link từ query string. Thiếu / sai dạng → null (trang báo "liên kết không dùng được"). */
export function parseConfirmParams(search: string, origin: string): ConfirmParams | null {
  const params = new URLSearchParams(search);
  return build(
    params.get('token_hash'),
    params.get('type'),
    params.get('email'),
    params.get('next'),
    origin,
  );
}

const stateSchema = z.object({
  [CONFIRM_STATE_KEY]: z.object({
    tokenHash: z.string(),
    type: z.string(),
    email: z.string(),
    next: z.string().nullable(),
  }),
});

/** Đọc lại link từ history state (sau khi đã xoá khỏi URL, hoặc tải lại trang). Kiểm lại như URL. */
export function confirmFromState(state: unknown, origin: string): ConfirmParams | null {
  const parsed = stateSchema.safeParse(state);
  if (!parsed.success) return null;
  const v = parsed.data[CONFIRM_STATE_KEY];
  return build(v.tokenHash, v.type, v.email, v.next, origin);
}

/**
 * Trang chuyển tới sau khi verifyOtp thành công:
 * - recovery: người được mời chưa đặt mật khẩu (`sv_welcome`, admin-users dùng link recovery) →
 *   /welcome, còn lại → /reset-password;
 * - invite → /welcome; email_change → /account;
 * - magiclink / signup / email → `next` (đã kiểm) hoặc trang chủ.
 */
export function confirmDestination(
  type: EmailLinkType,
  result: { pendingWelcome: boolean },
  next: string | null,
): string {
  switch (type) {
    case 'recovery':
      return result.pendingWelcome ? '/welcome' : '/reset-password';
    case 'invite':
      return '/welcome';
    case 'email_change':
      return '/account';
    default:
      return next ?? '/';
  }
}
