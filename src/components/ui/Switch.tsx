import { useId, type ReactNode } from 'react';
import { cx } from './cx';

export interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  disabled?: boolean;
  id?: string;
  className?: string;
}

export function Switch({
  checked,
  onChange,
  label,
  description,
  disabled = false,
  id,
  className,
}: SwitchProps) {
  const autoId = useId();
  const switchId = id ?? autoId;
  const labelId = `${switchId}-label`;
  const descriptionId = description ? `${switchId}-description` : undefined;

  return (
    <div className={cx('flex min-h-11 items-center justify-between gap-4 sm:min-h-9', className)}>
      <div className={cx('min-w-0 flex-1', disabled ? 'opacity-50' : null)}>
        {/* <label htmlFor> trỏ vào <button>: bấm vào chữ cũng bật / tắt được. */}
        <label
          id={labelId}
          htmlFor={switchId}
          className={cx(
            'block text-sm text-text',
            disabled ? 'cursor-not-allowed' : 'cursor-pointer',
          )}
        >
          {label}
        </label>
        {description && (
          <p id={descriptionId} className="text-sm text-muted">
            {description}
          </p>
        )}
      </div>
      <button
        id={switchId}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={labelId}
        aria-describedby={descriptionId}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx(
          // before: nới vùng chạm lên 44px trên mobile mà không làm công tắc to ra.
          "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border-2 border-transparent transition-colors before:absolute before:-inset-x-1 before:-inset-y-2.5 before:content-[''] disabled:cursor-not-allowed disabled:opacity-50 sm:before:hidden",
          // Track tắt dùng muted chứ không dùng border: border quá nhạt, không đạt tương phản 3:1 với nút trắng.
          checked ? 'bg-accent' : 'bg-muted',
        )}
      >
        <span
          aria-hidden="true"
          className={cx(
            'pointer-events-none block size-5 rounded-full bg-surface shadow transition-transform',
            checked ? 'translate-x-5' : 'translate-x-0',
          )}
        />
      </button>
    </div>
  );
}
