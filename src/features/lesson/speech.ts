/*
  Đọc to bài học (P6-15), phần thuần (không gọi Web Speech API, test bằng Vitest + jsdom):
  - extractBlocks: lấy chữ cần đọc từ DOM thân bài, theo từng khối (đoạn, mục danh sách, heading,
    ô bảng…). Bỏ khối code, nút (copy, neo heading), phần aria-hidden, sơ đồ; công thức đọc
    aria-label nếu có, không thì bỏ; ảnh đọc alt. Mỗi khối nhớ heading đang đứng (để đọc từ mục
    hiện tại) và vị trí từng nút chữ (để tô câu đang đọc).
  - splitSentences: cắt câu, câu quá dài cắt tiếp ở dấu phẩy / khoảng trắng (Chrome hay dừng
    ngang utterance dài).
  - buildQueue / queueStartFor / rangeFor / pickVoice.
*/

/** Một đoạn chữ của khối: nút chữ thật (tô được) hoặc chữ ảo (alt ảnh, nhãn công thức). */
export interface SpeechSegment {
  node: Text | null;
  start: number;
  end: number;
}

export interface SpeechBlock {
  /** Phần tử khối chứa chữ (tô cả khối khi trình duyệt không có CSS Highlight API). */
  element: HTMLElement;
  text: string;
  segments: SpeechSegment[];
  /** Slug heading (không tiền tố h-) mà khối nằm dưới; null = trước heading đầu tiên. */
  heading: string | null;
}

export interface SpeechChunk {
  block: number;
  start: number;
  end: number;
  /** Chữ gửi cho máy đọc (đã gộp khoảng trắng). */
  text: string;
}

/** Câu dài hơn chừng này ký tự bị cắt tiếp. */
export const MAX_CHUNK = 220;

const BLOCK_TAGS = new Set([
  'ADDRESS',
  'ARTICLE',
  'ASIDE',
  'BLOCKQUOTE',
  'DD',
  'DETAILS',
  'DIV',
  'DL',
  'DT',
  'FIGCAPTION',
  'FIGURE',
  'FOOTER',
  'H1',
  'H2',
  'H3',
  'H4',
  'H5',
  'H6',
  'HEADER',
  'HR',
  'LI',
  'MAIN',
  'NAV',
  'OL',
  'P',
  'SECTION',
  'SUMMARY',
  'TABLE',
  'TBODY',
  'TD',
  'TFOOT',
  'TH',
  'THEAD',
  'TR',
  'UL',
]);

const SKIP_TAGS = new Set([
  'AUDIO',
  'BUTTON',
  'CANVAS',
  'IFRAME',
  'INPUT',
  'NOSCRIPT',
  'OBJECT',
  'PRE',
  'SCRIPT',
  'SELECT',
  'STYLE',
  'SVG',
  'TEMPLATE',
  'TEXTAREA',
  'VIDEO',
]);

const HEADING = /^H[1-6]$/;

function isSkipped(el: Element): boolean {
  if (SKIP_TAGS.has(el.tagName.toUpperCase())) return true;
  if (el.getAttribute('aria-hidden') === 'true' || el.hasAttribute('hidden')) return true;
  return (
    el.hasAttribute('data-code-block') ||
    el.hasAttribute('data-heading-anchor') ||
    el.hasAttribute('data-pagebreak') ||
    el.hasAttribute('data-speech-skip') ||
    el.hasAttribute('data-quiz-embed')
  );
}

function isMath(el: Element): boolean {
  if (el.tagName.toUpperCase() === 'MATH') return true;
  const cls = el.classList;
  return cls.contains('katex') || cls.contains('katex-display') || cls.contains('math-display');
}

/** Lấy các khối chữ cần đọc trong `root`, theo thứ tự tài liệu. */
export function extractBlocks(root: HTMLElement): SpeechBlock[] {
  const blocks: SpeechBlock[] = [];
  let heading: string | null = null;
  let current: { element: HTMLElement; text: string; segments: SpeechSegment[] } | null = null;

  const owner = (el: HTMLElement) => {
    if (!current) current = { element: el, text: '', segments: [] };
    return current;
  };
  const flush = () => {
    if (current && /[\p{L}\p{N}]/u.test(current.text)) {
      blocks.push({ ...current, heading });
    }
    current = null;
  };
  const appendText = (node: Text, el: HTMLElement) => {
    const value = node.data;
    if (value === '') return;
    const b = owner(el);
    b.segments.push({ node, start: b.text.length, end: b.text.length + value.length });
    b.text += value;
  };
  const appendVirtual = (value: string, el: HTMLElement) => {
    if (value.trim() === '') return;
    const b = owner(el);
    const padded = ` ${value.trim()} `;
    b.segments.push({ node: null, start: b.text.length, end: b.text.length + padded.length });
    b.text += padded;
  };

  const visit = (el: HTMLElement, blockEl: HTMLElement) => {
    // <details> đóng: chỉ đọc <summary> (người đọc chưa mở phần ẩn).
    const closedDetails = el.tagName.toUpperCase() === 'DETAILS' && !el.hasAttribute('open');
    for (const child of Array.from(el.childNodes)) {
      if (child.nodeType === 3) {
        appendText(child as Text, blockEl);
        continue;
      }
      if (child.nodeType !== 1) continue;
      const c = child as HTMLElement;
      const tag = c.tagName.toUpperCase();
      if (closedDetails && tag !== 'SUMMARY') continue;
      if (isMath(c)) {
        const label = c.getAttribute('aria-label');
        if (label) appendVirtual(label, blockEl);
        continue;
      }
      if (isSkipped(c)) continue;
      if (tag === 'IMG') {
        appendVirtual(c.getAttribute('alt') ?? '', blockEl);
        continue;
      }
      if (tag === 'BR') {
        appendVirtual(' ', blockEl);
        continue;
      }
      if (BLOCK_TAGS.has(tag)) {
        flush();
        if (HEADING.test(tag)) {
          const id = c.id;
          if (id.startsWith('h-') && id.length > 2) heading = id.slice(2);
        }
        visit(c, c);
        flush();
        continue;
      }
      visit(c, blockEl);
    }
  };

  visit(root, root);
  flush();
  return blocks;
}

const SENTENCE_END = /[.!?…]+["'”’»)\]]*(?=\s|$)|\n{2,}/gu;

function trimRange(text: string, start: number, end: number): [number, number] {
  let s = start;
  let e = end;
  while (s < e && /\s/.test(text[s] ?? '')) s++;
  while (e > s && /\s/.test(text[e - 1] ?? '')) e--;
  return [s, e];
}

/** Cắt câu: trả các khoảng [start, end) trong `text` (bỏ khoảng trắng hai đầu, bỏ đoạn không có chữ). */
export function splitSentences(text: string, max = MAX_CHUNK): Array<[number, number]> {
  const raw: Array<[number, number]> = [];
  let last = 0;
  for (const m of text.matchAll(SENTENCE_END)) {
    const end = (m.index ?? 0) + m[0].length;
    raw.push([last, end]);
    last = end;
  }
  if (last < text.length) raw.push([last, text.length]);

  const out: Array<[number, number]> = [];
  for (const [a, b] of raw) {
    let [s, e] = trimRange(text, a, b);
    while (e - s > max) {
      const window = text.slice(s, s + max);
      let cut = Math.max(
        window.lastIndexOf(', '),
        window.lastIndexOf('; '),
        window.lastIndexOf(': '),
      );
      if (cut < max / 3) cut = window.lastIndexOf(' ');
      const at = cut > 0 ? s + cut + 1 : s + max;
      const [ps, pe] = trimRange(text, s, at);
      if (pe > ps) out.push([ps, pe]);
      [s, e] = trimRange(text, at, e);
    }
    if (e > s && /[\p{L}\p{N}]/u.test(text.slice(s, e))) out.push([s, e]);
  }
  return out;
}

/** Hàng đợi đọc: mọi câu của mọi khối, theo thứ tự. */
export function buildQueue(blocks: readonly SpeechBlock[], max = MAX_CHUNK): SpeechChunk[] {
  const queue: SpeechChunk[] = [];
  blocks.forEach((b, block) => {
    for (const [start, end] of splitSentences(b.text, max)) {
      queue.push({ block, start, end, text: b.text.slice(start, end).replace(/\s+/g, ' ') });
    }
  });
  return queue;
}

/**
 * Câu bắt đầu đọc: câu đầu tiên của heading `slug` (chính dòng heading); không có / không thấy
 * thì từ đầu bài.
 */
export function queueStartFor(
  queue: readonly SpeechChunk[],
  blocks: readonly SpeechBlock[],
  slug: string | null | undefined,
): number {
  if (!slug) return 0;
  const i = queue.findIndex((c) => blocks[c.block]?.heading === slug);
  return i < 0 ? 0 : i;
}

/** Range DOM của khoảng [start, end) trong khối (để tô câu). null nếu không có nút chữ nào. */
export function rangeFor(block: SpeechBlock, start: number, end: number): Range | null {
  const real = block.segments.filter((s) => s.node !== null && s.end > start && s.start < end);
  const first = real[0];
  const last = real[real.length - 1];
  if (!first?.node || !last?.node) return null;
  const doc = first.node.ownerDocument;
  const range = doc.createRange();
  range.setStart(first.node, Math.max(0, start - first.start));
  range.setEnd(last.node, Math.min(last.node.data.length, end - last.start));
  return range;
}

/** Giọng tiếng Việt: đúng vi-VN trước, rồi mọi giọng vi-*; không có thì null. */
export function pickVoice(voices: readonly SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  const norm = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace('_', '-');
  return (
    voices.find((v) => norm(v) === 'vi-vn' && v.localService) ??
    voices.find((v) => norm(v) === 'vi-vn') ??
    voices.find((v) => norm(v).startsWith('vi')) ??
    null
  );
}

/** Tốc độ đọc cho phép (nút chọn tốc độ), cùng danh sách với prefs. */
export { SPEECH_RATE_VALUES as SPEECH_RATES } from './prefs';
