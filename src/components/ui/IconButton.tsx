import type { ComponentProps, ReactNode } from 'react';
import { cx } from './cx';
import { Spinner } from './Spinner';

export type IconButtonVariant = 'ghost' | 'secondary' | 'primary' | 'danger';
export type IconButtonSize = 'sm' | 'md';

const sizes: Record<IconButtonSize, string> = {
  sm: 'size-11 sm:size-8',
  md: 'size-11 sm:size-9',
};

const variants: Record<IconButtonVariant, string> = {
  // aria-pressed: nút bật / tắt (bút, cục tẩy, thanh bên PDF…) phải nhìn ra đang bật.
  ghost:
    'text-muted hover:bg-surface-2 hover:text-text aria-pressed:bg-accent-soft aria-pressed:text-accent',
  secondary: 'border border-border bg-surface text-text hover:bg-surface-2',
  primary: 'bg-accent text-accent-fg hover:bg-accent-hover',
  danger: 'text-danger hover:bg-surface-2',
};

export interface IconButtonProps extends Omit<
  ComponentProps<'button'>,
  'children' | 'aria-label' | 'title'
> {
  /** Bắt buộc: nút chỉ có icon thì nhãn là thứ duy nhất trình đọc màn hình đọc được. */
  label: string;
  icon: ReactNode;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  loading?: boolean;
  /** Tắt tooltip khi nhãn đã hiện cạnh nút (tránh lặp chữ). */
  noTooltip?: boolean;
}

export function IconButton({
  label,
  icon,
  variant = 'ghost',
  size = 'md',
  loading = false,
  noTooltip = false,
  disabled,
  className,
  type = 'button',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      data-tooltip={noTooltip ? undefined : label}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-lg transition-colors disabled:pointer-events-none disabled:opacity-50',
        sizes[size],
        variants[variant],
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner size="sm" /> : icon}
    </button>
  );
}
