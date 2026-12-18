import { t } from '../../i18n/t';

// Phase 1 (P1-04) thay bằng form đăng nhập thật.
export function LoginPage() {
  return (
    <section className="mx-auto max-w-sm space-y-3 rounded-xl border border-border bg-surface p-6">
      <h1 className="text-xl font-bold">{t('login.title')}</h1>
      <p className="text-muted">{t('login.comingSoon')}</p>
    </section>
  );
}
