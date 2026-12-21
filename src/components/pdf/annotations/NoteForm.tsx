import { useEffect, useId, useRef, useState } from 'react';
import { ANNOTATION_LIMITS } from '../../../api/annotations';
import { t } from '../../../i18n/t';
import { Button } from '../../ui/Button';
import { cx } from '../../ui/cx';
import { inputClass } from '../../ui/fieldStyles';

export interface NoteFormProps {
  initial?: string | null;
  busy?: boolean;
  /** Lưu: chữ đã cắt khoảng trắng hai đầu; rỗng = bỏ ghi chú. */
  onSave: (note: string) => void;
  onCancel: () => void;
  /** Hiện nút "Bỏ ghi chú" (đoạn đang có ghi chú). */
  onRemove?: () => void;
  autoFocus?: boolean;
  className?: string;
}

/** Ô soạn ghi chú (chữ thường, tối đa 5000 ký tự). Ctrl / Cmd + Enter lưu, Esc huỷ. */
export function NoteForm({
  initial,
  busy,
  onSave,
  onCancel,
  onRemove,
  autoFocus = true,
  className,
}: NoteFormProps) {
  const [value, setValue] = useState(initial ?? '');
  const id = useId();
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!autoFocus) return;
    const el = ref.current;
    if (!el) return;
    el.focus({ preventScroll: true });
    el.setSelectionRange(el.value.length, el.value.length);
  }, [autoFocus]);

  const max = ANNOTATION_LIMITS.noteMd;
  return (
    <form
      className={cx('flex flex-col gap-2', className)}
      onSubmit={(e) => {
        e.preventDefault();
        onSave(value.trim());
      }}
    >
      <label htmlFor={id} className="text-sm font-medium text-text">
        {t('annot.note.label')}
      </label>
      <textarea
        ref={ref}
        id={id}
        value={value}
        maxLength={max}
        rows={4}
        placeholder={t('annot.note.placeholder')}
        aria-describedby={`${id}-len`}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            onSave(value.trim());
          } else if (e.key === 'Escape') {
            e.preventDefault();
            e.stopPropagation();
            onCancel();
          }
        }}
        className={cx(inputClass, 'min-h-24 resize-y py-2')}
      />
      <div className="flex flex-wrap items-center gap-2">
        <span id={`${id}-len`} className="me-auto text-xs text-muted tabular-nums">
          {t('annot.note.length', { n: value.length, max })}
          <span className="max-sm:hidden"> · {t('annot.note.hint')}</span>
        </span>
        {onRemove && (
          <Button type="button" size="sm" variant="ghost" onClick={onRemove} disabled={busy}>
            {t('annot.note.remove')}
          </Button>
        )}
        <Button type="button" size="sm" variant="ghost" onClick={onCancel} disabled={busy}>
          {t('annot.note.cancel')}
        </Button>
        <Button type="submit" size="sm" loading={busy}>
          {t('annot.note.save')}
        </Button>
      </div>
    </form>
  );
}
