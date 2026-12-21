import { Highlighter } from 'lucide-react';
import { t } from '../../../i18n/t';
import { HelpSectionFrame, type HelpSectionProps } from './HelpSectionFrame';

/** Mục "Tô sáng, ghi chú và vẽ" (P6-14): chọn chữ, bảng Ghi chú, mồ côi, bút / cục tẩy PDF, /me. */
export function AnnotationsSection(props: HelpSectionProps) {
  return (
    <HelpSectionFrame
      {...props}
      headingId="help-annotations"
      icon={<Highlighter className="size-5 text-accent" aria-hidden="true" />}
    >
      <p className="text-sm text-muted">{t('annot.help.intro')}</p>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-text">
        <li>{t('annot.help.select')}</li>
        <li>{t('annot.help.panel')}</li>
        <li>{t('annot.help.orphans')}</li>
        <li>{t('annot.help.pdf')}</li>
        <li>{t('annot.help.me')}</li>
        <li>{t('annot.help.privacy')}</li>
      </ul>
    </HelpSectionFrame>
  );
}
