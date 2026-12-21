import type { AnnotationColor } from '../../../api/annotations';
import { HEADING_ID_PREFIX } from '../../../lib/slug';
import { matchRanges, type TextIndex } from '../find';
import type { TextSection, TextSpan } from './anchoring';

/*
  Lớp DOM của tô sáng trong bài học: đọc chữ của thân bài (chỉ mục chữ dùng chung với "Tìm trong
  bài"), đổi vị trí chọn ↔ toạ độ chữ, tô bằng CSS Custom Highlight API. Trình duyệt chưa có API
  đó thì vẽ khung màu trong một lớp phủ riêng (paintOverlay), không bao giờ sửa text node của
  Markdown (React quản lý chúng). DOM của bài đổi thì useLessonAnnotationLayer neo + tô lại.
*/

/** Các mục theo heading (h1–h6 có id `h-<slug>`) trên chỉ mục chữ của `root`. */
export function headingSections(root: Element, index: TextIndex): TextSection[] {
  const headings = Array.from(
    root.querySelectorAll<HTMLElement>('h1[id], h2[id], h3[id], h4[id], h5[id], h6[id]'),
  ).filter((h) => h.id.startsWith(HEADING_ID_PREFIX));
  const starts: { slug: string; start: number }[] = [];
  for (const h of headings) {
    const start = firstNodeAtOrAfter(index, h);
    starts.push({ slug: h.id.slice(HEADING_ID_PREFIX.length), start });
  }
  const total = index.text.length;
  const out: TextSection[] = [];
  const firstStart = starts[0]?.start ?? total;
  if (firstStart > 0 || starts.length === 0) out.push({ slug: null, start: 0, end: firstStart });
  starts.forEach((s, i) => {
    out.push({ slug: s.slug, start: s.start, end: starts[i + 1]?.start ?? total });
  });
  return out;
}

/** Vị trí chữ của text node đầu tiên nằm trong hoặc sau phần tử `el` (theo thứ tự tài liệu). */
function firstNodeAtOrAfter(index: TextIndex, el: Node): number {
  const { nodes, starts } = index;
  let lo = 0;
  let hi = nodes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    const n = nodes[mid] as Node;
    const pos = el.compareDocumentPosition(n);
    // n đứng trước el (và không nằm trong el) → tìm tiếp bên phải.
    const before =
      (pos & Node.DOCUMENT_POSITION_PRECEDING) !== 0 &&
      (pos & Node.DOCUMENT_POSITION_CONTAINS) === 0;
    if (before) lo = mid + 1;
    else hi = mid;
  }
  return lo < nodes.length ? (starts[lo] ?? index.text.length) : index.text.length;
}

/**
 * Đổi một điểm của Range (node, offset) thành vị trí trên chỉ mục chữ. Điểm nằm trong vùng không
 * tính chữ (công thức KaTeX ẩn, nút…) thì lấy text node đầu tiên sau điểm đó.
 */
export function pointToOffset(index: TextIndex, node: Node, offset: number): number {
  if (node.nodeType === Node.TEXT_NODE) {
    const i = index.nodes.indexOf(node as Text);
    if (i >= 0) return (index.starts[i] ?? 0) + Math.min(offset, node.nodeValue?.length ?? 0);
  }
  const doc = node.ownerDocument ?? document;
  const point = doc.createRange();
  try {
    point.setStart(node, offset);
  } catch {
    return index.text.length;
  }
  point.collapse(true);
  const { nodes, starts } = index;
  let lo = 0;
  let hi = nodes.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    // -1: đầu text node đứng trước điểm (node đó bắt đầu trước) → bên phải.
    if (point.comparePoint(nodes[mid] as Node, 0) < 0) lo = mid + 1;
    else hi = mid;
  }
  // Text node chứa điểm (bắt đầu trước điểm, kết thúc sau): điểm nằm giữa node đó.
  const prev = lo - 1;
  if (prev >= 0) {
    const n = nodes[prev] as Text;
    const len = n.nodeValue?.length ?? 0;
    if (point.comparePoint(n, len) > 0) return (starts[prev] ?? 0) + len;
  }
  return lo < nodes.length ? (starts[lo] ?? index.text.length) : index.text.length;
}

/** Vị trí chữ [start, end) của một Range trong `root`, hoặc null nếu Range nằm ngoài. */
export function rangeToSpan(index: TextIndex, root: Node, range: Range): TextSpan | null {
  if (!root.contains(range.commonAncestorContainer)) return null;
  const start = pointToOffset(index, range.startContainer, range.startOffset);
  const end = pointToOffset(index, range.endContainer, range.endOffset);
  return end > start ? { start, end } : null;
}

/** Range cho một đoạn [start, end) của chỉ mục chữ. */
export function spanToRange(index: TextIndex, span: TextSpan): Range | null {
  if (index.nodes.length === 0 || span.end <= span.start) return null;
  return matchRanges(index, [span])[0] ?? null;
}

// ---- Tô (CSS Custom Highlight API) --------------------------------------------------------------

export const ANNOT_HIGHLIGHT_PREFIX = 'sv-annot-';
/** Gạch chân chấm cho đoạn có ghi chú (chồng lên màu tô). */
export const ANNOT_NOTE_HIGHLIGHT = 'sv-annot-note';
/** Nháy khi nhảy tới một ghi chú từ bảng Ghi chú. */
export const ANNOT_FLASH_HIGHLIGHT = 'sv-annot-flash';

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

export function supportsAnnotationHighlights(): boolean {
  return highlightApi() !== null;
}

export interface PaintedRange {
  id: string;
  color: AnnotationColor;
  hasNote: boolean;
  range: Range;
}

const COLOR_NAMES: readonly AnnotationColor[] = ['yellow', 'green', 'blue', 'pink', 'purple'];

/** Tô mọi đoạn theo màu (một Highlight mỗi màu). Trả false nếu trình duyệt không có API. */
export function paintWithHighlights(list: readonly PaintedRange[]): boolean {
  const api = highlightApi();
  if (!api) return false;
  for (const color of COLOR_NAMES) {
    const ranges = list.filter((p) => p.color === color).map((p) => p.range);
    if (ranges.length === 0) api.registry.delete(`${ANNOT_HIGHLIGHT_PREFIX}${color}`);
    else api.registry.set(`${ANNOT_HIGHLIGHT_PREFIX}${color}`, new api.Ctor(...ranges));
  }
  const notes = list.filter((p) => p.hasNote).map((p) => p.range);
  if (notes.length === 0) api.registry.delete(ANNOT_NOTE_HIGHLIGHT);
  else api.registry.set(ANNOT_NOTE_HIGHLIGHT, new api.Ctor(...notes));
  return true;
}

export function clearAnnotationHighlights(): void {
  const api = highlightApi();
  if (!api) return;
  for (const color of COLOR_NAMES) api.registry.delete(`${ANNOT_HIGHLIGHT_PREFIX}${color}`);
  api.registry.delete(ANNOT_NOTE_HIGHLIGHT);
  api.registry.delete(ANNOT_FLASH_HIGHLIGHT);
}

/** Nháy một đoạn (Highlight API, hoặc chọn chữ khi không có API) trong `ms`. */
export function flashRange(range: Range, ms = 1600): () => void {
  const api = highlightApi();
  if (api) {
    api.registry.set(ANNOT_FLASH_HIGHLIGHT, new api.Ctor(range));
    const timer = setTimeout(() => api.registry.delete(ANNOT_FLASH_HIGHLIGHT), ms);
    return () => {
      clearTimeout(timer);
      api.registry.delete(ANNOT_FLASH_HIGHLIGHT);
    };
  }
  const sel = window.getSelection?.();
  sel?.removeAllRanges();
  sel?.addRange(range);
  return () => {};
}

// ---- Dự phòng: lớp phủ khung màu ------------------------------------------------------------------

/** Thuộc tính của từng khung tô (id ghi chú) trong lớp phủ dự phòng. */
export const MARK_ATTR = 'data-annot';
/** Lớp phủ dự phòng (con cuối của thân bài, không phải nút React quản lý). */
export const OVERLAY_ATTR = 'data-annot-overlay';

/*
  Trình duyệt chưa có Highlight API (Firefox < 140, Safari < 17.2): vẽ khung màu đặt tuyệt đối
  trong một lớp phủ riêng, KHÔNG bọc / tách text node. Text node của thân bài do React quản lý:
  tách chúng vào <mark> thì lần render sau (bài sửa xong tải lại, Markdown tải lười, tô màu code)
  React ghi chữ mới vào node đã bị cắt (chữ lặp / méo) hoặc removeChild một node đã nằm trong
  <mark> (NotFoundError, sập trình đọc). Lớp phủ là con thêm vào cuối thân bài: React không đụng
  tới nút nó không tạo, Range vẫn sống theo DOM.
*/

function overlayOf(root: Element): HTMLElement | null {
  for (const child of Array.from(root.children)) {
    if (child.hasAttribute(OVERLAY_ATTR)) return child as HTMLElement;
  }
  return null;
}

/** Nút nằm trong (hoặc chính là) lớp phủ dự phòng. */
export function isOverlayNode(node: Node | null): boolean {
  const el = node && (node.nodeType === Node.ELEMENT_NODE ? (node as Element) : node.parentElement);
  return !!el?.closest(`[${OVERLAY_ATTR}]`);
}

/** Bản ghi MutationObserver chỉ do chính lớp phủ gây ra (bỏ qua, không neo lại). */
export function isOverlayMutation(record: MutationRecord): boolean {
  if (isOverlayNode(record.target)) return true;
  if (record.type !== 'childList') return false;
  const nodes = [...Array.from(record.addedNodes), ...Array.from(record.removedNodes)];
  return (
    nodes.length > 0 &&
    nodes.every(
      (n) => n.nodeType === Node.ELEMENT_NODE && (n as Element).hasAttribute(OVERLAY_ATTR),
    )
  );
}

/** Khung chữ (toạ độ khung nhìn) của Range: từng đoạn text node, bỏ vùng ẩn / nút. */
export function textRects(range: Range): DOMRect[] {
  const doc = range.startContainer.ownerDocument ?? document;
  const root = range.commonAncestorContainer;
  const texts: Text[] = [];
  if (root.nodeType === Node.TEXT_NODE) texts.push(root as Text);
  else {
    const walker = doc.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (range.intersectsNode(n)) texts.push(n as Text);
    }
  }
  const out: DOMRect[] = [];
  for (const node of texts) {
    const len = node.nodeValue?.length ?? 0;
    const from = node === range.startContainer ? range.startOffset : 0;
    const to = node === range.endContainer ? range.endOffset : len;
    if (to <= from || !(node.nodeValue ?? '').slice(from, to).trim()) continue;
    // Không tô chữ trong vùng ẩn / nút (KaTeX MathML…): chỉ chữ người đọc thấy.
    if (
      node.parentElement?.closest(
        '.katex-mathml, [aria-hidden="true"], [data-quiz-embed], button, svg',
      )
    )
      continue;
    const part = doc.createRange();
    part.setStart(node, from);
    part.setEnd(node, to);
    if (typeof part.getClientRects !== 'function') continue;
    for (const r of Array.from(part.getClientRects())) {
      if (r.width > 0 && r.height > 0) out.push(r);
    }
  }
  return out;
}

/**
 * Vẽ các đoạn tô vào lớp phủ của `root` (tạo lớp nếu chưa có): mỗi dòng chữ một khung
 * `<span data-annot=id data-color=…>`, khung cuối của đoạn có ghi chú mang `data-note`. Gọi lại
 * khi bố cục đổi (cỡ chữ, bề rộng, ảnh tải xong) để đặt lại vị trí.
 */
export function paintOverlay(root: HTMLElement, list: readonly PaintedRange[]): void {
  const doc = root.ownerDocument;
  let layer = overlayOf(root);
  if (list.length === 0) {
    layer?.remove();
    return;
  }
  if (!layer) {
    layer = doc.createElement('div');
    layer.setAttribute(OVERLAY_ATTR, '');
    layer.setAttribute('aria-hidden', 'true');
    // Khối cao 0 trong luồng (cuộn cùng chữ, kể cả trong khung cuộn riêng); khung con đặt theo nó.
    Object.assign(layer.style, {
      position: 'relative',
      height: '0',
      margin: '0',
      padding: '0',
      border: '0',
      pointerEvents: 'none',
      userSelect: 'none',
    });
    root.appendChild(layer);
  }
  const origin = layer.getBoundingClientRect();
  const spans: HTMLElement[] = [];
  for (const p of list) {
    const rects = textRects(p.range);
    rects.forEach((r, i) => {
      const span = doc.createElement('span');
      span.setAttribute(MARK_ATTR, p.id);
      span.setAttribute('data-color', p.color);
      if (p.hasNote && i === rects.length - 1) span.setAttribute('data-note', '');
      Object.assign(span.style, {
        position: 'absolute',
        left: `${r.left - origin.left}px`,
        top: `${r.top - origin.top}px`,
        width: `${r.width}px`,
        height: `${r.height}px`,
      });
      spans.push(span);
    });
  }
  layer.replaceChildren(...spans);
}

/** Gỡ lớp phủ dự phòng của `root`. */
export function clearOverlay(root: Element): void {
  overlayOf(root)?.remove();
}
