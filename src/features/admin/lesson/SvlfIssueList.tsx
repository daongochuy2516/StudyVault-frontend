import { CircleAlert, TriangleExclamationPoint } from 'lucide-react';
import type { SvlfIssue } from '../../../formats/svlf';
import { cx } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { svlfIssueLocation, svlfIssueMessage } from './svlfIssueText';

export interface SvlfIssueListProps {
  issues: readonly SvlfIssue[];
  /** 'error' = lỗi chặn lưu; 'warning' = chỉ nhắc. */
  tone: 'error' | 'warning';
  /** Bấm vào một dòng có số dòng: nhảy tới dòng đó trong ô soạn. */
  onJump?: (line: number) => void;
  /** Thay chữ vị trí mặc định ("Dòng 12 · Thẻ 3"), vd. "Lô 2 · dòng 5" trong wizard. */
  locate?: (issue: SvlfIssue) => string;
  /** Số dòng tối đa hiện ra (còn lại gộp thành "và N mục khác"). */
  max?: number;
  className?: string;
}

/** Danh sách lỗi / cảnh báo SVLF (trình soạn bài học, wizard nhập bài học). */
export function SvlfIssueList({
  issues,
  tone,
  onJump,
  locate,
  max = 50,
  className,
}: SvlfIssueListProps) {
  if (issues.length === 0) return null;
  const shown = issues.slice(0, max);
  const Icon = tone === 'error' ? CircleAlert : TriangleExclamationPoint;
  return (
    <ul className={cx('flex flex-col gap-1', className)}>
      {shown.map((issue, i) => {
        const where = locate ? locate(issue) : svlfIssueLocation(issue);
        const content = (
          <>
            <Icon
              className={cx(
                'mt-0.5 size-4 shrink-0',
                tone === 'error' ? 'text-danger' : 'text-warning',
              )}
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1">
              {where && <span className="font-medium text-text">{where}: </span>}
              <span className="text-text">{svlfIssueMessage(issue)}</span>
            </span>
          </>
        );
        const line = issue.line;
        return (
          <li key={`${issue.code}|${issue.path}|${line ?? ''}|${i}`}>
            {onJump && line !== null ? (
              <button
                type="button"
                onClick={() => onJump(line)}
                className="flex min-h-11 w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-sm transition-colors hover:bg-surface-2 sm:min-h-0"
              >
                {content}
              </button>
            ) : (
              <p className="flex items-start gap-2 px-2 py-1.5 text-sm">{content}</p>
            )}
          </li>
        );
      })}
      {issues.length > shown.length && (
        <li className="px-2 text-sm text-muted">
          {t('lessonAdmin.issues.more', { count: issues.length - shown.length })}
        </li>
      )}
    </ul>
  );
}
