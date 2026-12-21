import { ShieldCheck } from 'lucide-react';
import { Link } from 'react-router';
import { cx } from '../../components/ui';
import { t } from '../../i18n/t';

/**
 * Dòng quyền riêng tư (P5-10c, D-20): admin xem được lịch sử làm bài. Dùng ở /me và hộp thoại
 * "Dữ liệu của tôi" của quiz; `bordered` = khung viền (trên trang), không viền trong hộp thoại.
 */
export function PrivacyNotice({ bordered = true }: { bordered?: boolean }) {
  return (
    <p
      className={cx(
        'flex items-start gap-2 rounded-xl bg-surface-2 p-3 text-sm text-muted',
        bordered && 'border border-border',
      )}
    >
      <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
      <span>
        {t('progress.privacy')}{' '}
        <Link
          to="/help#du-lieu"
          // Dưới 640px: đệm dọc 12px bù bằng lề âm → vùng chạm cao 44px mà dòng chữ không giãn ra.
          className="-my-3 inline-block py-3 font-medium text-accent underline-offset-2 hover:underline sm:my-0 sm:py-0"
        >
          {t('progress.privacyMore')}
        </Link>
      </span>
    </p>
  );
}
