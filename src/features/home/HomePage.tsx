import { t } from '../../i18n/t';
import { isSupabaseConfigured } from '../../lib/supabase';

export function HomePage() {
  return (
    <section className="space-y-6">
      <div className="space-y-2">
        <h1 className="text-2xl font-bold sm:text-3xl">{t('home.title')}</h1>
        <p className="text-muted">{t('app.tagline')}</p>
      </div>
      {!isSupabaseConfigured && (
        <p
          role="status"
          className="rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm text-warning"
        >
          {t('home.notConfigured')}
        </p>
      )}
      <div className="rounded-xl border border-dashed border-border bg-surface px-6 py-12 text-center text-muted">
        {t('home.empty')}
      </div>
    </section>
  );
}
