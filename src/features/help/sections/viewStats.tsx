import { Eye } from 'lucide-react';
import { t } from '../../../i18n/t';
import { HelpSectionFrame, type HelpSectionProps } from './HelpSectionFrame';

/** Mục "Thống kê lượt xem" (P6-24, D-47): ai cũng thấy, vì nói về dữ liệu của người học. */
export function ViewStatsSection(props: HelpSectionProps) {
  return (
    <HelpSectionFrame
      {...props}
      headingId="help-view-stats"
      icon={<Eye className="size-5 text-accent" aria-hidden="true" />}
    >
      <p className="text-sm text-text">{t('ops.help.intro')}</p>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-text">
        <li>{t('ops.help.noCookie')}</li>
        <li>{t('ops.help.ip')}</li>
        <li>{t('ops.help.retention')}</li>
        <li>{t('ops.help.notCounted')}</li>
      </ul>
      <p className="text-sm text-muted">{t('ops.help.who')}</p>
    </HelpSectionFrame>
  );
}
