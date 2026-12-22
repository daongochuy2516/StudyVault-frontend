import { useMutation } from '@tanstack/react-query';
import { Info, LogIn } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { fetchProfile, getSession, signIn, signOut } from '../../api/auth';
import { ApiError, errorMessage } from '../../api/errors';
import { useAuth } from '../../auth/AuthContext';
import { Turnstile, isCaptchaEnabled } from '../../components/Turnstile';
import { Button, PasswordField, TextField, useNotify } from '../../components/ui';
import { t } from '../../i18n/t';
import { safeNext } from '../../lib/safeNext';
import { AuthCard, inlineLinkClass } from './AuthCard';
import { isEmailAuthEnabled } from './flag';
import { isEmailLike, withNext } from './loginHref';

interface LoginInput {
  email: string;
  password: string;
  captchaToken?: string;
}

type FieldErrors = Partial<Record<'email' | 'password', string>>;

/**
 * Đăng nhập rồi đọc profile ngay: tài khoản bị khoá (profile.disabled) hoặc thiếu profile thì thoát
 * luôn, không giữ một phiên mà RLS sẽ từ chối mọi thứ (is_account() = false).
 */
async function signInChecked(input: LoginInput): Promise<void> {
  await signIn(input.email, input.password, input.captchaToken);
  const session = await getSession();
  const profile = session ? await fetchProfile(session.user.id) : null;
  if (!profile || profile.disabled) {
    await signOut().catch(() => undefined);
    throw new ApiError(profile?.disabled ? 'user_banned' : 'unknown');
  }
}

/** Tài khoản bị khoá: GoTrue trả 'user_banned' (bị ban), hoặc signInChecked tự ném khi profile.disabled. */
function loginErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.code === 'user_banned') return t('auth.login.disabled');
  return errorMessage(error);
}

export function LoginPage() {
  const auth = useAuth();
  const notify = useNotify();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const rawNext = params.get('next');
  const next = safeNext(rawNext);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [showForgot, setShowForgot] = useState(false);

  const login = useMutation({
    mutationFn: signInChecked,
    // Đặt ở cấp useMutation (không ở mutate): AuthProvider có thể báo isAccount và <Navigate> bên
    // dưới gỡ trang này trước khi mutation xong, callback cấp mutate khi đó sẽ không chạy.
    onSuccess: () => notify.success(t('auth.login.success')),
    onError: (error) => notify.error(loginErrorMessage(error)),
  });

  // Đã đăng nhập sẵn (mở /login từ link cũ): đưa thẳng về trang đích.
  if (auth.status === 'ready' && auth.isAccount) {
    return <Navigate to={next} replace />;
  }

  function validate(): FieldErrors {
    const found: FieldErrors = {};
    if (!email.trim()) found.email = t('auth.field.required');
    else if (!isEmailLike(email)) found.email = t('auth.field.emailInvalid');
    if (!password) found.password = t('auth.field.required');
    return found;
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    if (isCaptchaEnabled && !captchaToken) {
      notify.error(t('auth.captcha.required'));
      return;
    }
    login.mutate(
      { email, password, captchaToken: captchaToken ?? undefined },
      {
        onSuccess: () => void navigate(next, { replace: true }),
        onSettled: () => {
          // Token Turnstile chỉ dùng được một lần: lấy token mới cho lần thử sau.
          setCaptchaToken(null);
          setCaptchaReset((k) => k + 1);
        },
      },
    );
  }

  return (
    <AuthCard
      title={t('auth.login.title')}
      subtitle={t('auth.login.subtitle')}
      footer={
        <p>
          {t('auth.login.noAccount')}{' '}
          <Link to={withNext('/signup', rawNext)} className={inlineLinkClass}>
            {t('auth.login.toSignup')}
          </Link>
        </p>
      }
    >
      <form noValidate onSubmit={onSubmit} className="space-y-4">
        <TextField
          label={t('auth.field.email')}
          type="email"
          name="email"
          autoComplete="email"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          value={email}
          error={errors.email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (errors.email) setErrors((prev) => ({ ...prev, email: undefined }));
          }}
        />
        <div className="space-y-2">
          <PasswordField
            label={t('auth.field.password')}
            name="password"
            required
            value={password}
            error={errors.password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
            }}
            // "Quên mật khẩu?" cùng hàng với nhãn Mật khẩu. Dưới 640px link vẫn cao 44px (vùng chạm)
            // nhưng margin âm để hàng nhãn không cao hơn hàng nhãn Email.
            labelAction={
              isEmailAuthEnabled() ? (
                // Có SMTP (D-48): tự đặt lại qua email. Email đã gõ đi theo state, không lên URL.
                <Link
                  to="/forgot-password"
                  state={email.trim() ? { email: email.trim() } : undefined}
                  className={inlineLinkClass + ' -my-2.5 sm:my-0'}
                >
                  {t('auth.login.forgot')}
                </Link>
              ) : (
                <button
                  type="button"
                  className={inlineLinkClass + ' -my-2.5 sm:my-0'}
                  aria-expanded={showForgot}
                  aria-controls="login-forgot-help"
                  onClick={() => setShowForgot((v) => !v)}
                >
                  {t('auth.login.forgot')}
                </button>
              )
            }
          />
          {!isEmailAuthEnabled() && (
            <>
              {/* Vùng live luôn có trong DOM (aria-controls trỏ tới được, trình đọc màn hình đọc khi nội dung xuất hiện). */}
              <div id="login-forgot-help" role="status">
                {showForgot && (
                  <p className="flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm text-muted">
                    <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                    <span>{t('auth.login.forgotHelp')}</span>
                  </p>
                )}
              </div>
            </>
          )}
        </div>
        <Turnstile onToken={setCaptchaToken} resetKey={captchaReset} action="login" />
        <Button
          type="submit"
          className="w-full"
          loading={login.isPending}
          icon={<LogIn className="size-4" aria-hidden="true" />}
        >
          {t('auth.login.submit')}
        </Button>
      </form>
    </AuthCard>
  );
}
