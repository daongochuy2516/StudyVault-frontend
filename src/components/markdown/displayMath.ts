import type { Parent, Root, RootContent } from 'mdast';

/*
  `$$…$$` viết trên MỘT dòng và đứng riêng thành một đoạn → công thức khối.

  remark-math chỉ coi là khối khi `$$` nằm riêng một dòng (mở và đóng); `$$x$$` trên một dòng bị
  coi là công thức trong dòng (chữ nhỏ, căn trái, \sum để chỉ số bên cạnh). Nhưng chính ví dụ SVLF
  (07 §2) và các prompt mẫu bài học viết công thức khối kiểu một dòng đó, nên Claude trả về như vậy.
  GitHub cũng hiển thị dạng này thành khối. Chỉ đổi khi cả đoạn chỉ có một công thức viết bằng
  `$$`: `$$x$$` lẫn giữa câu vẫn là công thức trong dòng.

  Chạy sau remark-math: chỉ đổi class mà remark-math gắn sẵn (math-inline → math-display), rehype-
  sanitize giữ class này và rehype-katex dựng chế độ display.
*/

interface MathData {
  hProperties?: { className?: unknown };
}

export function remarkDisplayMath() {
  return (tree: Root, file: { value?: unknown }) => {
    const source = typeof file.value === 'string' ? file.value : String(file.value ?? '');
    walk(tree, source);
  };
}

function walk(node: Parent, source: string): void {
  for (const child of node.children as RootContent[]) {
    if (child.type === 'paragraph') {
      promote(child.children, source);
      continue;
    }
    if ('children' in child) walk(child, source);
  }
}

function promote(children: readonly RootContent[], source: string): void {
  if (children.length !== 1) return;
  const only = children[0];
  if (only?.type !== 'inlineMath') return;
  const start = only.position?.start.offset;
  if (start === undefined || !source.startsWith('$$', start)) return;
  const data = only.data as MathData | undefined;
  const props = data?.hProperties;
  if (!props || !Array.isArray(props.className)) return;
  props.className = props.className.map((c: unknown) => (c === 'math-inline' ? 'math-display' : c));
}
