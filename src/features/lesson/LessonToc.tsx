import type { MouseEvent } from 'react';
import { cx } from '../../components/ui';
import { t } from '../../i18n/t';
import { headingId } from '../../lib/slug';

export interface TocEntryLike {
  depth: number;
  text: string;
  slug: string;
}

export interface LessonTocProps {
  toc: readonly TocEntryLike[];
  /** Slug heading đang đọc (tô đậm, aria-current). */
  active?: string | null;
  /** Bấm một mục; không truyền = để trình duyệt nhảy theo `#h-<slug>`. */
  onNavigate?: (slug: string) => void;
  className?: string;
}

/** Danh sách mục lục (heading cấp 2 và 3 đã lưu trong `toc`). Dùng ở thanh bên và bottom sheet. */
export function LessonToc({ toc, active, onNavigate, className }: LessonTocProps) {
  if (toc.length === 0) {
    return <p className={cx('text-sm text-muted', className)}>{t('lessonReader.toc.empty')}</p>;
  }
  const minDepth = Math.min(...toc.map((e) => e.depth));
  const onClick = (e: MouseEvent<HTMLAnchorElement>, slug: string) => {
    if (!onNavigate || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    onNavigate(slug);
  };
  return (
    <ol className={cx('flex flex-col gap-0.5 text-sm', className)}>
      {toc.map((entry, i) => {
        const isActive = entry.slug === active;
        return (
          <li key={`${entry.slug}-${i}`}>
            <a
              href={`#${headingId(entry.slug)}`}
              aria-current={isActive ? 'location' : undefined}
              onClick={(e) => onClick(e, entry.slug)}
              className={cx(
                'flex min-h-11 items-center rounded-lg border-l-2 py-1.5 pr-2 leading-snug transition-colors hover:bg-surface-2 hover:text-text sm:min-h-8',
                entry.depth > minDepth ? 'pl-6' : 'pl-3',
                isActive
                  ? 'border-accent bg-accent-soft font-medium text-accent'
                  : 'border-transparent text-muted',
              )}
            >
              <span className="min-w-0 break-words">{entry.text}</span>
            </a>
          </li>
        );
      })}
    </ol>
  );
}
