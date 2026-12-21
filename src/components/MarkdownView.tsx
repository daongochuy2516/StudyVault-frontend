import { lazy, Suspense } from 'react';
import type { MarkdownProps } from './Markdown';

// Bộ Markdown (react-markdown + remark-gfm + rehype-sanitize) nặng gần bằng phần còn lại của
// trang học, nên tải lười: trang chủ và màn khoá không mô tả không phải tải nó.
const MarkdownImpl = lazy(() => import('./Markdown').then((m) => ({ default: m.Markdown })));

/** Dùng thay `Markdown` trong trang. Lúc chờ tải hiện chữ thô (đã an toàn: React tự escape). */
export function MarkdownView(props: MarkdownProps) {
  return (
    <Suspense
      fallback={
        <div
          className={['whitespace-pre-line text-muted', props.className].filter(Boolean).join(' ')}
        >
          {props.children}
        </div>
      }
    >
      <MarkdownImpl {...props} />
    </Suspense>
  );
}
