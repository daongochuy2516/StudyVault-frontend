import { BookOpenCheck } from 'lucide-react';
import { Link, NavLink, Outlet } from 'react-router';
import { t } from '../i18n/t';
import { ThemeToggle } from './ThemeToggle';

export function AppLayout() {
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2"
      >
        {t('nav.skipToContent')}
      </a>
      <header className="sticky top-0 z-40 border-b border-border bg-surface/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <Link to="/" className="flex items-center gap-2 font-semibold text-text">
            <BookOpenCheck className="size-6 text-accent" aria-hidden="true" />
            <span>{t('app.name')}</span>
          </Link>
          <nav className="ml-auto flex items-center gap-1">
            <ThemeToggle />
            <NavLink
              to="/login"
              className="inline-flex h-11 items-center rounded-lg px-3 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-text sm:h-9"
            >
              {t('nav.login')}
            </NavLink>
          </nav>
        </div>
      </header>
      <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}
