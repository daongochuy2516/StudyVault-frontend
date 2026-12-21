import { CalendarClock } from 'lucide-react';
import { Link } from 'react-router';
import { useAuth } from '../../../auth/AuthContext';
import { t } from '../../../i18n/t';
import { HelpSectionFrame, type HelpSectionProps } from './HelpSectionFrame';

/** Mục "Ôn tập ngắt quãng" (P6-12, D-38) và cách chấm câu điền đáp án ngắn (P6-11). */
export function ReviewSection(props: HelpSectionProps) {
  const { isAccount } = useAuth();
  return (
    <HelpSectionFrame
      {...props}
      headingId="help-review"
      icon={<CalendarClock className="size-5 text-accent" aria-hidden="true" />}
    >
      <p className="text-sm text-text">{t('help.review.intro')}</p>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-text">
        <li>{t('help.review.wrong')}</li>
        <li>{t('help.review.right')}</li>
        <li>{t('help.review.early')}</li>
        <li>{t('help.review.where')}</li>
        <li>{t('help.review.guest')}</li>
        <li>{t('help.review.reset')}</li>
        <li>{t('help.review.shortText')}</li>
      </ul>
      {isAccount && (
        <Link
          to="/me"
          className="inline-flex h-11 w-fit items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-2 sm:h-10"
        >
          {t('review.me.title')}
        </Link>
      )}
    </HelpSectionFrame>
  );
}
