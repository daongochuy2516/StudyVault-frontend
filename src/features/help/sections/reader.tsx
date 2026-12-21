import { BookOpen } from 'lucide-react';
import { t } from '../../../i18n/t';
import { HelpSectionFrame, type HelpSectionProps } from './HelpSectionFrame';

/** Mục "Đọc bài" (P6-13, P6-15, P6-17): trang A4, in, đọc to, dấu trang, quyền riêng tư (D-39). */
export function ReaderSection(props: HelpSectionProps) {
  return (
    <HelpSectionFrame
      {...props}
      headingId="help-reader"
      icon={<BookOpen className="size-5 text-accent" aria-hidden="true" />}
    >
      <p className="text-sm text-muted">{t('help.reader.intro')}</p>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-text">
        <li>{t('help.reader.paged')}</li>
        <li>{t('help.reader.print')}</li>
        <li>{t('help.reader.readAloud')}</li>
        <li>{t('help.reader.bookmarks')}</li>
        <li>{t('help.reader.privacy')}</li>
        <li>{t('help.reader.guest')}</li>
      </ul>
    </HelpSectionFrame>
  );
}
