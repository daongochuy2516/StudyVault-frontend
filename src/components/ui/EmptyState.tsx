import type { ReactNode } from 'react';
import { cx } from './cx';

export interface EmptyStateProps {
  /** Icon lucide, ví dụ `<Inbox className="size-6" aria-hidden="true" />`. */
  icon?: ReactNode;
  title: ReactNode;
  body?: ReactNode;
  action?: ReactNode;
  className?: string;
}

export function EmptyState({ icon, title, body, action, className }: EmptyStateProps) {
  return (
    <div
      className={cx(
        'flex flex-col items-center gap-2 rounded-2xl border border-dashed border-border px-4 py-12 text-center',
        className,
      )}
    >
      {icon && (
        <div className="mb-1 flex size-12 items-center justify-center rounded-full bg-accent-soft text-accent">
          {icon}
        </div>
      )}
      <h2 className="text-base font-semibold text-text">{title}</h2>
      {body && <p className="max-w-md text-sm text-muted">{body}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}
