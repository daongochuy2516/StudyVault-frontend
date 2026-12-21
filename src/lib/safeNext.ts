// Trang xác thực: quay lại đó sau khi đăng nhập sẽ thành vòng lặp (login → login).
const AUTH_PATHS = ['/login', '/signup', '/reset-password', '/forgot-password', '/welcome'];

// Gốc giả chỉ để URL parser chuẩn hoá đường dẫn; kết quả mang gốc khác nghĩa là đã thoát ra host khác.
const PROBE_ORIGIN = 'https://studyvault.invalid';

/** Giải mã lặp (tối đa vài lần) để bắt kiểu mã hoá kép như %252f%252f. Lỗi mã hoá trả null. */
function fullyDecode(value: string): string | null {
  let current = value;
  for (let i = 0; i < 5; i++) {
    let next: string;
    try {
      next = decodeURIComponent(current);
    } catch {
      return null;
    }
    if (next === current) return current;
    current = next;
  }
  // Còn mã hoá sau 5 lần: cố tình né kiểm tra.
  return null;
}

function isSafeShape(path: string): boolean {
  if (!path.startsWith('/')) return false;
  // '//evil' và '/\evil' trình duyệt hiểu là host khác; '\' ở đâu cũng có thể bị đổi thành '/'.
  if (path.startsWith('//') || path.includes('\\')) return false;
  // Ký tự điều khiển (tab, xuống dòng) bị trình duyệt lặng lẽ bỏ đi, làm lộ ra '//' ẩn bên trong.
  for (let i = 0; i < path.length; i++) {
    const code = path.charCodeAt(i);
    if (code < 0x20 || code === 0x7f) return false;
  }
  return true;
}

function pathnameOf(path: string): string | null {
  try {
    const url = new URL(path, PROBE_ORIGIN);
    return url.origin === PROBE_ORIGIN ? url.pathname : null;
  } catch {
    return null;
  }
}

function isAuthPath(pathname: string): boolean {
  const p = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  return AUTH_PATHS.some((auth) => p === auth || p.startsWith(`${auth}/`));
}

/**
 * Lọc tham số `?next=` trước khi điều hướng: chỉ nhận đường dẫn trong app bắt đầu bằng đúng
 * một '/'. Mọi thứ khác (URL tuyệt đối, '//host', javascript:, bản mã hoá của chúng, trang
 * đăng nhập/đăng ký) trả về fallback để không thành open redirect.
 */
export function safeNext(raw: string | null | undefined, fallback = '/'): string {
  if (!raw) return fallback;
  const decoded = fullyDecode(raw);
  if (decoded === null) return fallback;
  // Kiểm cả bản gốc lẫn bản giải mã: router có thể giải mã thêm một lần nữa trước khi dùng.
  if (!isSafeShape(raw) || !isSafeShape(decoded)) return fallback;

  const rawPath = pathnameOf(raw);
  const decodedPath = pathnameOf(decoded);
  if (rawPath === null || decodedPath === null) return fallback;
  if (isAuthPath(rawPath) || isAuthPath(decodedPath)) return fallback;
  return raw;
}
