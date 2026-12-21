import { env } from '../../lib/env';

// Ảnh Markdown chỉ hiện được từ các nguồn CSP img-src cho phép (netlify.toml): chính trang, data:,
// blob:, API Supabase và Worker file (stvfiles). Ảnh `https://` của máy chủ khác bị CSP chặn và
// thành ảnh vỡ không lời giải thích, nên Markdown hiện thành liên kết mở tab mới thay vì <img>.

/** = FILES_BASE_URL (api/files.ts); test kiểm khớp. Đổi tên miền file thì sửa cả CSP. */
export const FILES_IMAGE_ORIGIN = 'https://stvfiles.daongochuy.qzz.io';

function originOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/** URL ảnh (đã qua bộ lọc của Markdown) có nằm trong nguồn CSP cho phép không. */
export function isAllowedImageUrl(url: string): boolean {
  if (/^(data|blob):/i.test(url)) return true;
  if (url.startsWith('/') && !url.startsWith('//')) return true;
  const origin = originOf(url);
  if (origin === null) return false;
  const allowed = [
    typeof window === 'undefined' ? null : window.location.origin,
    FILES_IMAGE_ORIGIN,
    originOf(env.VITE_SUPABASE_URL),
  ];
  return allowed.includes(origin);
}
