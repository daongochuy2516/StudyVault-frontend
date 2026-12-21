import type { Element, ElementContent, Root, RootContent } from 'hast';
import {
  BASE64URL_RE,
  encodeBase64Url,
  formatQuizRefs,
  ITEM_SLUG_RE,
  scanQuizBlocks,
  type QuizBlock,
} from '../../formats/quizBlocks';

/*
  Khối `:::quiz` trong bài học (P6-16, 07 §2.7, D-46) → phần tử <sv-quiz> → <QuizEmbed>.

  1. preprocessQuizEmbeds (trước remark, chỉ trình đọc / xem trước bài học): quét theo dòng, bỏ qua
     code fence (formats/quizBlocks), thay mỗi khối bằng một khối HTML riêng (dòng trống, thẻ mở,
     thẻ đóng, dòng trống; giữ tiền tố trích dẫn `> ` và khoảng thụt):
        <sv-quiz data-sv="<nonce>" data-item="slug" data-ref="p1/12,p1/13">
        </sv-quiz>
     hoặc data-inline="<base64url của JSON>", hoặc data-error="<mã>" khi khối hỏng. Số dòng có thể
     đổi: Markdown.tsx tính id heading từ CHÍNH văn bản đã xử lý (khối :::quiz không chứa heading,
     svlf.listHeadings bỏ qua dòng của khối nên chuỗi slug giống mục lục đã lưu).
  2. rehypeQuizEmbeds (trước rehypeAllowlistRaw / rehype-raw): nút HTML thô đúng dạng trên VÀ đúng
     nonce của lần render mới thành phần tử `sv-quiz`; thuộc tính kiểm lại bằng regex. Người soạn
     tự gõ <sv-quiz> (không biết nonce) thì nút đó đi tiếp như HTML thô thường và bị
     rehypeAllowlistRaw bỏ (thẻ không trong danh sách cho phép).
  3. rehype-sanitize (schema ở Markdown.tsx) chỉ cho thẻ sv-quiz với bốn thuộc tính, mỗi thuộc
     tính một regex (QUIZ_EMBED_ATTRIBUTES). Không HTML nào từ data-inline được chèn: QuizEmbed giải
     mã, JSON.parse, kiểm bằng zod (schema câu hỏi SVQF) rồi hiện đề / phương án qua Markdown gọn.
*/

/** Regex của từng thuộc tính sv-quiz (sanitize và rehypeQuizEmbeds dùng chung). */
export const QUIZ_EMBED_PATTERNS = {
  dataItem: /^[a-z0-9]+(?:-[a-z0-9]+)*$/,
  dataRef: /^[a-z0-9_-]{1,32}\/\d{1,5}(?:,[a-z0-9_-]{1,32}\/\d{1,5}){0,49}$/,
  dataInline: /^[A-Za-z0-9_-]+$/,
  dataError: /^[a-z_]{1,32}$/,
} as const;

export type QuizEmbedAttribute = keyof typeof QUIZ_EMBED_PATTERNS;

/** Định nghĩa thuộc tính cho schema rehype-sanitize: `[tên, regex]`. */
export const QUIZ_EMBED_ATTRIBUTES: [QuizEmbedAttribute, RegExp][] = (
  Object.keys(QUIZ_EMBED_PATTERNS) as QuizEmbedAttribute[]
).map((k) => [k, QUIZ_EMBED_PATTERNS[k]]);

export const QUIZ_EMBED_TAG = 'sv-quiz';

/** Nonce ngẫu nhiên cho một lần dựng Markdown (chữ + số). */
export function createEmbedNonce(): string {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function attrsOf(block: QuizBlock): string {
  if (block.kind === 'ref') {
    return `data-item="${block.item}" data-ref="${formatQuizRefs(block.refs)}"`;
  }
  if (block.kind === 'inline') return `data-inline="${encodeBase64Url(block.json)}"`;
  return `data-error="${block.error}"`;
}

/** Thay các khối `:::quiz` bằng khối HTML <sv-quiz> (xem chú thích đầu file). */
export function preprocessQuizEmbeds(md: string, nonce: string): string {
  const blocks = scanQuizBlocks(md);
  if (blocks.length === 0) return md;
  const lines = md.split('\n');
  const out: string[] = [];
  let at = 0;
  for (const block of blocks) {
    out.push(...lines.slice(at, block.start));
    const quote = block.prefix.trimEnd();
    const lead = block.prefix + block.indent;
    out.push(
      quote,
      `${lead}<${QUIZ_EMBED_TAG} data-sv="${nonce}" ${attrsOf(block)}>`,
      `${lead}</${QUIZ_EMBED_TAG}>`,
      quote,
    );
    at = block.end;
  }
  out.push(...lines.slice(at));
  return out.join('\n');
}

const RAW_EMBED_RE = /^\s*<sv-quiz((?:\s+data-[a-z]+="[^"<>]*")*)\s*>\s*<\/sv-quiz>\s*$/;
const RAW_ATTR_RE = /\s+data-([a-z]+)="([^"<>]*)"/g;

const ATTR_NAMES: Record<string, QuizEmbedAttribute> = {
  item: 'dataItem',
  ref: 'dataRef',
  inline: 'dataInline',
  error: 'dataError',
};

/** Một nút HTML thô → phần tử sv-quiz, hoặc null nếu không phải khối do preprocess sinh ra. */
export function embedFromRaw(value: string, nonce: string): Element | null {
  const m = RAW_EMBED_RE.exec(value);
  if (!m) return null;
  const attrs = new Map<string, string>();
  for (const a of (m[1] ?? '').matchAll(RAW_ATTR_RE)) attrs.set(a[1] ?? '', a[2] ?? '');
  if (attrs.get('sv') !== nonce) return null;
  const properties: Record<string, string> = {};
  for (const [name, attr] of attrs) {
    const key = ATTR_NAMES[name];
    if (!key) continue;
    if (!QUIZ_EMBED_PATTERNS[key].test(attr)) return errorEmbed();
    properties[key] = attr;
  }
  const kinds = ['dataItem', 'dataInline', 'dataError'].filter((k) => k in properties);
  const valid =
    kinds.length === 1 &&
    (properties.dataItem === undefined ||
      (ITEM_SLUG_RE.test(properties.dataItem) && properties.dataRef !== undefined)) &&
    (properties.dataInline === undefined || BASE64URL_RE.test(properties.dataInline));
  if (!valid) return errorEmbed();
  return { type: 'element', tagName: QUIZ_EMBED_TAG, properties, children: [] };
}

function errorEmbed(): Element {
  return {
    type: 'element',
    tagName: QUIZ_EMBED_TAG,
    properties: { dataError: 'syntax' },
    children: [],
  };
}

type Parent = Root | Element;

/** Trước rehype-raw: đổi nút HTML thô của khối :::quiz (đúng nonce) thành phần tử sv-quiz. */
export function rehypeQuizEmbeds(options: { nonce: string }) {
  return (tree: Root) => {
    replaceRaw(tree, options.nonce);
  };
}

function replaceRaw(parent: Parent, nonce: string): void {
  const children = parent.children as Array<RootContent | ElementContent>;
  for (let i = 0; i < children.length; i++) {
    const node = children[i];
    if (!node) continue;
    if (node.type === 'raw') {
      const el = embedFromRaw(node.value, nonce);
      if (el) children[i] = el;
    } else if (node.type === 'element') {
      replaceRaw(node, nonce);
    }
  }
}
