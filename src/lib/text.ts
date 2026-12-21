/** Bỏ dấu tiếng Việt (cả đ/Đ), dùng cho tìm kiếm không dấu và slug. */
export function removeDiacritics(input: string): string {
  return input.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
}

/** Bỏ dấu (đ/Đ → d/D), gộp khoảng trắng, bỏ khoảng trắng đầu/cuối. Giữ hoa/thường. */
export function fold(input: string): string {
  return removeDiacritics(input).replace(/\s+/g, ' ').trim();
}

/** Chuẩn hoá để so khớp: bỏ dấu, chữ thường, gộp khoảng trắng. */
export function normalizeForSearch(input: string): string {
  return fold(input).toLowerCase();
}

/** "Triết học Mác – Lênin (K1)" → "triet-hoc-mac-lenin-k1". */
export function slugify(input: string, maxLength = 80): string {
  return removeDiacritics(input)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '');
}

// ---- Tô sáng từ khớp (không dấu) ---------------------------------------------------------

export interface HighlightSegment {
  text: string;
  match: boolean;
}

/** Gấp một ký tự (code point) về dạng so khớp: chữ thường, không dấu. Có thể ra chuỗi rỗng (dấu rời NFD). */
function foldChar(c: string): string {
  if (c === 'đ' || c === 'Đ') return 'd';
  return c.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
}

/**
 * Chuỗi đã gấp + bảng `map[i]` = vị trí (UTF-16) trong chuỗi gốc của ký tự gấp thứ i;
 * `map[f.length]` = độ dài chuỗi gốc. Khoảng trắng liên tiếp gộp thành một dấu cách.
 */
function foldWithMap(input: string): { f: string; map: number[] } {
  let f = '';
  const map: number[] = [];
  let i = 0;
  let prevSpace = false;
  for (const c of input) {
    if (/\s/u.test(c)) {
      if (!prevSpace) {
        f += ' ';
        map.push(i);
      }
      prevSpace = true;
    } else {
      const fc = foldChar(c);
      for (let j = 0; j < fc.length; j++) {
        f += fc[j];
        map.push(i);
      }
      if (fc.length > 0) prevSpace = false;
    }
    i += c.length;
  }
  map.push(i);
  return { f, map };
}

/**
 * Tách `text` thành các đoạn khớp / không khớp với `query`, so khớp không dấu, không phân biệt hoa thường
 * ("vat chat" khớp "Vật chất", cả khi chuỗi gốc là NFD). Đoạn trả về là chuỗi con của `text` gốc;
 * nối lại đúng bằng `text`.
 */
export function highlight(text: string, query: string): HighlightSegment[] {
  if (text === '') return [];
  const q = foldWithMap(query).f.trim();
  if (q === '') return [{ text, match: false }];
  const { f, map } = foldWithMap(text);
  const segments: HighlightSegment[] = [];
  let last = 0;
  let from = 0;
  for (let idx = f.indexOf(q, from); idx !== -1; idx = f.indexOf(q, from)) {
    const start = map[idx] ?? text.length;
    const end = map[idx + q.length] ?? text.length;
    if (start > last) segments.push({ text: text.slice(last, start), match: false });
    if (end > start) segments.push({ text: text.slice(start, end), match: true });
    last = end;
    from = idx + q.length;
  }
  if (last < text.length) segments.push({ text: text.slice(last), match: false });
  return segments;
}
