import { Sparkles } from 'lucide-react';
import { Link } from 'react-router';
import { useAuth } from '../../../auth/AuthContext';
import { t } from '../../../i18n/t';
import { HelpSectionFrame, type HelpSectionProps } from './HelpSectionFrame';
import { HelpShot } from './HelpShot';
import { IMPORT_STEPS } from './importSteps';

/** Mục "Nhập bằng AI" (P3-21): mọi người đọc được, nút mở wizard cho admin và biên tập viên. */
export function ImportSection(props: HelpSectionProps) {
  const { isAdmin, isEditor } = useAuth();
  return (
    <HelpSectionFrame
      {...props}
      headingId="help-import"
      icon={<Sparkles className="size-5 text-accent" aria-hidden="true" />}
    >
      <p className="text-sm text-text">{t('help.import.intro')}</p>
      <p className="text-sm text-muted">{t('help.import.adminOnly')}</p>
      {(isAdmin || isEditor) && (
        <Link
          to="/admin/import"
          className="inline-flex h-11 w-fit items-center gap-2 rounded-lg bg-accent px-4 text-sm font-medium text-accent-fg transition-colors hover:bg-accent-hover sm:h-10"
        >
          <Sparkles className="size-4" aria-hidden="true" />
          {t('help.import.open')}
        </Link>
      )}
      <ol className="flex flex-col gap-4">
        {IMPORT_STEPS.map((s, i) => (
          <li key={s.title} className="flex gap-3">
            <span
              aria-hidden="true"
              className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent"
            >
              {i + 1}
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <h3 className="text-base font-semibold text-text">{t(s.title)}</h3>
              <p className="text-sm text-text">{t(s.body)}</p>
              <HelpShot id={`import-step-${i + 1}`} alt={t('help.shotAlt', { step: t(s.title) })} />
            </div>
          </li>
        ))}
      </ol>
    </HelpSectionFrame>
  );
}
