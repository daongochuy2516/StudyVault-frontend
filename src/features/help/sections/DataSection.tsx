import { ShieldCheck } from 'lucide-react';
import { Link } from 'react-router';
import { useAuth } from '../../../auth/AuthContext';
import { t } from '../../../i18n/t';
import { HelpSectionFrame, type HelpSectionProps } from './HelpSectionFrame';

/** Mục "Dữ liệu của bạn" (D-20): ai xem được gì, xoá tài khoản thì mất gì. */
export function DataSection(props: HelpSectionProps) {
  const { isAccount } = useAuth();
  return (
    <HelpSectionFrame
      {...props}
      headingId="help-data"
      icon={<ShieldCheck className="size-5 text-accent" aria-hidden="true" />}
    >
      <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-text">
        <li>{t('help.data.guest')}</li>
        <li>{t('help.data.account')}</li>
        <li>{t('help.data.admin')}</li>
        <li>{t('help.data.delete')}</li>
      </ul>
      {isAccount && (
        <Link
          to="/me"
          className="inline-flex h-11 w-fit items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-2 sm:h-10"
        >
          {t('help.data.openMe')}
        </Link>
      )}
    </HelpSectionFrame>
  );
}
