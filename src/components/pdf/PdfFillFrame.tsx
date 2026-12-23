import type { ReactNode } from 'react';
import { cx } from '../ui/cx';

/** Trình xem phủ cả cửa sổ: nút quay lại và nhãn đi kèm tiêu đề nằm ngay trên thanh công cụ. */
export interface PdfFill {
  back: ReactNode;
  badge?: ReactNode;
}

export const FILL_CLASS = 'flex min-h-0 flex-1 flex-col overflow-hidden bg-surface-2';

/**
 * Nút quay lại + tiêu đề trang. Từ 1024px hoà vào thanh công cụ (tiêu đề đứng sau nút thanh bên);
 * hẹp hơn thì là một hàng riêng phía trên, thanh công cụ không đủ chỗ.
 */
export function PdfFillHeading({
  fill,
  title,
  className,
}: {
  fill: PdfFill;
  title: string;
  className?: string;
}) {
  return (
    <div className={cx('flex min-w-0 basis-full items-center gap-1 lg:contents', className)}>
      {fill.back}
      <div className="flex min-w-0 flex-1 items-center gap-2 px-1 lg:order-1">
        <h1 className="truncate text-sm font-medium text-text">{title}</h1>
        {fill.badge}
      </div>
    </div>
  );
}

/** Khung cùng kiểu khi chưa có trình xem (đang tải, lỗi, không có file): vẫn có đường quay lại. */
export function PdfFillFrame({
  fill,
  title,
  children,
}: {
  fill: PdfFill;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className={FILL_CLASS}>
      <div className="flex min-h-11 items-center border-b border-border bg-surface px-1 py-1 sm:px-2">
        <PdfFillHeading fill={fill} title={title} />
      </div>
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto p-4">
        {children}
      </div>
    </div>
  );
}
