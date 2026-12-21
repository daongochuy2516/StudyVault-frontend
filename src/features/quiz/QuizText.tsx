import { MarkdownView } from '../../components/MarkdownView';
import { cx } from '../../components/ui';
import { highlight } from '../../lib/text';
import { markdownToPlainText } from '../space/plainText';
import { isPlainText } from './util';

export interface QuizTextProps {
  md: string;
  /** Đang tìm: hiện chữ thường có tô sáng từ khớp (không dấu) thay cho Markdown. */
  query?: string;
  /** Đề câu hỏi (chữ to hơn) hay phương án / giải thích. */
  variant?: 'stem' | 'body';
  className?: string;
}

/**
 * Nội dung do người soạn viết (đề, phương án, giải thích). Markdown luôn đi qua MarkdownView, bản gọn
 * có vẽ Mermaid (batch E). Ảnh `asset:` lấy URL từ MarkdownAssetsProvider của trang (trình làm quiz,
 * trình soạn); không có provider thì ảnh bị bỏ.
 */
export function QuizText({ md, query, variant = 'body', className }: QuizTextProps) {
  const base = variant === 'stem' ? 'text-base sm:text-lg' : 'text-sm sm:text-base';
  const q = query?.trim();
  // Chỉ chuyển sang chữ thường khi thật sự có chỗ khớp: phần không khớp (giải thích, câu tìm
  // theo số) vẫn hiện Markdown đầy đủ (công thức, code).
  const segments = q ? highlight(markdownToPlainText(md), q) : null;
  if (segments?.some((s) => s.match)) {
    return (
      <div className={cx(base, 'break-words text-text', className)}>
        {segments.map((s, i) =>
          s.match ? (
            <mark key={i} className="rounded bg-warning/25 px-0.5 text-text">
              {s.text}
            </mark>
          ) : (
            <span key={i}>{s.text}</span>
          ),
        )}
      </div>
    );
  }
  if (isPlainText(md)) {
    return <div className={cx(base, 'break-words text-text', className)}>{md}</div>;
  }
  return (
    <MarkdownView compact diagrams className={cx(base, className)}>
      {md}
    </MarkdownView>
  );
}
