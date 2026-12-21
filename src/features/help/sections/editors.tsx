import { UsersRound } from 'lucide-react';
import { Link } from 'react-router';
import { useAuth } from '../../../auth/AuthContext';
import { t } from '../../../i18n/t';
import { HelpSectionFrame, type HelpSectionProps } from './HelpSectionFrame';

/**
 * Mục "Biên tập viên và không gian được mời" (P6-01, P6-02, D-36): ai sửa được gì, mức "Được
 * mời", mã mời gắn không gian. Mọi người đọc được (người học được mời cũng cần biết).
 */
export function EditorsSection(props: HelpSectionProps) {
  const { isAdmin, isEditor } = useAuth();
  return (
    <HelpSectionFrame
      {...props}
      headingId="help-editors"
      icon={<UsersRound className="size-5 text-accent" aria-hidden="true" />}
    >
      <p className="text-sm text-text">{t('members.help.intro')}</p>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-text">
        <li>{t('members.help.editor')}</li>
        <li>{t('members.help.coEditor')}</li>
        <li>{t('members.help.restricted')}</li>
        <li>{t('members.help.invite')}</li>
        <li>{t('members.help.revoke')}</li>
      </ul>
      <p className="text-sm text-muted">{t('members.help.listed')}</p>
      {(isAdmin || isEditor) && (
        <Link
          to="/admin/spaces"
          className="inline-flex h-11 w-fit items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-2 sm:h-10"
        >
          {t('members.help.open')}
        </Link>
      )}
    </HelpSectionFrame>
  );
}
