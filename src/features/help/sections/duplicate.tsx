import { Copy } from 'lucide-react';
import { t } from '../../../i18n/t';
import { HelpSectionFrame, type HelpSectionProps } from './HelpSectionFrame';

/** Mục "Nhân bản không gian và mục" (P6-05, D-44). Chỉ biên tập viên và admin thấy (need 'editor'). */
export function DuplicateSection(props: HelpSectionProps) {
  return (
    <HelpSectionFrame
      {...props}
      headingId="help-duplicate"
      icon={<Copy className="size-5 text-accent" aria-hidden="true" />}
    >
      <p className="text-sm text-text">{t('duplicate.help.intro')}</p>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-text">
        <li>{t('duplicate.help.item')}</li>
        <li>{t('duplicate.help.space')}</li>
        <li>{t('duplicate.help.what')}</li>
        <li>{t('duplicate.help.assets')}</li>
        <li>{t('duplicate.help.embeds')}</li>
        <li>{t('duplicate.help.files')}</li>
      </ul>
      <p className="text-sm text-muted">{t('duplicate.help.who')}</p>
    </HelpSectionFrame>
  );
}
