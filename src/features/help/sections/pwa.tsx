import { Smartphone } from 'lucide-react';
import { t } from '../../../i18n/t';
import { HelpSectionFrame, type HelpSectionProps } from './HelpSectionFrame';

/** Mục "Cài lên màn hình chính" và làm quiz khi mất mạng (P6-20, D-40). */
export function PwaSection(props: HelpSectionProps) {
  return (
    <HelpSectionFrame
      {...props}
      headingId="help-pwa"
      icon={<Smartphone className="size-5 text-accent" aria-hidden="true" />}
    >
      <p className="text-sm text-text">{t('help.pwa.intro')}</p>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-text">
        <li>{t('help.pwa.android')}</li>
        <li>{t('help.pwa.ios')}</li>
        <li>{t('help.pwa.desktop')}</li>
      </ul>
      <h3 className="text-base font-semibold text-text">{t('help.pwa.offlineTitle')}</h3>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-text">
        <li>{t('help.pwa.offline')}</li>
        <li>{t('help.pwa.limits')}</li>
        <li>{t('help.pwa.identity')}</li>
        <li>{t('help.pwa.stale')}</li>
        <li>{t('help.pwa.progress')}</li>
        <li>{t('help.pwa.update')}</li>
      </ul>
    </HelpSectionFrame>
  );
}
