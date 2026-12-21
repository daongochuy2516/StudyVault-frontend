/**
 * Chỉ nhận URL http(s). Dữ liệu đã được save_link_item kiểm, nhưng đây là href của thẻ <a>:
 * chặn lại một lần nữa để `javascript:` lỡ lọt vào DB cũng không chạy được.
 */
export function safeHttpUrl(raw: string | null | undefined): URL | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
}
