import { memo, useEffect, useRef, type RefObject } from 'react';
import { cx } from '../../components/ui';
import { t } from '../../i18n/t';

export type GridStatus = 'empty' | 'answered' | 'correct' | 'wrong' | 'skipped';

export interface GridCell {
  status: GridStatus;
  flagged: boolean;
}

// Class viết nguyên chuỗi. Lưới có thể tới 1149 ô nên mỗi ô chỉ là một <button> đơn giản.
const CELL: Record<GridStatus, string> = {
  empty: 'border-border bg-surface text-muted hover:bg-surface-2',
  answered: 'border-accent bg-accent-soft text-accent',
  correct: 'border-success bg-success/15 text-success',
  wrong: 'border-danger bg-danger/15 text-danger',
  skipped: 'border-warning bg-warning/15 text-warning',
};

const STATUS_KEY = {
  empty: 'quiz.grid.empty',
  answered: 'quiz.grid.answered',
  correct: 'quiz.grid.correct',
  wrong: 'quiz.grid.wrong',
  skipped: 'quiz.grid.skipped',
} as const;

export interface QuestionGridProps {
  cells: readonly GridCell[];
  current: number;
  onJump: (index: number) => void;
  /** Luyện tập: chú thích có Đúng / Sai / Bỏ qua. */
  practice: boolean;
  /** Gắn vào ô đang ở (hộp thoại lưới câu đưa focus vào đó khi mở). */
  currentRef?: RefObject<HTMLButtonElement | null>;
}

interface GridButtonProps {
  index: number;
  status: GridStatus;
  flagged: boolean;
  isCurrent: boolean;
  onJump: (index: number) => void;
  buttonRef?: RefObject<HTMLButtonElement | null>;
}

// Mỗi thao tác chỉ đổi vài ô: ô so props nguyên thuỷ nên 1149 ô không phải vẽ lại cả loạt.
const GridButton = memo(function GridButton({
  index,
  status,
  flagged,
  isCurrent,
  onJump,
  buttonRef,
}: GridButtonProps) {
  const label = [
    t('quiz.grid.cell', { n: index + 1 }),
    t(STATUS_KEY[status]),
    flagged ? t('quiz.grid.flagged') : null,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <li>
      <button
        ref={buttonRef}
        type="button"
        aria-label={label}
        aria-current={isCurrent ? 'step' : undefined}
        data-grid-index={index}
        onClick={() => onJump(index)}
        className={cx(
          'relative flex h-11 w-full items-center justify-center rounded-lg border text-sm font-medium tabular-nums transition-colors sm:h-9',
          CELL[status],
          isCurrent ? 'ring-2 ring-ring ring-offset-2 ring-offset-surface' : null,
        )}
      >
        {index + 1}
        {flagged && (
          <span
            aria-hidden="true"
            className="absolute right-1 top-1 size-2 rounded-full bg-warning"
          />
        )}
      </button>
    </li>
  );
});

/** Lưới số câu (L12): đã làm / đánh dấu / đang ở; luyện tập tô đúng sai. */
export const QuestionGrid = memo(function QuestionGrid({
  cells,
  current,
  onJump,
  practice,
  currentRef,
}: QuestionGridProps) {
  // Lưới dài (1149 câu): đưa ô đang ở vào khung nhìn khi mở / đổi câu.
  const listRef = useRef<HTMLOListElement>(null);
  useEffect(() => {
    listRef.current
      ?.querySelector(`[data-grid-index="${current}"]`)
      ?.scrollIntoView?.({ block: 'nearest' });
  }, [current]);
  const legend: GridStatus[] = practice
    ? ['empty', 'correct', 'wrong', 'skipped']
    : ['empty', 'answered'];
  return (
    <div className="space-y-3">
      <ul className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted" aria-hidden="true">
        {legend.map((s) => (
          <li key={s} className="flex items-center gap-1.5">
            <span className={cx('size-3 rounded border', CELL[s])} />
            {t(STATUS_KEY[s])}
          </li>
        ))}
        <li className="flex items-center gap-1.5">
          <span className="size-2 rounded-full bg-warning" />
          {t('quiz.grid.flagged')}
        </li>
      </ul>
      <ol
        ref={listRef}
        className="grid grid-cols-[repeat(auto-fill,minmax(2.75rem,1fr))] gap-1.5 sm:grid-cols-[repeat(auto-fill,minmax(2.25rem,1fr))]"
      >
        {cells.map((cell, i) => (
          <GridButton
            key={i}
            index={i}
            status={cell.status}
            flagged={cell.flagged}
            isCurrent={i === current}
            onJump={onJump}
            buttonRef={i === current ? currentRef : undefined}
          />
        ))}
      </ol>
    </div>
  );
});
