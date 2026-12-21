/*
  Tìm trong bài học (P4-08). Không đụng vào DOM do React quản lý: chỉ đọc các text node của bài,
  tìm trên chuỗi đã "gập" (bỏ dấu, chữ thường, đ → d) rồi dựng Range; tô bằng CSS Custom
  Highlight API (`::highlight(sv-find)` trong index.css). Trình duyệt không có API đó thì chỉ
  cuộn tới và chọn (selection) kết quả hiện tại.
*/

export const MAX_MATCHES = 1000;

export interface Folded {
  /** Chuỗi đã gập. */
  text: string;
  /** map[i] = chỉ số (UTF-16) trong chuỗi gốc của ký tự thứ i trong chuỗi đã gập. */
  map: number[];
}

const COMBINING = /\p{M}/gu;

function foldChar(c: string): string {
  if (c === 'đ' || c === 'Đ') return 'd';
  return c.normalize('NFD').replace(COMBINING, '').toLowerCase();
}

const SPACE = /\s/;

/**
 * Gập từng code unit để giữ được ánh xạ về vị trí gốc (dấu tổ hợp rời thì biến mất). Chuỗi khoảng
 * trắng (kể cả xuống dòng) gộp thành một dấu cách.
 */
export function foldText(text: string): Folded {
  let out = '';
  const map: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const c = text[i] ?? '';
    if (SPACE.test(c)) {
      if (!out.endsWith(' ')) {
        out += ' ';
        map.push(i);
      }
      continue;
    }
    // Không gập nửa cặp surrogate (emoji…): giữ nguyên.
    const code = c.charCodeAt(0);
    const piece = code >= 0xd800 && code <= 0xdfff ? c : foldChar(c);
    for (let k = 0; k < piece.length; k++) {
      out += piece[k];
      map.push(i);
    }
  }
  return { text: out, map };
}

/** Chuẩn hoá câu tìm: gập như nội dung, gộp khoảng trắng. Rỗng = không tìm. */
export function foldQuery(query: string): string {
  return foldText(query.trim()).text;
}

export interface TextMatch {
  /** Vị trí trong chuỗi gốc, [start, end). */
  start: number;
  end: number;
}

/** Mọi lần xuất hiện (không chồng nhau) của `query` trong `text`, không phân biệt dấu / hoa. */
export function findMatches(text: string, query: string, limit = MAX_MATCHES): TextMatch[] {
  const q = foldQuery(query);
  if (!q) return [];
  const folded = foldText(text);
  const out: TextMatch[] = [];
  let from = 0;
  while (out.length < limit) {
    const at = folded.text.indexOf(q, from);
    if (at < 0) break;
    const start = folded.map[at] ?? 0;
    const lastIdx = folded.map[at + q.length - 1] ?? start;
    out.push({ start, end: lastIdx + 1 });
    from = at + q.length;
  }
  return out;
}

// ---- DOM ------------------------------------------------------------------------------------

/** Vùng không tính là chữ của bài: bản MathML ẩn của KaTeX, neo heading, chữ cho trình đọc màn hình,
 *  câu hỏi :::quiz nhúng (chữ đổi khi trả lời: hiện giải thích → lệch vị trí ghi chú, lộ đáp án khi tìm)… */
const SKIP_SELECTOR =
  '.katex-mathml, [data-heading-anchor], .sr-only, [aria-hidden="true"], [data-quiz-embed], button, script, style, svg';

export interface TextIndex {
  text: string;
  nodes: Text[];
  /** starts[i] = vị trí bắt đầu của nodes[i] trong `text`. */
  starts: number[];
}

/** Nối chữ của mọi text node trong `root` (theo thứ tự tài liệu), bỏ vùng SKIP_SELECTOR. */
export function buildTextIndex(root: Node): TextIndex {
  const doc = root.ownerDocument ?? document;
  const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent || parent.closest(SKIP_SELECTOR)) return NodeFilter.FILTER_REJECT;
      return node.nodeValue ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });
  const nodes: Text[] = [];
  const starts: number[] = [];
  let text = '';
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const node = n as Text;
    nodes.push(node);
    starts.push(text.length);
    text += node.nodeValue ?? '';
  }
  return { text, nodes, starts };
}

/** Text node chứa vị trí `pos` (pos = cuối chuỗi thì là node cuối). */
function locate(index: TextIndex, pos: number, isEnd: boolean): { node: Text; offset: number } {
  const { starts, nodes } = index;
  let lo = 0;
  let hi = starts.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    const s = starts[mid] ?? 0;
    // Điểm cuối nằm đúng ranh giới hai node: thuộc node trước (Range không lan sang node sau).
    if (s < pos || (!isEnd && s === pos)) lo = mid;
    else hi = mid - 1;
  }
  const node = nodes[lo] as Text;
  return { node, offset: pos - (starts[lo] ?? 0) };
}

/** Range cho các kết quả tìm trên chỉ mục chữ. */
export function matchRanges(index: TextIndex, matches: readonly TextMatch[]): Range[] {
  if (index.nodes.length === 0) return [];
  const doc = index.nodes[0]?.ownerDocument ?? document;
  return matches.map((m) => {
    const a = locate(index, m.start, false);
    const b = locate(index, m.end, true);
    const range = doc.createRange();
    range.setStart(a.node, a.offset);
    range.setEnd(b.node, b.offset);
    return range;
  });
}

/** Chỉ số kết quả tiếp theo / trước đó, vòng lại hai đầu. */
export function stepMatch(current: number, total: number, dir: 1 | -1): number {
  if (total <= 0) return -1;
  if (current < 0) return dir === 1 ? 0 : total - 1;
  return (current + dir + total) % total;
}

// ---- Tô sáng (CSS Custom Highlight API) -------------------------------------------------------

export const HIGHLIGHT_ALL = 'sv-find';
export const HIGHLIGHT_CURRENT = 'sv-find-current';

interface HighlightRegistry {
  set(name: string, value: unknown): void;
  delete(name: string): void;
}

function highlightApi(): {
  registry: HighlightRegistry;
  Ctor: new (...ranges: Range[]) => unknown;
} | null {
  const css = (globalThis as { CSS?: { highlights?: HighlightRegistry } }).CSS;
  const Ctor = (globalThis as { Highlight?: new (...ranges: Range[]) => unknown }).Highlight;
  if (!css?.highlights || typeof Ctor !== 'function') return null;
  return { registry: css.highlights, Ctor };
}

export function supportsHighlights(): boolean {
  return highlightApi() !== null;
}

/** Tô mọi kết quả và kết quả hiện tại; trả false nếu trình duyệt không hỗ trợ. */
export function paintHighlights(ranges: readonly Range[], current: number): boolean {
  const api = highlightApi();
  if (!api) return false;
  const others = ranges.filter((_, i) => i !== current);
  api.registry.set(HIGHLIGHT_ALL, new api.Ctor(...others));
  const cur = ranges[current];
  if (cur) api.registry.set(HIGHLIGHT_CURRENT, new api.Ctor(cur));
  else api.registry.delete(HIGHLIGHT_CURRENT);
  return true;
}

export function clearHighlights(): void {
  const api = highlightApi();
  if (!api) return;
  api.registry.delete(HIGHLIGHT_ALL);
  api.registry.delete(HIGHLIGHT_CURRENT);
}
