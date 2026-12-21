import { History } from 'lucide-react';
import { Link } from 'react-router';
import { useAuth } from '../../../auth/AuthContext';
import { t } from '../../../i18n/t';
import { HelpSectionFrame, type HelpSectionProps } from './HelpSectionFrame';

/** Mục "Nhật ký thao tác" (P6-03, D-43). Chỉ biên tập viên và admin thấy (need 'editor'). */
export function AuditSection(props: HelpSectionProps) {
  const { isAdmin } = useAuth();
  return (
    <HelpSectionFrame
      {...props}
      headingId="help-audit"
      icon={<History className="size-5 text-accent" aria-hidden="true" />}
    >
      <p className="text-sm text-text">{t('audit.help.intro')}</p>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-text">
        <li>{t('audit.help.what')}</li>
        <li>{t('audit.help.notLogged')}</li>
        <li>{t('audit.help.privacy')}</li>
        <li>{t('audit.help.retention')}</li>
      </ul>
      <p className="text-sm text-muted">{t('audit.help.who')}</p>
      {isAdmin && (
        <Link
          to="/admin/audit"
          className="inline-flex h-11 w-fit items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-2 sm:h-10"
        >
          {t('audit.help.open')}
        </Link>
      )}
    </HelpSectionFrame>
  );
}
