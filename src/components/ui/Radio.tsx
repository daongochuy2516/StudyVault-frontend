import { useId, type KeyboardEvent, type ReactNode } from 'react';
import { cx } from './cx';
import { useRadioContext } from './radioContext';

/**
 * Mũi tên chuyển sang radio kế tiếp trong cùng nhóm (vòng tròn) và chọn luôn. Đặt trên từng radio
 * thay vì trên radiogroup vì container không nhận focus, sự kiện phím luôn bắt đầu từ một radio.
 */
function moveWithArrow(event: KeyboardEvent<HTMLButtonElement>) {
  const forward = event.key === 'ArrowDown' || event.key === 'ArrowRight';
  const backward = event.key === 'ArrowUp' || event.key === 'ArrowLeft';
  if (!forward && !backward) return;
  const group = event.currentTarget.closest('[role="radiogroup"]');
  const radios = Array.from(
    group?.querySelectorAll<HTMLButtonElement>('[role="radio"]:not(:disabled)') ?? [],
  );
  if (radios.length === 0) return;
  event.preventDefault();
  const current = radios.indexOf(event.currentTarget);
  const next = radios[(current + (forward ? 1 : -1) + radios.length) % radios.length];
  next?.focus();
  next?.click();
}

export interface RadioProps {
  value: string;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  className?: string;
}

/** Một lựa chọn trong RadioGroup; kiểu ("default" hay "card") lấy từ nhóm cha. */
export function Radio({ value, label, description, disabled = false, className }: RadioProps) {
  const group = useRadioContext();
  const checked = group.value === value;
  const isDisabled = disabled || group.disabled;
  const labelId = useId();
  const descriptionId = useId();
  const card = group.variant === 'card';

  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      aria-labelledby={labelId}
      aria-describedby={description ? descriptionId : undefined}
      disabled={isDisabled}
      onClick={() => {
        if (!checked) group.select(value);
      }}
      onKeyDown={moveWithArrow}
      className={cx(
        'flex w-full items-start gap-3 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50',
        card ? 'rounded-xl border p-3 sm:p-4' : 'min-h-11 rounded-lg py-2.5 sm:min-h-0 sm:py-1',
        card && checked ? 'border-accent bg-accent-soft' : null,
        card && !checked ? 'border-border bg-surface hover:bg-surface-2' : null,
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cx(
          'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors',
          checked ? 'border-accent' : 'border-muted',
        )}
      >
        <span className={cx('size-2.5 rounded-full bg-accent', checked ? null : 'invisible')} />
      </span>
      <span className="min-w-0 flex-1">
        <span id={labelId} className={cx('block text-sm text-text', card ? 'font-medium' : null)}>
          {label}
        </span>
        {description && (
          <span id={descriptionId} className="mt-0.5 block text-sm text-muted">
            {description}
          </span>
        )}
      </span>
    </button>
  );
}
