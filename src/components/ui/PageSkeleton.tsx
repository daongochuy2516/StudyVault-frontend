import { t } from '../../i18n/t';
import { cx } from './cx';

export type PageSkeletonVariant = 'list' | 'detail' | 'grid';

export interface PageSkeletonProps {
  variant?: PageSkeletonVariant;
  className?: string;
}

const block = 'animate-pulse rounded-lg bg-surface-2';

/** Khung chờ có hình dạng gần với trang thật để bố cục không nhảy khi dữ liệu về. */
export function PageSkeleton({ variant = 'list', className }: PageSkeletonProps) {
  return (
    <div role="status" aria-busy="true" className={cx('flex flex-col gap-4', className)}>
      <span className="sr-only">{t('ui.loading')}</span>
      <div className={cx(block, 'h-8 w-1/2 max-w-xs')} aria-hidden="true" />
      {variant === 'list' && (
        <div className="flex flex-col gap-2" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className={cx(block, 'h-16 w-full')} />
          ))}
        </div>
      )}
      {variant === 'grid' && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((i) => (
            <div key={i} className={cx(block, 'h-36 w-full rounded-2xl')} />
          ))}
        </div>
      )}
      {variant === 'detail' && (
        <div className="flex flex-col gap-3" aria-hidden="true">
          <div className={cx(block, 'h-4 w-3/4')} />
          <div className={cx(block, 'h-4 w-full')} />
          <div className={cx(block, 'h-4 w-5/6')} />
          <div className={cx(block, 'mt-2 h-48 w-full rounded-2xl')} />
          <div className={cx(block, 'h-4 w-2/3')} />
        </div>
      )}
    </div>
  );
}
