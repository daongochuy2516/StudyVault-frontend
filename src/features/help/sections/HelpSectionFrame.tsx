import type { ReactNode } from 'react';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';

/** Props HelpPage truyền cho mỗi mục (lấy từ HELP_SECTIONS). */
export interface HelpSectionProps {
  /** Neo trên URL (/help#id), cũng là id của <section>. */
  id: string;
  titleKey: TranslationKey;
}

/** Khung chung của một mục trợ giúp: <section> có neo + tiêu đề h2 kèm icon. */
export function HelpSectionFrame({
  id,
  titleKey,
  headingId,
  icon,
  children,
}: HelpSectionProps & { headingId: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={headingId} className="flex scroll-mt-20 flex-col gap-4">
      <h2 id={headingId} className="flex items-center gap-2 text-xl font-semibold text-text">
        {icon}
        {t(titleKey)}
      </h2>
      {children}
    </section>
  );
}
