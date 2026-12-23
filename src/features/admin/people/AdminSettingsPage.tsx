import { useState, type FormEvent } from 'react';
import { errorMessage } from '../../../api/errors';
import { useSiteSettings, useUpdateSiteSettings, type SiteSettings } from '../../../api/settings';
import {
  Button,
  Field,
  LoadError,
  PageSkeleton,
  Select,
  Switch,
  TextArea,
  TextField,
  useNotify,
  type SelectOption,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import { isTtlValue, TTL_LABEL, TTL_VALUES } from './format';
import { diffSettings, toDraft, type Draft } from './settingsDraft';
import { PageHeader } from './PageHeader';

export default function AdminSettingsPage() {
  const query = useSiteSettings();

  let body;
  if (query.isPending) body = <PageSkeleton variant="detail" />;
  else if (query.isError)
    body = (
      <LoadError
        message={errorMessage(query.error)}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  else if (!query.data) body = <LoadError message={t('people.settings.missing')} />;
  else body = <SettingsForm settings={query.data} />;

  return (
    <div className="max-w-3xl space-y-5">
      <PageHeader title={t('people.settings.title')} subtitle={t('people.settings.subtitle')} />
      {body}
    </div>
  );
}

function SettingsForm({ settings }: { settings: SiteSettings }) {
  const update = useUpdateSiteSettings();
  const notify = useNotify();
  const base = toDraft(settings);
  // null = chưa sửa gì: form luôn hiện đúng bản mới nhất từ server (kể cả khi refetch),
  // chỉ "đóng băng" khi người dùng bắt đầu sửa. Không cần useEffect đồng bộ state.
  const [draft, setDraft] = useState<Draft | null>(null);
  const [errors, setErrors] = useState<{ site_name?: string; tagline?: string }>({});
  const values = draft ?? base;
  const patch = diffSettings(base, values);
  const dirty = Object.keys(patch).length > 0;

  function set<K extends keyof Draft>(key: K, value: Draft[K]) {
    setDraft({ ...values, [key]: value });
    // Sửa lại ô đang báo lỗi thì bỏ lỗi đó; kiểm lại khi bấm Lưu.
    if (key in errors) setErrors((prev) => ({ ...prev, [key]: undefined }));
  }

  const ttlOptions: SelectOption<string>[] = TTL_VALUES.map((v) => ({
    value: v,
    label: t(TTL_LABEL[v]),
  }));
  // Giá trị đặt bằng SQL (vd. '12:00:00') không nằm trong danh sách: vẫn hiện để không mất thông tin.
  if (!isTtlValue(values.default_grant_ttl)) {
    ttlOptions.unshift({
      value: values.default_grant_ttl,
      label: t('people.settings.ttlCustom', { value: values.default_grant_ttl }),
    });
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const name = values.site_name.trim();
    const next: typeof errors = {};
    if (name.length < 1 || name.length > 60) next.site_name = t('people.settings.siteNameInvalid');
    if (values.tagline.trim().length > 200) next.tagline = t('people.settings.taglineInvalid');
    setErrors(next);
    if (Object.keys(next).length > 0 || !dirty) return;

    update.mutate(
      {
        ...patch,
        // Khẩu hiệu rỗng lưu null (cột cho phép null) thay vì chuỗi rỗng.
        ...(patch.tagline !== undefined ? { tagline: patch.tagline || null } : {}),
      },
      {
        onSuccess: () => {
          notify.success(t('people.settings.saved'));
          setDraft(null);
        },
        onError: (err) => notify.error(errorMessage(err)),
      },
    );
  }

  function discard() {
    setDraft(null);
    setErrors({});
  }

  return (
    <form noValidate onSubmit={submit} className="space-y-5">
      <section className="space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-6">
        <h3 className="text-base font-semibold text-text">{t('people.settings.general')}</h3>
        <TextField
          label={t('people.settings.siteName')}
          required
          maxLength={60}
          value={values.site_name}
          onChange={(e) => set('site_name', e.target.value)}
          error={errors.site_name}
        />
        <TextArea
          label={t('people.settings.tagline')}
          hint={t('people.settings.taglineHint')}
          rows={2}
          maxLength={200}
          value={values.tagline}
          onChange={(e) => set('tagline', e.target.value)}
          error={errors.tagline}
        />
      </section>

      <section className="space-y-4 rounded-xl border border-border bg-surface p-4 sm:p-6">
        <h3 className="text-base font-semibold text-text">{t('people.settings.access')}</h3>
        <Field label={t('people.settings.ttl')} hint={t('people.settings.ttlHint')}>
          {(c) => (
            <Select
              {...c}
              label={t('people.settings.ttl')}
              options={ttlOptions}
              value={values.default_grant_ttl}
              onChange={(v) => set('default_grant_ttl', v)}
              className="sm:max-w-xs"
            />
          )}
        </Field>
        <Switch
          label={t('people.settings.signup')}
          description={t('people.settings.signupHint')}
          checked={values.signup_enabled}
          onChange={(v) => set('signup_enabled', v)}
        />
      </section>

      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
        {dirty && (
          <p className="text-sm text-muted sm:mr-auto" aria-live="polite">
            {t('people.settings.unsaved')}
          </p>
        )}
        <Button variant="secondary" onClick={discard} disabled={!dirty || update.isPending}>
          {t('people.settings.discard')}
        </Button>
        <Button type="submit" disabled={!dirty} loading={update.isPending}>
          {t('people.settings.save')}
        </Button>
      </div>
    </form>
  );
}
