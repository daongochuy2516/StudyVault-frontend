import type { ComponentProps, ReactNode } from 'react';
import { cx } from './cx';
import { Field } from './Field';
import { inputClass } from './fieldStyles';

export interface TextFieldProps extends Omit<ComponentProps<'input'>, 'id'> {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  id?: string;
  /** Phần tử đè lên mép phải ô (nút hiện mật khẩu, nút xoá…). */
  trailing?: ReactNode;
  /** Link / nút nhỏ cuối hàng nhãn (xem Field). */
  labelAction?: ReactNode;
  fieldClassName?: string;
}

export function TextField({
  label,
  hint,
  error,
  id,
  required,
  trailing,
  labelAction,
  className,
  fieldClassName,
  ...rest
}: TextFieldProps) {
  return (
    <Field
      label={label}
      hint={hint}
      error={error}
      required={required}
      id={id}
      className={fieldClassName}
      labelAction={labelAction}
    >
      {(control) => (
        <div className="relative">
          <input
            {...control}
            {...rest}
            className={cx(
              inputClass,
              'h-11 sm:h-(--control-h)',
              trailing ? 'pr-12' : null,
              className,
            )}
          />
          {trailing && (
            <div className="absolute inset-y-0 right-0 flex items-center sm:right-1">
              {trailing}
            </div>
          )}
        </div>
      )}
    </Field>
  );
}
