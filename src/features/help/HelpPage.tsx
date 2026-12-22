import { useEffect } from 'react';
import { useLocation } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { t } from '../../i18n/t';
import { HELP_SECTIONS, visibleSections } from './sections';

/** Trang hướng dẫn /help (09 §2). Các mục khai báo ở sections/index.ts. */
export default function HelpPage() {
  const { isAdmin, isEditor } = useAuth();
  const location = useLocation();
  const sections = visibleSections(HELP_SECTIONS, { isAdmin, isEditor: Boolean(isEditor) });

  // Link /help#nhap-bang-ai: router không tự cuộn tới neo.
  useEffect(() => {
    const id = decodeURIComponent(location.hash.slice(1));
    const el = id ? document.getElementById(id) : null;
    if (el && typeof el.scrollIntoView === 'function') el.scrollIntoView();
  }, [location.hash]);

  return (
    <article className="mx-auto flex max-w-3xl flex-col gap-8">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold text-text">{t('help.title')}</h1>
        <p className="text-sm text-muted">{t('help.intro')}</p>
        <nav aria-label={t('help.toc')}>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-sm">
            {sections.map((s) => (
              <li key={s.id}>
                <a
                  href={`#${s.id}`}
                  className="inline-flex min-h-11 min-w-11 items-center text-accent underline-offset-2 hover:underline sm:min-h-0 sm:min-w-0"
                >
                  {t(s.titleKey)}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </header>

      {sections.map((s) => (
        <s.Component key={s.id} id={s.id} titleKey={s.titleKey} />
      ))}
    </article>
  );
}
