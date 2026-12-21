/*
  Chế độ xem trang A4 (P6-13): cắt thân bài SVLF thành các tờ ở dòng `<!-- pagebreak -->`.

  - Cắt ở NGUỒN Markdown (không đụng Markdown.tsx): mỗi tờ là một lần render Markdown riêng.
    Dòng ngắt trang nằm trong khối code (``` / ~~~) thì không cắt (Markdown cũng hiện nó như chữ).
  - Id heading phải giữ nguyên như khi xem liền (mục lục `toc`, neo #h-…, dấu trang, vị trí đọc):
    slug do svlf.listHeadings đánh số trùng lặp theo CẢ bài ("vi-du", "vi-du-1"…), còn mỗi tờ tự
    đánh số lại từ đầu. headingRenames so heading của tờ với heading của cả bài (cùng thứ tự, theo
    số dòng) và trả các id cần đổi; PagedLessonView sửa id trong DOM sau khi tờ render.
  - Định nghĩa dùng chung cả bài (link tham chiếu `[nhãn]: url`, chú thích `[^1]: …`) có thể nằm ở
    tờ khác chỗ dùng: withDefinitions chép mọi định nghĩa của bài vào cuối nguồn từng tờ, để
    `[chữ][nhãn]` và `[^1]` vẫn là link / chú thích như khi xem liền. Chú thích hiện ở cuối tờ
    dùng nó, đánh số lại từ 1 mỗi tờ (như sách in); id chú thích trùng giữa các tờ được
    PagedLessonView đặt tiền tố theo tờ (sheetIdPrefix).
  - Tờ cao hơn khổ A4 thì dài ra (không tự chia trang theo chiều cao, xem 09-ui-ux).
*/

/** Dòng ngắt trang (giống PAGEBREAK của components/markdown/rehype.ts, thụt ≤ 3 dấu cách). */
export const PAGEBREAK_LINE = /^ {0,3}<!--\s*pagebreak\s*-->\s*$/i;

const FENCE_OPEN = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const FENCE_CLOSE = /^ {0,3}(`{3,}|~{3,})\s*$/;

/** Khổ A4 ở 96 dpi (px CSS) và lề 15 mm. */
export const A4 = { width: 794, height: 1123, margin: 57 } as const;

export interface LessonPage {
  /** Nguồn Markdown của tờ (không gồm dòng ngắt trang). */
  source: string;
  /** Dòng đầu (từ 0) của tờ trong thân bài. */
  startLine: number;
  /** Dòng ngay sau tờ (không gồm). */
  endLine: number;
}

/**
 * Dòng nào thuộc khối code fence (kể cả dòng mở / đóng), và fence có bị bỏ ngỏ tới cuối bài không.
 */
function scanFences(lines: readonly string[]): { inFence: boolean[]; openAtEnd: boolean } {
  const inFence: boolean[] = [];
  let fence: { ch: string; len: number } | null = null;
  for (const line of lines) {
    if (fence) {
      inFence.push(true);
      const close = FENCE_CLOSE.exec(line);
      const mark = close?.[1];
      if (mark && mark[0] === fence.ch && mark.length >= fence.len) fence = null;
      continue;
    }
    const open = FENCE_OPEN.exec(line);
    const mark = open?.[1];
    // Fence backtick không được có backtick trong info string (CommonMark).
    if (mark && !(mark[0] === '`' && (open[2] ?? '').includes('`'))) {
      fence = { ch: mark[0] ?? '`', len: mark.length };
      inFence.push(true);
      continue;
    }
    inFence.push(false);
  }
  return { inFence, openAtEnd: fence !== null };
}

/** Cắt thân bài thành các tờ. Tờ rỗng (hai dấu ngắt liền nhau, ngắt ở đầu / cuối) bị bỏ. */
export function splitPages(body: string): LessonPage[] {
  const lines = body.split('\n');
  const { inFence } = scanFences(lines);
  const pages: LessonPage[] = [];
  let start = 0;
  const push = (end: number) => {
    const source = lines.slice(start, end).join('\n');
    if (source.trim() !== '') pages.push({ source, startLine: start, endLine: end });
  };
  lines.forEach((line, i) => {
    if (!inFence[i] && PAGEBREAK_LINE.test(line)) {
      push(i);
      start = i + 1;
    }
  });
  push(lines.length);
  if (pages.length === 0) return [{ source: body, startLine: 0, endLine: lines.length }];
  return pages;
}

// Định nghĩa link tham chiếu `[nhãn]: đích` (không phải chú thích) và chú thích `[^nhãn]: …`.
const LINK_DEFINITION = /^ {0,3}\[(?!\^)(?:[^\]\\]|\\.)+\]:[ \t]*\S/;
const LINK_TITLE_LINE = /^[ \t]+["'(]/;
const FOOTNOTE_DEFINITION = /^ {0,3}\[\^[^\]\s]+\]:/;
const INDENTED = /^(?: {4}|\t)/;
// Dòng mở một khối mới: kết thúc phần nối tiếp "lười" của chú thích.
const BLOCK_START = /^ {0,3}(?:#{1,6}(?:\s|$)|>|[-*+](?:\s|$)|\d{1,9}[.)](?:\s|$)|`{3,}|~{3,}|<)/;

export interface Definition {
  /** Dòng đầu (từ 0) trong thân bài. */
  start: number;
  /** Dòng ngay sau định nghĩa (không gồm). */
  end: number;
  text: string;
}

/**
 * Các định nghĩa link tham chiếu và chú thích ở cấp ngoài cùng của bài (ngoài khối code). Chú
 * thích lấy cả các dòng nối tiếp (thụt ≥ 4 dấu cách / tab, dòng trống giữa các đoạn thụt, dòng
 * nối "lười" ngay sau một dòng có chữ).
 */
export function collectDefinitions(body: string): Definition[] {
  const lines = body.split('\n');
  const { inFence } = scanFences(lines);
  const defs: Definition[] = [];
  const startsDefinition = (i: number) =>
    !inFence[i] &&
    (LINK_DEFINITION.test(lines[i] ?? '') || FOOTNOTE_DEFINITION.test(lines[i] ?? ''));
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? '';
    if (inFence[i] || !startsDefinition(i)) {
      i++;
      continue;
    }
    const start = i;
    i++;
    if (FOOTNOTE_DEFINITION.test(line)) {
      while (i < lines.length) {
        const next = lines[i] ?? '';
        if (inFence[i] && !INDENTED.test(next)) break;
        if (next.trim() === '') {
          // Dòng trống: thuộc chú thích nếu sau nó còn dòng thụt.
          let j = i;
          while (j < lines.length && (lines[j] ?? '').trim() === '') j++;
          if (j < lines.length && INDENTED.test(lines[j] ?? '')) {
            i = j;
            continue;
          }
          break;
        }
        if (INDENTED.test(next)) {
          i++;
          continue;
        }
        if (startsDefinition(i) || PAGEBREAK_LINE.test(next) || BLOCK_START.test(next)) break;
        i++; // dòng nối "lười" của đoạn đang viết
      }
    } else if (i < lines.length && !inFence[i] && LINK_TITLE_LINE.test(lines[i] ?? '')) {
      i++; // tiêu đề link ở dòng sau
    }
    let end = i;
    while (end > start + 1 && (lines[end - 1] ?? '').trim() === '') end--;
    defs.push({ start, end, text: lines.slice(start, end).join('\n') });
  }
  return defs;
}

/**
 * Chép mọi định nghĩa của bài nằm ở tờ khác vào cuối nguồn từng tờ (xem đầu file). Số dòng của
 * phần gốc không đổi (thêm ở cuối) nên heading và headingRenames vẫn đúng. Tờ kết thúc trong một
 * khối code bỏ ngỏ thì không thêm (sẽ thành chữ trong khối code).
 */
export function withDefinitions(body: string, pages: readonly LessonPage[]): LessonPage[] {
  const defs = collectDefinitions(body);
  if (defs.length === 0) return [...pages];
  const lines = body.split('\n');
  const { openAtEnd } = scanFences(lines);
  return pages.map((page) => {
    if (openAtEnd && page.endLine >= lines.length) return page;
    const extra = defs.filter((d) => d.start < page.startLine || d.start >= page.endLine);
    if (extra.length === 0) return page;
    return { ...page, source: `${page.source}\n\n${extra.map((d) => d.text).join('\n\n')}\n` };
  });
}

/** Tiền tố id chú thích của tờ thứ `n` (từ 1): tờ đầu giữ id như khi xem liền. */
export function sheetIdPrefix(n: number): string | null {
  return n <= 1 ? null : `user-content-p${n}-`;
}

/** Đổi một id / neo `user-content-…` sang id riêng của tờ (đã đổi rồi thì giữ nguyên). */
export function namespaceId(id: string, prefix: string): string {
  if (!id.startsWith('user-content-') || id.startsWith(prefix)) return id;
  return prefix + id.slice('user-content-'.length);
}

export interface HeadingLike {
  slug: string;
  /** Số dòng (từ 0) trong nguồn đã đưa cho listHeadings. */
  index: number;
}

/**
 * Id heading cần đổi trong một tờ: slug tờ tự tính → slug của cả bài. `global` là heading của cả
 * thân bài, `local` là heading của riêng nguồn tờ. Số heading lệch (ngữ cảnh khác làm cách đọc
 * khác) thì không đổi gì (an toàn hơn đổi sai).
 */
export function headingRenames(
  global: readonly HeadingLike[],
  page: LessonPage,
  local: readonly HeadingLike[],
): Map<string, string> {
  const inPage = global.filter((h) => h.index >= page.startLine && h.index < page.endLine);
  const renames = new Map<string, string>();
  if (inPage.length !== local.length) return renames;
  inPage.forEach((g, i) => {
    const l = local[i];
    if (l && l.index + page.startLine === g.index && l.slug !== g.slug) renames.set(l.slug, g.slug);
  });
  return renames;
}

/**
 * Hệ số thu nhỏ để `columns` tờ A4 (cách nhau `gap` px) vừa bề rộng `width`. Không phóng to
 * quá 1; bề rộng chưa đo được (0) thì 1.
 */
export function sheetScale(width: number, columns: 1 | 2, gap: number): number {
  if (!(width > 0)) return 1;
  const need = A4.width * columns + gap * (columns - 1);
  return Math.min(1, Math.max(0.1, width / need));
}
