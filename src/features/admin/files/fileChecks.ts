import type { ItemFileDuplicate } from '../../../api/itemFiles';

/*
  Kiểm file trước khi upload cho mục PDF (P4-11) / HTML (P4-15), phía trình duyệt. Loại + cỡ
  kiểm bằng validateItemFile (src/api/itemFiles.ts, khớp trigger 009); ở đây là các cảnh báo
  không chặn: tham chiếu file ngoài tương đối trong HTML, bảng mã không phải UTF-8, file trùng.
*/

/** Tối đa bao nhiêu tham chiếu tương đối liệt kê trong cảnh báo. */
export const MAX_RELATIVE_REFS = 8;

// Thuộc tính trỏ tới file: src / href / poster / data / srcset; và url(...) trong CSS.
const ATTR_RE = /\s(src|href|poster|data|srcset)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/gi;
const CSS_URL_RE = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s]+))\s*\)/gi;
const IMPORT_RE = /@import\s+(?:"([^"]*)"|'([^']*)')/gi;
// Giá trị không trỏ tới file cùng thư mục: URL tuyệt đối, //host, data:, blob:, mailto:, tel:,
// javascript:, about:, neo #, chuỗi rỗng, biểu thức template ({{…}}, ${…}).
const NOT_RELATIVE_RE = /^(?:[a-z][a-z0-9+.-]*:|\/\/|#|\{\{|\$\{)/i;
// Script / style nội tuyến và chú thích: bỏ trước khi quét thuộc tính (chuỗi "src=" trong JS không
// phải là tham chiếu file của trang).
const SCRIPT_BODY_RE = /(<script\b[^>]*>)[\s\S]*?(<\/script\s*>)/gi;
const COMMENT_RE = /<!--[\s\S]*?-->/g;

function isRelative(value: string): boolean {
  const v = value.trim();
  if (!v) return false;
  return !NOT_RELATIVE_RE.test(v);
}

/**
 * Các tham chiếu tương đối (`src="x.js"`, `href="style.css"`, `url(bg.png)`…) trong trang HTML.
 * Trang chạy trong iframe sandbox từ srcdoc / origin riêng nên những file đó không tải được.
 * Trả danh sách không trùng, theo thứ tự gặp.
 */
export function findRelativeRefs(html: string, limit = MAX_RELATIVE_REFS): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  const push = (raw: string | undefined) => {
    if (raw === undefined) return;
    const value = raw.trim();
    if (!isRelative(value) || seen.has(value)) return;
    seen.add(value);
    out.push(value);
  };
  const markup = html.replace(COMMENT_RE, '').replace(SCRIPT_BODY_RE, '$1$2');
  for (const m of markup.matchAll(ATTR_RE)) {
    const attr = (m[1] ?? '').toLowerCase();
    const value = m[2] ?? m[3] ?? m[4];
    if (attr === 'srcset') {
      // "a.png 1x, b.png 2x": mỗi phần tử lấy URL trước khoảng trắng.
      for (const part of (value ?? '').split(',')) push(part.trim().split(/\s+/)[0]);
    } else push(value);
    if (out.length >= limit) return out;
  }
  for (const re of [CSS_URL_RE, IMPORT_RE]) {
    for (const m of markup.matchAll(re)) {
      push(m[1] ?? m[2] ?? m[3]);
      if (out.length >= limit) return out;
    }
  }
  return out;
}

const META_CHARSET_RE = /<meta\s[^>]*charset\s*=\s*["']?\s*([A-Za-z0-9_.:-]+)/i;

/** Bảng mã khai báo trong `<meta charset>` / `content="…; charset=…"`, viết thường; null = không khai. */
export function declaredCharset(html: string): string | null {
  const m = META_CHARSET_RE.exec(html.slice(0, 4096));
  return m?.[1] ? m[1].toLowerCase() : null;
}

/** Trang khai bảng mã khác UTF-8: trình xem đọc mọi trang là UTF-8 nên chữ có thể lỗi. */
export function isNonUtf8(html: string): boolean {
  const cs = declaredCharset(html);
  return cs !== null && cs !== 'utf-8' && cs !== 'utf8';
}

/** File trùng nội dung đã có trong cùng không gian (trừ chính mục đang sửa). */
export function sameSpaceDuplicates(
  duplicates: readonly ItemFileDuplicate[] | undefined,
  spaceId: string,
  itemId: string | null,
): ItemFileDuplicate[] {
  return (duplicates ?? []).filter((d) => d.space_id === spaceId && d.item_id !== itemId);
}

/** Đọc file thành chữ (UTF-8). */
export function readFileText(file: Blob): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('read_failed'));
    reader.readAsText(file);
  });
}

/**
 * Số trang PDF đếm bằng pdf.js (chunk lười, cùng bộ tải của trình xem). null = không đọc được
 * (PDF có mật khẩu, hỏng…): vẫn cho upload, chỉ không ghi page_count.
 */
export async function countPdfPages(file: Blob): Promise<number | null> {
  if (typeof URL.createObjectURL !== 'function') return null;
  const url = URL.createObjectURL(file);
  try {
    const { loadPdf } = await import('../../../components/pdf/pdfjs');
    const handle = loadPdf(url);
    try {
      const doc = await handle.promise;
      const n = doc.numPages;
      return Number.isInteger(n) && n >= 1 && n <= 100_000 ? n : null;
    } finally {
      handle.destroy();
    }
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
