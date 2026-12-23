import { X } from 'lucide-react';
import { useId, useState, type KeyboardEvent } from 'react';
import { cx } from '../../../components/ui';
import { inputClass } from '../../../components/ui/fieldStyles';
import { SVQF_LIMITS } from '../../../formats/svqf';
import { t } from '../../../i18n/t';
import { normalizeForSearch } from '../../../lib/text';
import { cleanTag } from './quizEditorMeta';

export interface TagInputProps {
  label: string;
  value: readonly string[];
  onChange: (tags: string[]) => void;
  /** Thẻ đã dùng trong quiz, gợi ý bấm chọn nhanh. */
  suggestions?: readonly string[];
  hint?: string;
  error?: string | null;
}

const MAX_SUGGESTIONS = 6;

/**
 * Ô nhập thẻ dạng chip: Enter hoặc dấu phẩy để thêm, Backspace ở ô trống để gỡ thẻ cuối. Rời ô
 * (bấm Lưu, chuyển ô khác) cũng thêm chữ đang gõ để không mất thẻ chưa nhấn Enter.
 */
export function TagInput({ label, value, onChange, suggestions = [], hint, error }: TagInputProps) {
  const id = useId();
  const [text, setText] = useState('');

  const add = (raw: string) => {
    const parts = raw.split(',').map(cleanTag).filter(Boolean);
    const next = [...value];
    for (const p of parts) {
      const tag = p.slice(0, SVQF_LIMITS.tag);
      if (!next.includes(tag) && next.length < SVQF_LIMITS.tags) next.push(tag);
    }
    if (next.length !== value.length) onChange(next);
    setText('');
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if ((e.key === 'Enter' || e.key === ',') && !e.nativeEvent.isComposing) {
      e.preventDefault();
      add(text);
    } else if (e.key === 'Backspace' && text === '' && value.length > 0) {
      onChange(value.slice(0, -1));
    }
  };

  const needle = normalizeForSearch(text);
  const shown = suggestions
    .filter((s) => !value.includes(s) && (!needle || normalizeForSearch(s).includes(needle)))
    .slice(0, MAX_SUGGESTIONS);

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-text">
        {label}
      </label>
      {value.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={label}>
          {value.map((tag) => (
            <li
              key={tag}
              className="inline-flex items-center gap-0.5 rounded-full bg-accent-soft pl-3 text-sm text-accent"
            >
              {tag}
              <button
                type="button"
                onClick={() => onChange(value.filter((x) => x !== tag))}
                aria-label={t('quizAdmin.tags.remove', { tag })}
                data-tooltip={t('quizAdmin.tags.remove', { tag })}
                className="inline-flex size-11 items-center justify-center rounded-full hover:bg-surface-2 sm:size-7"
              >
                <X className="size-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        id={id}
        value={text}
        onChange={(e) => {
          const v = e.target.value;
          if (v.includes(',')) add(v);
          else setText(v);
        }}
        onKeyDown={onKeyDown}
        onBlur={() => {
          if (text.trim()) add(text);
        }}
        placeholder={t('quizAdmin.tags.placeholder')}
        aria-invalid={error ? true : undefined}
        aria-describedby={
          [error ? `${id}-error` : null, hint ? `${id}-hint` : null].filter(Boolean).join(' ') ||
          undefined
        }
        className={cx(inputClass, 'h-11 sm:h-(--control-h)')}
      />
      {shown.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-muted">{t('quizAdmin.tags.suggest')}</span>
          {shown.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => add(s)}
              className="inline-flex h-11 items-center rounded-full border border-border bg-surface px-3 text-xs text-text transition-colors hover:bg-surface-2 sm:h-7"
            >
              {s}
            </button>
          ))}
        </div>
      )}
      {error && (
        <p id={`${id}-error`} className="text-sm text-danger">
          {error}
        </p>
      )}
      {hint && (
        <p id={`${id}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}
