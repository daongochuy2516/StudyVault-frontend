import { Check, Minus } from 'lucide-react';
import { useEffect, useId, useRef, type ComponentProps, type ReactNode } from 'react';
import { cx } from './cx';

export interface CheckboxProps extends Omit<
  ComponentProps<'input'>,
  'type' | 'checked' | 'onChange' | 'children' | 'ref'
> {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: ReactNode;
  description?: ReactNode;
  /** Trạng thái "một phần" (vd. chọn một số mục trong nhóm). */
  indeterminate?: boolean;
}

/**
 * Giữ input checkbox thật (ẩn khỏi mắt, không ẩn khỏi trình đọc màn hình) để có sẵn bàn phím,
 * form và trạng thái mixed; chỉ thay phần nhìn thấy.
 */
export function Checkbox({
  checked,
  onChange,
  label,
  description,
  indeterminate = false,
  disabled,
  id,
  className,
  ...rest
}: CheckboxProps) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const descriptionId = description ? `${inputId}-description` : undefined;
  const inputRef = useRef<HTMLInputElement>(null);
  const on = checked || indeterminate;

  // indeterminate chỉ đặt được qua thuộc tính DOM, không có attribute HTML tương ứng.
  useEffect(() => {
    if (inputRef.current) inputRef.current.indeterminate = indeterminate;
  }, [indeterminate]);

  return (
    <label
      htmlFor={inputId}
      className={cx(
        'relative flex min-h-11 items-start gap-3 py-2.5 sm:min-h-0 sm:py-1',
        disabled ? 'cursor-not-allowed' : 'cursor-pointer',
        className,
      )}
    >
      <input
        {...rest}
        ref={inputRef}
        id={inputId}
        type="checkbox"
        checked={checked}
        disabled={disabled}
        aria-describedby={descriptionId}
        onChange={(event) => onChange(event.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={cx(
          'mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-disabled:opacity-50',
          on ? 'border-accent bg-accent text-accent-fg' : 'border-muted bg-surface',
        )}
      >
        {indeterminate ? (
          <Minus className="size-3.5" strokeWidth={3} />
        ) : checked ? (
          <Check className="size-3.5" strokeWidth={3} />
        ) : null}
      </span>
      <span className={cx('min-w-0 flex-1', disabled ? 'opacity-50' : null)}>
        <span className="block text-sm text-text">{label}</span>
        {description && (
          <span id={descriptionId} className="block text-sm text-muted">
            {description}
          </span>
        )}
      </span>
    </label>
  );
}
