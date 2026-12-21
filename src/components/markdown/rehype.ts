import type { Element, ElementContent, Root, RootContent } from 'hast';
import type { LessonHeading } from '../../formats/svlf';
import { headingId } from '../../lib/slug';
import { slugify } from '../../lib/text';

/*
  Các bước rehype riêng của Markdown đầy đủ (P4-03). Thứ tự trong Markdown.tsx:

    remark-rehype (allowDangerousHtml) → [rehypeAllowlistRaw → rehype-raw: chunk riêng ./raw]
      → rehype-sanitize → rehypeEnhance → rehypeClobberedLinks → rehype-katex

  - rehypeAllowlistRaw chạy TRƯỚC rehype-raw: mỗi nút HTML thô bị viết lại thành chuỗi chỉ còn
    thẻ trong danh sách cho phép (07 §2.3: details, summary, kbd, sub, sup, mark, br), dạng
    chuẩn không thuộc tính (trừ `open` của details). Thẻ khác bị bỏ; nội dung của thẻ "chữ thô"
    (script, style, iframe…) bỏ luôn; dấu '<' còn sót bị escape nên parse5 không thể ghép lại
    thành thẻ mới (vd. `<scr<script>ipt>`). rehype-sanitize phía sau vẫn là hàng rào chính.
  - rehypeEnhance chạy SAU sanitize nên thuộc tính nó gắn (id heading, data-callout,
    data-pagebreak) chỉ có thể đến từ code này, người soạn không tự đặt được. Vì chạy sau sanitize
    nên id heading không được sanitize thêm tiền tố `user-content-`: tự thêm tiền tố `h-`
    (lib/slug.ts) để heading không che biến toàn cục trên window.
*/

const ALLOWED_TAGS = new Set(['details', 'summary', 'kbd', 'sub', 'sup', 'mark', 'br']);

// Thẻ mà trình duyệt coi phần thân là chữ thô hoặc nội dung nhúng: bỏ cả thân tới thẻ đóng.
const DROP_CONTENT_TAGS = new Set([
  'script',
  'style',
  'textarea',
  'title',
  'xmp',
  'iframe',
  'noembed',
  'noframes',
  'noscript',
  'plaintext',
  'template',
  'object',
  'svg',
  'math',
  'select',
]);

const PAGEBREAK = /^\s*<!--\s*pagebreak\s*-->\s*$/i;

// Một thẻ mở/đóng: tên rồi phần thuộc tính (chuỗi trong nháy được phép chứa '>'), không chứa '<'.
const TAG = /<(\/?)([a-zA-Z][a-zA-Z0-9-]*)((?:[^>"'<]|"[^"]*"|'[^']*')*)>/y;
const COMMENT = /<!--[\s\S]*?(?:-->|$)/y;
const DECLARATION = /<[!?][^>]*(?:>|$)/y;

function escapeText(text: string): string {
  return text.replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Viết lại một đoạn HTML thô chỉ còn thẻ được phép (xuất ra để rehype-raw parse). */
export function filterRawHtml(raw: string): string {
  let out = '';
  let text = '';
  let i = 0;
  const flush = () => {
    out += escapeText(text);
    text = '';
  };
  while (i < raw.length) {
    const lt = raw.indexOf('<', i);
    if (lt === -1) {
      text += raw.slice(i);
      break;
    }
    text += raw.slice(i, lt);
    i = lt;
    COMMENT.lastIndex = i;
    DECLARATION.lastIndex = i;
    TAG.lastIndex = i;
    const comment = COMMENT.exec(raw);
    if (comment) {
      i += comment[0].length;
      continue;
    }
    const declaration = DECLARATION.exec(raw);
    if (declaration) {
      i += declaration[0].length;
      continue;
    }
    const tag = TAG.exec(raw);
    if (!tag) {
      // '<' lẻ (vd. "a < b"): giữ như chữ, escape khi xuất.
      text += '<';
      i += 1;
      continue;
    }
    i += tag[0].length;
    const closing = tag[1] === '/';
    const name = (tag[2] ?? '').toLowerCase();
    const attrs = tag[3] ?? '';
    if (ALLOWED_TAGS.has(name)) {
      flush();
      if (name === 'br') out += '<br>';
      else if (closing) out += `</${name}>`;
      else if (name === 'details' && /(?:^|\s)open(?:\s|=|\/|$)/i.test(attrs))
        out += '<details open>';
      else out += `<${name}>`;
      continue;
    }
    if (!closing && DROP_CONTENT_TAGS.has(name) && !attrs.trimEnd().endsWith('/')) {
      // Bỏ tới thẻ đóng tương ứng; không có thì bỏ hết phần còn lại của nút.
      const close = raw.toLowerCase().indexOf(`</${name}`, i);
      if (close === -1) {
        i = raw.length;
      } else {
        const end = raw.indexOf('>', close);
        i = end === -1 ? raw.length : end + 1;
      }
    }
    // Thẻ khác: bỏ thẻ, giữ chữ xung quanh.
  }
  flush();
  return out;
}

type Parent = Root | Element;

/** Trước rehype-raw: lọc từng nút HTML thô; `<!-- pagebreak -->` thành phần tử ngắt trang. */
export function rehypeAllowlistRaw() {
  return (tree: Root) => {
    rewriteRaw(tree);
  };
}

function rewriteRaw(parent: Parent): void {
  const children = parent.children as Array<RootContent | ElementContent>;
  for (let index = 0; index < children.length; index++) {
    const node = children[index];
    if (!node) continue;
    if (node.type === 'raw') {
      if (PAGEBREAK.test(node.value)) {
        children[index] = {
          type: 'element',
          tagName: 'hr',
          properties: { dataPagebreak: '' },
          children: [],
        };
      } else {
        node.value = filterRawHtml(node.value);
      }
    } else if (node.type === 'element') {
      rewriteRaw(node);
    }
  }
}

export type CalloutType = 'note' | 'tip' | 'important' | 'warning' | 'caution';

const CALLOUT_MARKER = /^[ \t]*\[!(note|tip|important|warning|caution)\][ \t]*(?:\r?\n|$)/i;

export interface EnhanceOptions {
  /**
   * Gắn id heading (neo + mục lục): kết quả `listHeadings(nguồn)` của svlf cho đúng chuỗi Markdown
   * đang render. Không có thì không gắn id. Chỉ trình đọc bài học truyền.
   */
  headings?: readonly LessonHeading[];
}

/** Sau sanitize: id heading, callout GFM. Bản gọn (quiz) không chạy bước này. */
export function rehypeEnhance(options: EnhanceOptions = {}) {
  return (tree: Root) => {
    const slugFor = options.headings ? headingSlugger(options.headings) : null;
    walk(tree, (el) => {
      if (/^h[1-6]$/.test(el.tagName)) {
        if (!slugFor) return;
        // Heading không có vị trí trong nguồn là do remark-rehype tự sinh (nhãn "Chú thích"):
        // giữ id sanitize đã đặt.
        const line = el.position?.start.line;
        if (line === undefined) return;
        el.properties.id = headingId(slugFor(line, el));
      } else if (el.tagName === 'blockquote') {
        markCallout(el);
      }
    });
  };
}

/**
 * Slug theo số dòng (từ 1) của heading trong nguồn, lấy từ `listHeadings` của svlf: cùng thuật
 * toán, cùng thứ tự đánh số trùng với `toc` tính lúc lưu, kể cả cách lấy chữ (giữ alt của ảnh,
 * giải mã thực thể HTML). Heading mà svlf không thấy (vd. nằm trong trích dẫn, danh sách, khối
 * HTML) không có trong mục lục: chỉ cần id duy nhất, không trùng slug nào svlf đã cấp.
 */
function headingSlugger(headings: readonly LessonHeading[]): (line: number, el: Element) => string {
  const known = new Map<number, string>();
  for (const h of headings) known.set(h.index, h.slug);
  const taken = new Set(known.values());
  return (line, el) => {
    const slug = known.get(line - 1);
    if (slug !== undefined) return slug;
    const base = slugify(textOf(el), 80) || 'muc';
    let candidate = base;
    for (let n = 1; taken.has(candidate); n++) candidate = `${base}-${n}`;
    taken.add(candidate);
    return candidate;
  };
}

/**
 * Sau sanitize (cả hai chế độ): neo trong trang `#x` trỏ tới phần tử mà sanitize đã đổi id thành
 * `<prefix>x` (chống DOM clobbering) thì đổi href thành `#<prefix>x` cho khớp, giống script GitHub
 * dùng cho nội dung người dùng. Chủ yếu cho chú thích GFM: remark-rehype chạy với
 * `clobberPrefix: ''` (id `fn-1`, neo `#fn-1`), sanitize thêm tiền tố vào id (và
 * aria-describedby) → `user-content-fn-1`; bước này đưa neo `#fn-1` ↔ `#fnref-1` về
 * `#user-content-…`. Không đổi gì nếu id gốc tồn tại (vd. id heading `h-…` do rehypeEnhance gắn)
 * hoặc không có phần tử đích. Id vẫn luôn mang tiền tố: chỉ href đổi, và vẫn là neo `#…` trong trang.
 */
export function rehypeClobberedLinks(options: { prefix: string }) {
  const { prefix } = options;
  return (tree: Root) => {
    if (!prefix) return;
    const ids = new Set<string>();
    walk(tree, (el) => {
      const id = el.properties.id;
      if (typeof id === 'string' && id !== '') ids.add(id);
    });
    if (ids.size === 0) return;
    walk(tree, (el) => {
      if (el.tagName !== 'a') return;
      const href = el.properties.href;
      if (typeof href !== 'string' || !href.startsWith('#') || href.length < 2) return;
      const target = href.slice(1);
      if (ids.has(target)) return;
      if (ids.has(prefix + target)) el.properties.href = `#${prefix}${target}`;
    });
  };
}

function walk(parent: Parent, visit: (el: Element) => void): void {
  for (const node of parent.children) {
    if (node.type !== 'element') continue;
    visit(node);
    walk(node, visit);
  }
}

export function textOf(node: Element): string {
  let out = '';
  for (const child of node.children) {
    if (child.type === 'text') out += child.value;
    else if (child.type === 'element') out += textOf(child);
  }
  return out;
}

function markCallout(blockquote: Element): void {
  const first = blockquote.children.find((child): child is Element => child.type === 'element');
  if (!first || first.tagName !== 'p') return;
  const lead = first.children[0];
  if (!lead || lead.type !== 'text') return;
  const match = CALLOUT_MARKER.exec(lead.value);
  if (!match) return;
  blockquote.properties.dataCallout = (match[1] ?? 'note').toLowerCase();
  lead.value = lead.value.slice(match[0].length);
  // "[!NOTE]" đứng một mình (dòng sau là đoạn mới) hoặc dòng sau bắt đầu bằng <br>: dọn phần thừa.
  if (lead.value === '') {
    first.children.shift();
    const next = first.children[0];
    if (next?.type === 'element' && next.tagName === 'br') first.children.shift();
    if (next?.type === 'text') next.value = next.value.replace(/^\r?\n/, '');
  }
  const empty = first.children.every((c) => c.type === 'text' && c.value.trim() === '');
  if (empty) blockquote.children.splice(blockquote.children.indexOf(first), 1);
}
