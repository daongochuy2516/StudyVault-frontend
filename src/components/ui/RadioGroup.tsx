import { useLayoutEffect, useRef, type ReactNode } from 'react';
import { cx } from './cx';
import { RadioContext, type RadioVariant } from './radioContext';

export interface RadioGroupProps<T extends string> {
  value: T | null;
  onChange: (value: T) => void;
  children: ReactNode;
  /** Tên nhóm khi không có nhãn hiển thị; có nhãn thì dùng aria-labelledby. */
  label?: string;
  'aria-labelledby'?: string;
  'aria-describedby'?: string;
  variant?: RadioVariant;
  orientation?: 'vertical' | 'horizontal';
  disabled?: boolean;
  className?: string;
}

/**
 * Nhóm radio theo mẫu APG: cả nhóm là một điểm dừng Tab (roving tabindex), phím mũi tên vừa
 * chuyển focus vừa chọn (xử lý trong Radio). Tabindex đặt trực tiếp lên DOM sau mỗi render vì nhóm không biết trước
 * con nào tồn tại / bị khoá (Radio là con tự do, có thể bọc trong phần tử khác).
 */
export function RadioGroup<T extends string>({
  value,
  onChange,
  children,
  label,
  'aria-labelledby': labelledBy,
  'aria-describedby': describedBy,
  variant = 'default',
  orientation = 'vertical',
  disabled = false,
  className,
}: RadioGroupProps<T>) {
  const groupRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const radios = Array.from(
      groupRef.current?.querySelectorAll<HTMLElement>('[role="radio"]') ?? [],
    );
    let hasStop = false;
    for (const radio of radios) {
      const isStop = radio.getAttribute('aria-checked') === 'true' && !radio.matches(':disabled');
      radio.tabIndex = isStop ? 0 : -1;
      hasStop ||= isStop;
    }
    if (!hasStop) {
      const first = radios.find((radio) => !radio.matches(':disabled'));
      if (first) first.tabIndex = 0;
    }
  });

  return (
    <RadioContext value={{ value, select: (v) => onChange(v as T), variant, disabled }}>
      <div
        ref={groupRef}
        role="radiogroup"
        aria-label={labelledBy ? undefined : label}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        aria-disabled={disabled || undefined}
        aria-orientation={orientation}
        className={cx(
          'flex gap-2',
          orientation === 'vertical' ? 'flex-col' : 'flex-row flex-wrap',
          className,
        )}
      >
        {children}
      </div>
    </RadioContext>
  );
}
