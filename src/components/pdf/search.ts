import { highlight } from '../../lib/text';

/*
  Tìm chữ trong PDF (P4-12): ghép các mục chữ của từng trang (getTextContent) thành một chuỗi,
  giữ bảng vị trí mục ↔ khoảng ký tự để tô sáng đúng chỗ. So khớp không dấu, không phân biệt
  hoa thường (dùng `highlight` của lib/text, cùng cách với ô tìm của quiz).
*/

export interface TextItemLike {
  str?: string;
  hasEOL?: boolean;
  /** Ma trận [a, b, c, d, e, f] của pdf.js: (e, f) là gốc đường chân chữ. */
  transform?: number[];
  width?: number;
  height?: number;
}

export interface TextSpan {
  start: number;
  end: number;
  item: number;
}

export interface PageText {
  text: string;
  spans: TextSpan[];
}

/** Ghép chữ của một trang; mục có hasEOL thêm một dấu cách để từ ở hai dòng không dính nhau. */
export function buildPageText(items: readonly TextItemLike[]): PageText {
  let text = '';
  const spans: TextSpan[] = [];
  items.forEach((item, index) => {
    const str = typeof item.str === 'string' ? item.str : '';
    if (str) {
      spans.push({ start: text.length, end: text.length + str.length, item: index });
      text += str;
    }
    if (item.hasEOL) text += ' ';
  });
  return { text, spans };
}

export interface SearchMatch {
  /** Chỉ số trang, đếm từ 0. */
  page: number;
  start: number;
  end: number;
}

export const MAX_MATCHES = 5000;

/** Mọi chỗ khớp theo thứ tự trang. Trang chưa lập chỉ mục (undefined) bị bỏ qua. */
export function findMatches(
  pages: ReadonlyArray<PageText | undefined>,
  query: string,
): SearchMatch[] {
  const q = query.trim();
  if (q === '') return [];
  const out: SearchMatch[] = [];
  for (let page = 0; page < pages.length; page++) {
    const pt = pages[page];
    if (!pt || pt.text === '') continue;
    let pos = 0;
    for (const seg of highlight(pt.text, q)) {
      if (seg.match) {
        out.push({ page, start: pos, end: pos + seg.text.length });
        if (out.length >= MAX_MATCHES) return out;
      }
      pos += seg.text.length;
    }
  }
  return out;
}

export interface ItemPart {
  item: number;
  /** Khoảng ký tự bên trong `str` của mục. */
  from: number;
  to: number;
}

/** Tách một chỗ khớp thành các phần theo từng mục chữ (chỗ khớp có thể vắt qua nhiều mục). */
export function matchParts(
  pageText: PageText,
  match: Pick<SearchMatch, 'start' | 'end'>,
): ItemPart[] {
  const parts: ItemPart[] = [];
  for (const span of pageText.spans) {
    if (span.end <= match.start) continue;
    if (span.start >= match.end) break;
    parts.push({
      item: span.item,
      from: Math.max(match.start, span.start) - span.start,
      to: Math.min(match.end, span.end) - span.start,
    });
  }
  return parts;
}

/** Hình chữ nhật trong toạ độ PDF [x1, y1, x2, y2] của phần [from, to) của một mục chữ. */
export function itemPartRect(
  item: TextItemLike,
  from: number,
  to: number,
): [number, number, number, number] | null {
  const t = item.transform;
  const len = item.str?.length ?? 0;
  if (!t || t.length < 6 || len === 0) return null;
  const [a = 0, b = 0, c = 0, d = 0, e = 0, f = 0] = t;
  const width = item.width ?? 0;
  const fontHeight = item.height || Math.hypot(c, d) || Math.hypot(a, b);
  // Bỏ qua chữ xoay: tô theo trục ngang là đủ cho tài liệu học.
  const x1 = e + (width * from) / len;
  const x2 = e + (width * to) / len;
  return [x1, f - fontHeight * 0.25, x2, f + fontHeight * 0.95];
}

export interface CssRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** Đổi hình chữ nhật PDF sang px CSS bằng ma trận viewport [a, b, c, d, e, f] của pdf.js. */
export function toViewportRect(transform: readonly number[], rect: readonly number[]): CssRect {
  const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = transform;
  const apply = (x: number, y: number) => [a * x + c * y + e, b * x + d * y + f] as const;
  const [x1 = 0, y1 = 0, x2 = 0, y2 = 0] = rect;
  const p1 = apply(x1, y1);
  const p2 = apply(x2, y2);
  const left = Math.min(p1[0], p2[0]);
  const top = Math.min(p1[1], p2[1]);
  return { left, top, width: Math.abs(p2[0] - p1[0]), height: Math.abs(p2[1] - p1[1]) };
}

/** Chỉ số chỗ khớp đầu tiên ở trang `page` (từ 0) trở đi; không có thì quay về chỗ đầu tài liệu. */
export function firstMatchFrom(matches: readonly SearchMatch[], page: number): number {
  const i = matches.findIndex((m) => m.page >= page);
  return i === -1 ? 0 : i;
}
