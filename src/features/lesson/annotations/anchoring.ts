import { ANNOTATION_LIMITS, type LessonAnchor } from '../../../api/annotations';

/*
  Neo tô sáng / ghi chú trong bài học (P6-14) bằng "text-quote selector": đoạn trích + vài chữ
  trước / sau + slug heading của mục chứa nó + vị trí trong mục. Bài học tự dàn trang lại (cỡ chữ,
  trang A4, sửa nội dung) nên không neo theo toạ độ hay đường dẫn DOM.

  Mọi so khớp làm trên chuỗi đã gộp khoảng trắng (chuỗi khoảng trắng / xuống dòng = một dấu cách):
  cùng nội dung nhưng khác cách xuống dòng (sửa Markdown, đổi bố cục) vẫn khớp. Neo lại theo thứ tự:
  1. đúng đoạn trích trong mục của heading; 2. đúng đoạn trích ở cả bài; 3. (đoạn dài) đầu + cuối
  đoạn trích còn nguyên dù giữa đã sửa. Nhiều chỗ khớp thì chọn theo chữ trước / sau, rồi theo vị
  trí cũ. Không thấy thì là "mồ côi": giao diện liệt kê trong bảng Ghi chú, không âm thầm bỏ.
*/

/** Số chữ ngữ cảnh lưu mỗi bên (giới hạn server: 64). */
export const CONTEXT_CHARS = 32;

/** Mục của bài theo heading: [start, end) trên chuỗi chữ gốc; slug null = phần trước heading đầu. */
export interface TextSection {
  slug: string | null;
  start: number;
  end: number;
}

export interface TextSpan {
  start: number;
  end: number;
}

interface Collapsed {
  text: string;
  /** map[i] = vị trí trong chuỗi gốc của ký tự thứ i trong chuỗi đã gộp. */
  map: number[];
}

const SPACE = /\s/;

/** Gộp mọi chuỗi khoảng trắng thành một dấu cách, giữ ánh xạ về chuỗi gốc. */
export function collapseSpace(raw: string): Collapsed {
  let text = '';
  const map: number[] = [];
  let lastSpace = false;
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i] ?? '';
    if (SPACE.test(c)) {
      if (!lastSpace) {
        text += ' ';
        map.push(i);
        lastSpace = true;
      }
      continue;
    }
    text += c;
    map.push(i);
    lastSpace = false;
  }
  return { text, map };
}

/** Chuẩn hoá một chuỗi rời (đoạn trích, ngữ cảnh) như chuỗi bài: gộp khoảng trắng. */
export function normalizeSpace(s: string): string {
  return collapseSpace(s).text;
}

/** Chỉ số đầu tiên trong chuỗi đã gộp có vị trí gốc ≥ pos. */
function toCollapsed(map: readonly number[], pos: number): number {
  let lo = 0;
  let hi = map.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if ((map[mid] ?? 0) < pos) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}

/** Độ dài phần đuôi chung của a và b. */
function commonSuffix(a: string, b: string): number {
  let n = 0;
  while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
  return n;
}

/** Độ dài phần đầu chung của a và b. */
function commonPrefix(a: string, b: string): number {
  let n = 0;
  while (n < a.length && n < b.length && a[n] === b[n]) n++;
  return n;
}

function occurrences(text: string, q: string, from: number, to: number, limit = 500): number[] {
  const out: number[] = [];
  if (!q) return out;
  let at = text.indexOf(q, from);
  while (at >= 0 && at + q.length <= to && out.length < limit) {
    out.push(at);
    at = text.indexOf(q, at + 1);
  }
  return out;
}

export interface AnchorIndex {
  /** Chuỗi gốc (để test / gỡ lỗi). */
  readonly text: string;
  /** Mục chứa vị trí `pos` (chuỗi gốc). */
  sectionAt(pos: number): TextSection | null;
  /**
   * Neo cho đoạn [start, end) của chuỗi gốc. null khi đoạn chỉ có khoảng trắng; `tooLong` khi đoạn
   * trích vượt giới hạn server (1000 ký tự sau khi gộp khoảng trắng).
   */
  describe(start: number, end: number): LessonAnchor | 'tooLong' | null;
  /** Vị trí hiện tại của neo trong chuỗi gốc, hoặc null (mồ côi). */
  locate(anchor: LessonAnchor): TextSpan | null;
}

/**
 * Dựng chỉ mục neo cho chữ của bài (`text`, nối mọi text node) và các mục theo heading (toạ độ
 * trên `text`, theo thứ tự). Dựng một lần cho mỗi lần DOM của bài đổi, dùng cho mọi ghi chú.
 */
export function createAnchorIndex(text: string, sections: readonly TextSection[]): AnchorIndex {
  const c = collapseSpace(text);
  const sorted = [...sections].sort((a, b) => a.start - b.start);
  const cSections = sorted.map((s) => ({
    slug: s.slug,
    start: toCollapsed(c.map, s.start),
    end: toCollapsed(c.map, s.end),
  }));

  const sectionAt = (pos: number): TextSection | null => {
    let found: TextSection | null = null;
    for (const s of sorted) {
      if (s.start <= pos) found = s;
      else break;
    }
    return found;
  };

  const cSectionFor = (slug: string | undefined) =>
    slug === undefined
      ? (cSections.find((s) => s.slug === null) ?? null)
      : (cSections.find((s) => s.slug === slug) ?? null);

  const toRaw = (cs: number, ce: number): TextSpan => ({
    start: c.map[cs] ?? text.length,
    end: ce > 0 ? (c.map[ce - 1] ?? text.length - 1) + 1 : 0,
  });

  return {
    text,
    sectionAt,
    describe(start, end) {
      let cs = toCollapsed(c.map, start);
      let ce = toCollapsed(c.map, end);
      while (cs < ce && c.text[cs] === ' ') cs++;
      while (ce > cs && c.text[ce - 1] === ' ') ce--;
      if (ce <= cs) return null;
      const quote = c.text.slice(cs, ce);
      if (quote.length > ANNOTATION_LIMITS.quote) return 'tooLong';
      const anchor: LessonAnchor = { quote };
      const rawStart = c.map[cs] ?? start;
      const section = sectionAt(rawStart);
      const sec = cSectionFor(section?.slug ?? undefined);
      // Ngữ cảnh không vượt ra ngoài mục: chữ của mục khác (heading kế, đoạn cuối mục trước) hay
      // đổi độc lập, làm điểm ngữ cảnh kém tin cậy.
      const from = Math.max(0, sec?.start ?? 0, cs - CONTEXT_CHARS);
      const to = Math.min(c.text.length, sec?.end ?? c.text.length, ce + CONTEXT_CHARS);
      const prefix = c.text.slice(Math.min(from, cs), cs);
      const suffix = c.text.slice(ce, Math.max(ce, to));
      if (prefix) anchor.prefix = prefix;
      if (suffix) anchor.suffix = suffix;
      if (section?.slug) anchor.heading = section.slug.slice(0, ANNOTATION_LIMITS.heading);
      anchor.offset = Math.max(0, cs - (sec?.start ?? 0));
      return anchor;
    },
    locate(anchor) {
      const quote = normalizeSpace(anchor.quote ?? '').trim();
      if (!quote) return null;
      const prefix = normalizeSpace(anchor.prefix ?? '');
      const suffix = normalizeSpace(anchor.suffix ?? '');
      const sec = cSectionFor(anchor.heading);
      const expected = (sec?.start ?? 0) + (anchor.offset ?? 0);

      const score = (s: number, e: number, inSection: boolean, lengthDiff = 0) =>
        commonSuffix(c.text.slice(Math.max(0, s - prefix.length), s), prefix) +
        commonPrefix(c.text.slice(e, e + suffix.length), suffix) +
        (inSection ? 0.5 : 0) -
        lengthDiff * 0.25 -
        // Gần vị trí cũ hơn thắng khi mọi thứ khác bằng nhau (phần lẻ, không lấn điểm ngữ cảnh).
        Math.min(0.49, Math.abs(s - expected) / 1e6);

      const pick = (cands: { s: number; e: number; score: number }[]) => {
        let best: { s: number; e: number; score: number } | null = null;
        for (const x of cands) if (!best || x.score > best.score) best = x;
        return best ? toRaw(best.s, best.e) : null;
      };

      const inSec = (s: number) => sec !== null && s >= sec.start && s < sec.end;

      // 1–2. Đúng đoạn trích: trong mục trước, không có thì cả bài.
      const scoped = sec ? occurrences(c.text, quote, sec.start, sec.end) : [];
      const exact = scoped.length > 0 ? scoped : occurrences(c.text, quote, 0, c.text.length);
      if (exact.length > 0) {
        return pick(
          exact.map((s) => ({
            s,
            e: s + quote.length,
            score: score(s, s + quote.length, inSec(s)),
          })),
        );
      }

      // 3. Đoạn đủ dài: đầu và cuối còn nguyên, giữa đã sửa (độ dài lệch vừa phải).
      if (quote.length < 16) return null;
      const k = Math.min(32, Math.floor(quote.length / 3));
      const head = quote.slice(0, k);
      const tail = quote.slice(-k);
      const maxLen = Math.ceil(quote.length * 1.5) + 32;
      const minLen = Math.floor(quote.length * 0.5);
      const cands: { s: number; e: number; score: number }[] = [];
      for (const h of occurrences(c.text, head, 0, c.text.length, 200)) {
        for (const tAt of occurrences(c.text, tail, h + k, Math.min(c.text.length, h + maxLen))) {
          const e = tAt + k;
          if (e - h < minLen) continue;
          cands.push({ s: h, e, score: score(h, e, inSec(h), Math.abs(e - h - quote.length) / 8) });
          break; // đuôi gần nhất sau đầu này
        }
      }
      return pick(cands);
    },
  };
}
