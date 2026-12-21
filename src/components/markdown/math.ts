import type { Element, Root } from 'hast';
import rehypeKatex, { type Options as KatexOptions } from 'rehype-katex';
import type { Options as MarkdownOptions } from 'react-markdown';
import { t } from '../../i18n/t';
import 'katex/dist/katex.min.css';

/*
  Chunk lười của KaTeX (P2-40): chỉ tải (kèm CSS và font) khi nội dung có công thức.
  Font KaTeX được Vite đóng gói từ gói katex và phục vụ cùng origin (CSP font-src 'self' data:).
  Chạy SAU rehype-sanitize: sanitize chỉ để lại <code class="language-math math-*"> từ
  remark-math, KaTeX biến chúng thành markup của chính nó (không qua sanitize nên phải giữ
  trust: false để \href, \url, \htmlClass… không sinh link hay thuộc tính tuỳ ý).
*/

const katexOptions: KatexOptions = {
  trust: false,
  strict: 'ignore',
  // TeX sai: hiện nguyên văn bằng màu token danger thay vì ném lỗi.
  errorColor: 'var(--danger)',
  // Chặn công thức cố tình phình to (\rule{1000em}…). Macro đệ quy đã bị chặn bởi maxExpand
  // mặc định (1000): đừng hạ thấp, vì lệnh dựng sẵn như \le, \dots, \iff cũng tính là một lần
  // mở macro, công thức dài hợp lệ (~30 vế) đã vượt 200.
  maxSize: 20,
  maxExpand: 1000,
};

/**
 * KaTeX gắn thông báo lỗi tiếng Anh vào thuộc tính title của .katex-error. Dự án dùng
 * data-tooltip thay cho title, nên đổi sang chuỗi tiếng Việt.
 */
function rehypeKatexErrorTooltip() {
  return (tree: Root) => {
    walk(tree.children);
  };
}

function walk(nodes: Root['children']): void {
  for (const node of nodes) {
    if (node.type !== 'element') continue;
    if (isKatexError(node)) {
      delete node.properties.title;
      node.properties.dataTooltip = t('content.mathError');
    }
    walk(node.children);
  }
}

function isKatexError(node: Element): boolean {
  const classes = node.properties.className;
  return Array.isArray(classes) && classes.includes('katex-error');
}

export const mathRehypePlugins: NonNullable<MarkdownOptions['rehypePlugins']> = [
  [rehypeKatex, katexOptions],
  rehypeKatexErrorTooltip,
];
