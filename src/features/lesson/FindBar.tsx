import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { useId, type KeyboardEvent, type Ref } from 'react';
import { IconButton, cx } from '../../components/ui';
import { t } from '../../i18n/t';
import type { FindInLesson } from './useFindInLesson';

export interface FindBarProps {
  find: FindInLesson;
  ref?: Ref<HTMLInputElement>;
  /** Vị trí `top-*` (dưới header của app, hoặc sát mép khi toàn màn hình). */
  className?: string;
}

/** Ô tìm trong bài, nổi ở góc trên bên phải như ô tìm của trình duyệt. */
export function FindBar({ find, ref, className }: FindBarProps) {
  const inputId = useId();
  const statusId = useId();
  const hasQuery = find.query.trim() !== '';
  const status = !hasQuery
    ? ''
    : find.total === 0
      ? t('lessonReader.find.none')
      : t('lessonReader.find.count', { current: find.current + 1, total: find.total });

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      if (e.shiftKey) find.prev();
      else find.next();
    } else if (e.key === 'Escape') {
      // preventDefault: lớp phủ toàn màn hình giả không thoát theo.
      e.preventDefault();
      find.close();
    }
  };

  return (
    <div
      role="search"
      className={cx(
        'fixed right-2 z-40 flex w-[min(26rem,calc(100vw-1rem))] items-center gap-1 rounded-xl border border-border bg-surface p-1 shadow-lg sm:right-4 print:hidden',
        className,
      )}
    >
      <label htmlFor={inputId} className="sr-only">
        {t('lessonReader.find.label')}
      </label>
      <Search className="ml-2 size-4 shrink-0 text-muted" aria-hidden="true" />
      <input
        ref={ref}
        id={inputId}
        type="search"
        autoComplete="off"
        spellCheck={false}
        enterKeyHint="search"
        placeholder={t('lessonReader.find.placeholder')}
        value={find.query}
        onChange={(e) => find.setQuery(e.target.value)}
        onKeyDown={onKeyDown}
        aria-describedby={statusId}
        className="sv-search-input h-11 min-w-0 flex-1 bg-transparent px-1 text-base text-text outline-none placeholder:text-muted sm:h-9 sm:text-sm"
      />
      <span
        id={statusId}
        role="status"
        className={cx(
          'shrink-0 px-1 text-xs tabular-nums',
          hasQuery && find.total === 0 ? 'text-danger' : 'text-muted',
        )}
      >
        {status}
      </span>
      <IconButton
        size="sm"
        label={t('lessonReader.find.prev')}
        icon={<ChevronUp className="size-4" aria-hidden="true" />}
        disabled={find.total === 0}
        onClick={find.prev}
      />
      <IconButton
        size="sm"
        label={t('lessonReader.find.next')}
        icon={<ChevronDown className="size-4" aria-hidden="true" />}
        disabled={find.total === 0}
        onClick={find.next}
      />
      <IconButton
        size="sm"
        label={t('lessonReader.find.close')}
        icon={<X className="size-4" aria-hidden="true" />}
        onClick={find.close}
      />
    </div>
  );
}
