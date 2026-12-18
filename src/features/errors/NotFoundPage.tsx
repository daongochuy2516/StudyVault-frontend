import { Link } from 'react-router';
import { t } from '../../i18n/t';

export function NotFoundPage() {
  return (
    <section className="mx-auto max-w-md space-y-4 py-12 text-center">
      <p className="text-5xl font-bold text-accent">404</p>
      <h1 className="text-xl font-bold">{t('notFound.title')}</h1>
      <p className="text-muted">{t('notFound.body')}</p>
      <Link
        to="/"
        className="inline-flex h-11 items-center rounded-lg bg-accent px-4 font-medium text-accent-fg transition-colors hover:bg-accent-hover"
      >
        {t('notFound.back')}
      </Link>
    </section>
  );
}
