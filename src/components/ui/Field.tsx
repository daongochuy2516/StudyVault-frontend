import { CircleAlert } from 'lucide-react';
import { useId, type ReactNode } from 'react';
import { cx } from './cx';

/** Thuộc tính Field đưa cho ô điều khiển con, trải thẳng vào input / Select. */
export interface FieldControlProps {
  id: string;
  'aria-labelledby': string;
  'aria-describedby'?: string;
  'aria-invalid'?: true;
  required?: boolean;
}

export interface FieldProps {
  label: ReactNode;
  hint?: ReactNode;
  /** Lỗi nhập liệu của riêng ô này; lỗi thao tác ghi báo qua useNotify. */
  error?: string | null;
  required?: boolean;
  id?: string;
  className?: string;
  /**
   * Link / nút nhỏ ở cuối hàng nhãn (vd. "Quên mật khẩu?"). Trong DOM đứng sau ô nhập nên phím Tab
   * vẫn vào ô trước rồi mới tới nó; chỉ vị trí hiển thị là cùng hàng với nhãn.
   */
  labelAction?: ReactNode;
  children: (control: FieldControlProps) => ReactNode;
}

/**
 * Khung nhãn + gợi ý + lỗi. Dùng render-prop để ô con nhận đúng id / aria-describedby mà không
 * phải tự nối chuỗi id ở từng chỗ dùng.
 */
export function Field({
  label,
  hint,
  error,
  required,
  id,
  className,
  labelAction,
  children,
}: FieldProps) {
  const autoId = useId();
  const controlId = id ?? autoId;
  const labelId = `${controlId}-label`;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = [errorId, hintId].filter(Boolean).join(' ') || undefined;

  const labelEl = (
    <label
      id={labelId}
      htmlFor={controlId}
      className={cx(
        'text-sm font-medium text-text',
        labelAction ? 'col-start-1 row-start-1' : null,
      )}
    >
      {label}
      {required && (
        <span className="text-danger" aria-hidden="true">
          {' *'}
        </span>
      )}
    </label>
  );
  const control = children({
    id: controlId,
    'aria-labelledby': labelId,
    'aria-describedby': describedBy,
    'aria-invalid': error ? true : undefined,
    required,
  });
  const messages = (
    <>
      {error && (
        <p
          id={errorId}
          className={cx(
            'flex items-start gap-1.5 text-sm text-danger',
            labelAction ? 'col-span-2' : null,
          )}
        >
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </p>
      )}
      {hint && (
        <p id={hintId} className={cx('text-sm text-muted', labelAction ? 'col-span-2' : null)}>
          {hint}
        </p>
      )}
    </>
  );

  if (labelAction) {
    // Lưới 2 cột: nhãn | link ở hàng 1, ô nhập trải cả hàng 2, lỗi / gợi ý tự xuống các hàng sau.
    return (
      <div className={cx('grid grid-cols-[1fr_auto] items-baseline gap-x-3 gap-y-1.5', className)}>
        {labelEl}
        <div className="col-span-2 row-start-2">{control}</div>
        <div className="col-start-2 row-start-1 text-sm">{labelAction}</div>
        {messages}
      </div>
    );
  }
  return (
    <div className={cx('flex flex-col gap-1.5', className)}>
      {labelEl}
      {control}
      {messages}
    </div>
  );
}
