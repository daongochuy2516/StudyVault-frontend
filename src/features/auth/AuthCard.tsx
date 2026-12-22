import type { ReactNode } from 'react';

/** Khung chung của /login và /signup: thẻ giữa trang, hẹp để form dễ đọc trên cả điện thoại. */
export function AuthCard({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="mx-auto w-full max-w-sm sm:py-8">
      <section className="rounded-2xl border border-border bg-surface p-5 sm:p-6">
        <h1 className="text-2xl font-semibold text-text">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
        <div className="mt-6">{children}</div>
      </section>
      {footer && <div className="mt-4 text-center text-sm text-muted">{footer}</div>}
    </div>
  );
}

/** Link nội dòng nhưng đủ 44px chiều cao dưới 640px (vùng chạm). */
export const inlineLinkClass =
  'inline-flex min-h-11 items-center rounded font-medium text-accent underline-offset-4 hover:underline sm:min-h-0';
