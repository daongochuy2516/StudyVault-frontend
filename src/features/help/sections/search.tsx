import { Search } from 'lucide-react';
import { Link } from 'react-router';
import { t } from '../../../i18n/t';
import { HelpSectionFrame, type HelpSectionProps } from './HelpSectionFrame';

/** Mục "Tìm kiếm" (P6-10, D-45): mọi người thấy. */
export function SearchHelpSection(props: HelpSectionProps) {
  return (
    <HelpSectionFrame
      {...props}
      headingId="help-search"
      icon={<Search className="size-5 text-accent" aria-hidden="true" />}
    >
      <p className="text-sm text-text">{t('search.help.intro')}</p>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-text">
        <li>{t('search.help.accents')}</li>
        <li>{t('search.help.syntax')}</li>
        <li>{t('search.help.questions')}</li>
        <li>{t('search.help.filters')}</li>
      </ul>
      <p className="text-sm text-muted">{t('search.help.scope')}</p>
      <Link
        to="/search"
        className="inline-flex h-11 w-fit items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-2 sm:h-10"
      >
        {t('search.help.open')}
      </Link>
    </HelpSectionFrame>
  );
}
