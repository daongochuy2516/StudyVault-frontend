import { Trash2 } from 'lucide-react';
import { Link } from 'react-router';
import { useAuth } from '../../../auth/AuthContext';
import { t } from '../../../i18n/t';
import { HelpSectionFrame, type HelpSectionProps } from './HelpSectionFrame';

/** Mục "Thùng rác và khôi phục" (P6-04, D-42). Chỉ biên tập viên và admin thấy (need 'editor'). */
export function TrashSection(props: HelpSectionProps) {
  const { isAdmin, isEditor } = useAuth();
  return (
    <HelpSectionFrame
      {...props}
      headingId="help-trash"
      icon={<Trash2 className="size-5 text-accent" aria-hidden="true" />}
    >
      <p className="text-sm text-text">{t('trash.help.intro')}</p>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-text">
        <li>{t('trash.help.items')}</li>
        <li>{t('trash.help.spaces')}</li>
        <li>{t('trash.help.restore')}</li>
        <li>{t('trash.help.locked')}</li>
        <li>{t('trash.help.purge')}</li>
      </ul>
      <p className="text-sm text-muted">{t('trash.help.who')}</p>
      {(isAdmin || isEditor) && (
        <Link
          to="/admin/trash"
          className="inline-flex h-11 w-fit items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-2 sm:h-10"
        >
          {t('trash.help.open')}
        </Link>
      )}
    </HelpSectionFrame>
  );
}
