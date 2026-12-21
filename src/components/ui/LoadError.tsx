import { CircleAlert, RotateCw } from 'lucide-react';
import { t } from '../../i18n/t';
import { Button } from './Button';
import { cx } from './cx';

export interface LoadErrorProps {
  /** Mặc định là câu chung; truyền thông điệp cụ thể khi biết nguyên nhân (không lộ lỗi kỹ thuật). */
  message?: string;
  onRetry?: () => void;
  /** Đang tải lại (vd. query.isFetching) để nút hiện spinner thay vì bấm liên tục. */
  retrying?: boolean;
  className?: string;
}

export function LoadError({ message, onRetry, retrying = false, className }: LoadErrorProps) {
  return (
    <div
      role="alert"
      className={cx(
        'flex flex-col items-center gap-2 rounded-2xl border border-border bg-surface px-4 py-10 text-center',
        className,
      )}
    >
      <CircleAlert className="size-8 text-danger" aria-hidden="true" />
      <h2 className="text-base font-semibold text-text">{t('ui.loadError.title')}</h2>
      <p className="max-w-md text-sm text-muted">{message ?? t('ui.loadError.message')}</p>
      {onRetry && (
        <Button
          variant="secondary"
          className="mt-2"
          onClick={onRetry}
          loading={retrying}
          icon={<RotateCw className="size-4" aria-hidden="true" />}
        >
          {t('ui.loadError.retry')}
        </Button>
      )}
    </div>
  );
}
