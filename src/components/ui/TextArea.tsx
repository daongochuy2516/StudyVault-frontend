import type { ComponentProps, ReactNode } from 'react';
import { cx } from './cx';
import { Field } from './Field';
import { inputClass } from './fieldStyles';

export interface TextAreaProps extends Omit<ComponentProps<'textarea'>, 'id'> {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  id?: string;
  fieldClassName?: string;
}

export function TextArea({
  label,
  hint,
  error,
  id,
  required,
  className,
  fieldClassName,
  rows = 4,
  ...rest
}: TextAreaProps) {
  return (
    <Field
      label={label}
      hint={hint}
      error={error}
      required={required}
      id={id}
      className={fieldClassName}
    >
      {(control) => (
        <textarea
          {...control}
          {...rest}
          rows={rows}
          className={cx(inputClass, 'min-h-24 resize-y py-2', className)}
        />
      )}
    </Field>
  );
}
