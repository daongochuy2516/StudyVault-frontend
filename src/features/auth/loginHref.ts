import { safeNext } from '../../lib/safeNext';

/**
 * Link "Đăng nhập" từ trang hiện tại: gắn ?next= để đăng nhập xong quay về đúng chỗ.
 * Đang ở /login hoặc /signup thì giữ nguyên ?next= cũ thay vì lồng next vào next (vòng lặp).
 */
export function loginHref(pathname: string, search: string): string {
  const path = pathname.toLowerCase().replace(/\/+$/, '');
  if (path === '/login' || path === '/signup') {
    const next = new URLSearchParams(search).get('next');
    return withNext('/login', next);
  }
  if (pathname === '/' && !search) return '/login';
  return withNext('/login', pathname + search);
}

/** Gắn ?next= (đã lọc qua safeNext) vào một đường dẫn; next không an toàn hoặc là '/' thì bỏ. */
export function withNext(base: string, next: string | null): string {
  if (!next) return base;
  const safe = safeNext(next, '');
  if (!safe || safe === '/') return base;
  return `${base}?next=${encodeURIComponent(safe)}`;
}

/** Mã mời chỉ gồm A–Z và 2–7 (12 ký tự): bỏ khoảng trắng, gạch ngang, chuyển chữ hoa. */
export function normalizeInviteCode(raw: string): string {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export const INVITE_CODE_LENGTH = 12;

/** Kiểm email đủ dùng ở giao diện (máy chủ kiểm lại); tránh gửi đi những chuỗi rõ ràng sai. */
export function isEmailLike(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}
