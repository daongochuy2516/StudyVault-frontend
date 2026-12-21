import type { SearchHit } from '../../api/search';
import { createSlugger, headingText } from '../../formats/svlf';
import { headingId } from '../../lib/slug';
import { normalizeForSearch } from '../../lib/text';

/**
 * Slug của heading thứ (n + 1) có cùng chữ `raw` (Markdown thô, server trả `heading` + `heading_n`).
 * Cùng slugger với trình đọc bài học (formats/svlf): heading trùng chữ được đánh số -1, -2 như
 * listHeadings. Heading khác chữ nhưng trùng slug đứng trước thì có thể lệch số (hiếm): link vẫn
 * mở đúng bài, chỉ neo về heading cùng tên.
 */
export function headingSlug(raw: string, n = 0): string {
  const slug = createSlugger();
  const text = headingText(raw);
  let out = slug(text);
  for (let i = 0; i < n; i++) out = slug(text);
  return out;
}

/** Chữ đưa sang ô tìm của Kho đáp án: cả câu tìm nếu đề chứa nguyên cụm đó, không thì số câu. */
export function bankQuery(hit: SearchHit, q: string): string {
  const needle = normalizeForSearch(q);
  const plain = needle !== '' && !/["]|(^|\s)-|\sor\s/.test(needle);
  if (plain && normalizeForSearch(hit.excerpt).includes(needle)) return q.trim();
  return hit.number === null ? q.trim() : String(hit.number);
}

const enc = encodeURIComponent;

/** Đường dẫn trong app của một kết quả. */
export function hitHref(hit: SearchHit, q: string): string {
  const space = `/s/${enc(hit.space_slug)}`;
  if (hit.kind === 'space' || hit.item_slug === null) return space;
  const item = `${space}/${enc(hit.item_slug)}`;
  if (hit.kind === 'question') {
    const params = new URLSearchParams({ view: 'bank', q: bankQuery(hit, q) });
    return `${item}?${params.toString()}`;
  }
  if (hit.kind === 'lesson' && hit.heading) {
    return `${item}#${enc(headingId(headingSlug(hit.heading, hit.heading_n)))}`;
  }
  return item;
}
