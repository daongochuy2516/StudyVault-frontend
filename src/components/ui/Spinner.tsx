import { Loader2 } from 'lucide-react';
import { cx } from './cx';

export type SpinnerSize = 'sm' | 'md' | 'lg';

const sizes: Record<SpinnerSize, string> = {
  sm: 'size-4',
  md: 'size-5',
  lg: 'size-8',
};

export interface SpinnerProps {
  size?: SpinnerSize;
  /** Có label thì spinner tự báo cho trình đọc màn hình; không có thì chỉ là trang trí. */
  label?: string;
  className?: string;
}

export function Spinner({ size = 'md', label, className }: SpinnerProps) {
  const icon = (
    <Loader2 className={cx('animate-spin', sizes[size], className)} aria-hidden="true" />
  );
  if (!label) return icon;
  return (
    <span role="status" className="inline-flex items-center">
      {icon}
      <span className="sr-only">{label}</span>
    </span>
  );
}
