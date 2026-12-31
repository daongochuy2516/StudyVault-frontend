import { useMutation } from '@tanstack/react-query';
import { Image, LogOut, Monitor, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { signOut, updateDisplayName, updatePassword, type Profile } from '../../api/auth';
import { errorMessage } from '../../api/errors';
import { useAuth } from '../../auth/AuthContext';
import {
  Button,
  PageSkeleton,
  PasswordField,
  Radio,
  RadioGroup,
  TextField,
  useNotify,
} from '../../components/ui';
import { t } from '../../i18n/t';
import { useTheme } from '../../theme/ThemeContext';
import type { ThemePref } from '../../theme/theme';
import { useWallpaperDialog } from '../wallpaper/useWallpaperDialog';

const MAX_NAME = 80;
const MIN_PASSWORD = 8;

function Section({
  title,
  titleId,
  children,
}: {
  title: string;
  titleId: string;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={titleId}
      className="rounded-2xl border border-border bg-surface p-5 sm:p-6"
    >
      <h2 id={titleId} className="text-lg font-semibold text-text">
        {title}
      </h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function ProfileSection({ profile, email }: { profile: Profile; email: string }) {
  const { refreshProfile } = useAuth();
  const notify = useNotify();
  const titleId = useId();
  const [name, setName] = useState(profile.display_name);
  const [error, setError] = useState<string | null>(null);

  const save = useMutation({
    mutationFn: (value: string) => updateDisplayName(profile.id, value),
  });

  const trimmed = name.trim();
  const unchanged = trimmed === profile.display_name;

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!trimmed) return setError(t('auth.field.required'));
    if (trimmed.length > MAX_NAME) return setError(t('auth.field.displayNameMax'));
    save.mutate(trimmed, {
      onSuccess: async () => {
        // Header / menu đọc tên từ profile trong AuthProvider: tải lại để chỗ nào cũng thấy tên mới.
        await refreshProfile();
        setName(trimmed);
        notify.success(t('account.profile.saved'));
      },
      onError: (e) => notify.error(errorMessage(e)),
    });
  }

  return (
    <Section title={t('account.profile.title')} titleId={titleId}>
      <form noValidate onSubmit={onSubmit} className="space-y-4">
        <TextField label={t('auth.field.email')} type="email" value={email} disabled />
        <TextField
          label={t('auth.field.displayName')}
          name="display_name"
          autoComplete="nickname"
          maxLength={MAX_NAME}
          required
          value={name}
          error={error}
          onChange={(e) => {
            setName(e.target.value);
            setError(null);
          }}
        />
        <div className="flex justify-end">
          <Button
            type="submit"
            className="w-full sm:w-auto"
            loading={save.isPending}
            disabled={unchanged}
          >
            {t('account.profile.save')}
          </Button>
        </div>
      </form>
    </Section>
  );
}

function PasswordSection({ email }: { email: string }) {
  const notify = useNotify();
  const titleId = useId();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});

  const change = useMutation({ mutationFn: updatePassword });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found: typeof errors = {};
    if (password.length < MIN_PASSWORD) found.password = t('auth.field.passwordMin');
    if (confirm !== password) found.confirm = t('account.password.mismatch');
    setErrors(found);
    if (found.password || found.confirm) return;
    change.mutate(password, {
      onSuccess: () => {
        setPassword('');
        setConfirm('');
        notify.success(t('account.password.saved'));
      },
      onError: (e) => notify.error(errorMessage(e)),
    });
  }

  return (
    <Section title={t('account.password.title')} titleId={titleId}>
      <form noValidate onSubmit={onSubmit} className="space-y-4">
        {/* Ô username ẩn để trình quản lý mật khẩu biết lưu mật khẩu mới cho tài khoản nào. */}
        <input type="text" name="username" autoComplete="username" value={email} readOnly hidden />
        <PasswordField
          label={t('account.password.new')}
          name="new-password"
          autoComplete="new-password"
          required
          value={password}
          hint={t('auth.signup.passwordHint')}
          error={errors.password}
          onChange={(e) => {
            setPassword(e.target.value);
            setErrors((prev) => ({ ...prev, password: undefined }));
          }}
        />
        <PasswordField
          label={t('account.password.confirm')}
          name="confirm-password"
          autoComplete="new-password"
          required
          value={confirm}
          error={errors.confirm}
          onChange={(e) => {
            setConfirm(e.target.value);
            setErrors((prev) => ({ ...prev, confirm: undefined }));
          }}
        />
        <div className="flex justify-end">
          <Button
            type="submit"
            className="w-full sm:w-auto"
            loading={change.isPending}
            disabled={!password || !confirm}
          >
            {t('account.password.submit')}
          </Button>
        </div>
      </form>
    </Section>
  );
}

function ThemeSection() {
  const { pref, setPref } = useTheme();
  const [openWallpaper, wallpaperDialog] = useWallpaperDialog();
  const titleId = useId();
  const options: { value: ThemePref; label: string; icon: ReactNode }[] = [
    {
      value: 'light',
      label: t('theme.light'),
      icon: <Sun className="size-4" aria-hidden="true" />,
    },
    { value: 'dark', label: t('theme.dark'), icon: <Moon className="size-4" aria-hidden="true" /> },
    {
      value: 'system',
      label: t('theme.system'),
      icon: <Monitor className="size-4" aria-hidden="true" />,
    },
  ];

  return (
    <Section title={t('account.theme.title')} titleId={titleId}>
      <RadioGroup<ThemePref>
        value={pref}
        onChange={setPref}
        aria-labelledby={titleId}
        variant="card"
        orientation="horizontal"
      >
        {options.map((o) => (
          <Radio
            key={o.value}
            value={o.value}
            className="min-w-0 flex-1 basis-28"
            label={
              <span className="inline-flex items-center gap-2">
                {o.icon}
                {o.label}
              </span>
            }
          />
        ))}
      </RadioGroup>
      <Button
        variant="secondary"
        className="mt-4 w-full sm:w-auto"
        icon={<Image className="size-4" aria-hidden="true" />}
        onClick={openWallpaper}
      >
        {t('wallpaper.accountButton')}
      </Button>
      {wallpaperDialog}
    </Section>
  );
}

export function AccountPage() {
  const { profile, user } = useAuth();
  const notify = useNotify();
  const navigate = useNavigate();
  const privacyId = useId();
  const logout = useMutation({ mutationFn: signOut });

  // RequireAccount đã chặn khách; profile null chỉ xảy ra thoáng qua khi đang tải lại.
  if (!profile) return <PageSkeleton variant="detail" />;
  const email = profile.email ?? user?.email ?? '';

  async function onSignOut() {
    try {
      await logout.mutateAsync();
      // replace: RequireAccount có thể đã đẩy sang /login?next=/account khi phiên mất, ghi đè luôn.
      void navigate('/', { replace: true });
      notify.success(t('account.signedOut'));
    } catch (e) {
      notify.error(errorMessage(e));
    }
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-4 sm:space-y-6">
      <h1 className="text-2xl font-semibold text-text sm:text-3xl">{t('account.title')}</h1>
      <ProfileSection key={profile.id} profile={profile} email={email} />
      <PasswordSection email={email} />
      <ThemeSection />
      <Section title={t('account.privacy.title')} titleId={privacyId}>
        <p className="flex items-start gap-2 text-sm text-muted">
          <ShieldCheck className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
          <span>{t('account.privacy.body')}</span>
        </p>
      </Section>
      <div className="flex justify-center pb-2 sm:justify-end">
        <Button
          variant="secondary"
          className="w-full sm:w-auto"
          loading={logout.isPending}
          icon={<LogOut className="size-4" aria-hidden="true" />}
          onClick={() => void onSignOut()}
        >
          {t('account.signOut')}
        </Button>
      </div>
    </div>
  );
}
