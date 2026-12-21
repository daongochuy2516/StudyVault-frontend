import { useMutation } from '@tanstack/react-query';
import { CircleAlert, CircleCheck, Eye, MailCheck, UserPlus } from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router';
import { appUrl, signUp, type SignUpInput, type SignUpResult } from '../../api/auth';
import { ApiError, errorMessage } from '../../api/errors';
import { checkInvite, useInviteCheck, type InviteCheck } from '../../api/invites';
import { useAuth } from '../../auth/AuthContext';
import { Turnstile, isCaptchaEnabled } from '../../components/Turnstile';
import { Button, PasswordField, Spinner, TextField, useNotify } from '../../components/ui';
import type { TranslationKey } from '../../i18n/vi';
import { t } from '../../i18n/t';
import { safeNext } from '../../lib/safeNext';
import { AuthCard, inlineLinkClass } from './AuthCard';
import { isEmailAuthEnabled } from './flag';
import { INVITE_CODE_LENGTH, isEmailLike, normalizeInviteCode, withNext } from './loginHref';

type FieldName = 'email' | 'displayName' | 'password' | 'inviteCode';
type FieldErrors = Partial<Record<FieldName, string>>;
type Reason = InviteCheck['reason'];

const REASON_KEY: Record<Reason, TranslationKey> = {
  ok: 'auth.invite.ok',
  not_found: 'auth.invite.not_found',
  expired: 'auth.invite.expired',
  used_up: 'auth.invite.used_up',
  revoked: 'auth.invite.revoked',
  signup_disabled: 'auth.invite.signup_disabled',
};

// Lý do từ check_invite → mã lỗi của tầng api (đã có bản dịch trong error.*).
const REASON_ERROR: Record<Exclude<Reason, 'ok'>, string> = {
  not_found: 'invite_not_found',
  expired: 'invite_expired',
  used_up: 'invite_used_up',
  revoked: 'invite_revoked',
  signup_disabled: 'signup_disabled',
};

const INVITE_ERROR_CODES = new Set([
  'invite_invalid',
  'invite_required',
  ...Object.values(REASON_ERROR).filter((c) => c !== 'signup_disabled'),
]);

/** Debounce khi gõ mã; đủ ngắn để thấy kết quả gần như ngay, đủ dài để không gọi RPC mỗi phím. */
const CHECK_DELAY_MS = 400;

/** Kiểm lại ngay lúc gửi (trạng thái đã hiện có thể cũ), rồi mới tạo tài khoản. */
async function checkThenSignUp(input: SignUpInput & { next: string }): Promise<SignUpResult> {
  const check = await checkInvite(input.inviteCode);
  if (!check.valid) {
    throw new ApiError(check.reason === 'ok' ? 'invite_invalid' : REASON_ERROR[check.reason]);
  }
  const { next, ...rest } = input;
  // Bật xác nhận email (D-21 → D-48): link trong thư đưa về đúng trang đích, đã đăng nhập.
  return signUp(isEmailAuthEnabled() ? { ...rest, emailRedirectTo: appUrl(next) } : rest);
}

export function SignupPage() {
  const auth = useAuth();
  const notify = useNotify();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const rawNext = params.get('next');
  const next = safeNext(rawNext);

  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState(() => normalizeInviteCode(params.get('code') ?? ''));
  const [errors, setErrors] = useState<FieldErrors>({});
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  // Mã đã gõ xong (debounce) mới kiểm, để không gọi RPC theo từng phím.
  const [debouncedCode, setDebouncedCode] = useState(inviteCode);
  // Email đã đăng ký nhưng chờ xác nhận (chỉ khi bật cờ email và GoTrue bật xác nhận email).
  const [checkInbox, setCheckInbox] = useState<string | null>(null);

  const signup = useMutation({ mutationFn: checkThenSignUp });

  const codeComplete = inviteCode.length === INVITE_CODE_LENGTH;

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedCode(inviteCode), CHECK_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [inviteCode]);
  const inviteCheck = useInviteCheck(debouncedCode, codeComplete && debouncedCode === inviteCode);

  // Đã có tài khoản thì không cần đăng ký. Sau khi đăng ký xong, onSuccess tự điều hướng.
  if (auth.status === 'ready' && auth.isAccount && !signup.isPending && !signup.isSuccess) {
    return <Navigate to={next} replace />;
  }

  if (checkInbox) {
    return (
      <AuthCard
        title={t('emailAuth.signup.checkTitle')}
        footer={
          <Link to={withNext('/login', rawNext)} className={inlineLinkClass}>
            {t('emailAuth.backToLogin')}
          </Link>
        }
      >
        <div className="space-y-3" role="status">
          <p className="flex items-start gap-2 text-sm text-text">
            <MailCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden="true" />
            <span className="break-words">
              {t('emailAuth.signup.checkBody', { email: checkInbox })}
            </span>
          </p>
          <p className="text-sm text-muted">{t('emailAuth.forgot.spamHint')}</p>
        </div>
      </AuthCard>
    );
  }

  function clearError(name: FieldName) {
    if (errors[name]) setErrors((prev) => ({ ...prev, [name]: undefined }));
  }

  function validate(): FieldErrors {
    const found: FieldErrors = {};
    if (!email.trim()) found.email = t('auth.field.required');
    else if (!isEmailLike(email)) found.email = t('auth.field.emailInvalid');
    const name = displayName.trim();
    if (!name) found.displayName = t('auth.field.required');
    else if (name.length > 80) found.displayName = t('auth.field.displayNameMax');
    if (password.length < 8) found.password = t('auth.field.passwordMin');
    if (!inviteCode) found.inviteCode = t('auth.field.required');
    else if (inviteCode.length !== INVITE_CODE_LENGTH) found.inviteCode = t('auth.invite.length');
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
    signup.mutate(
      { email, password, displayName, inviteCode, captchaToken: captchaToken ?? undefined, next },
      {
        onSuccess: (result) => {
          if (result.needsConfirmation && isEmailAuthEnabled()) {
            setCheckInbox(email.trim());
            return;
          }
          notify.success(t('auth.signup.success'));
          void navigate(next, { replace: true });
        },
        onError: (error) => {
          const message = errorMessage(error);
          // Lỗi thuộc về ô mã mời thì hiện ngay dưới ô đó, ngoài toast.
          if (error instanceof ApiError && INVITE_ERROR_CODES.has(error.code)) {
            setErrors((prev) => ({ ...prev, inviteCode: message }));
          }
          notify.error(message);
        },
        onSettled: () => {
          setCaptchaToken(null);
          setCaptchaReset((k) => k + 1);
        },
      },
    );
  }

  // Kết quả chỉ áp cho đúng mã đang hiện. Gọi kiểm lỗi (mạng…) thì thôi quay vòng
  // "Đang kiểm tra" và rơi về gợi ý thường; lúc gửi form sẽ kiểm lại và báo lỗi thật.
  const reason: Reason | 'error' | null =
    debouncedCode !== inviteCode || !codeComplete
      ? null
      : inviteCheck.isError
        ? 'error'
        : (inviteCheck.data?.reason ?? null);
  let inviteHint: ReactNode = t('auth.signup.inviteHint');
  if (codeComplete && !errors.inviteCode && reason !== 'error') {
    if (reason === null) {
      inviteHint = (
        <span className="inline-flex items-center gap-1.5">
          <Spinner size="sm" />
          {t('auth.invite.checking')}
        </span>
      );
    } else {
      const ok = reason === 'ok';
      const Icon = ok ? CircleCheck : CircleAlert;
      inviteHint = (
        <span
          data-testid="invite-status"
          className={
            ok
              ? 'inline-flex items-center gap-1.5 text-success'
              : 'inline-flex items-center gap-1.5 text-warning'
          }
        >
          <Icon className="size-4 shrink-0" aria-hidden="true" />
          {t(REASON_KEY[reason])}
        </span>
      );
    }
  }

  return (
    <AuthCard
      title={t('auth.signup.title')}
      subtitle={t('auth.signup.subtitle')}
      footer={
        <p>
          {t('auth.signup.haveAccount')}{' '}
          <Link to={withNext('/login', rawNext)} className={inlineLinkClass}>
            {t('auth.signup.toLogin')}
          </Link>
        </p>
      }
    >
      <form noValidate onSubmit={onSubmit} className="space-y-4">
        <TextField
          label={t('auth.field.inviteCode')}
          name="invite_code"
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          required
          value={inviteCode}
          error={errors.inviteCode}
          hint={<span aria-live="polite">{inviteHint}</span>}
          className="font-mono tracking-widest uppercase"
          onChange={(e) => {
            setInviteCode(normalizeInviteCode(e.target.value));
            clearError('inviteCode');
          }}
        />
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
            clearError('email');
          }}
        />
        <TextField
          label={t('auth.field.displayName')}
          name="display_name"
          autoComplete="nickname"
          maxLength={80}
          required
          value={displayName}
          error={errors.displayName}
          onChange={(e) => {
            setDisplayName(e.target.value);
            clearError('displayName');
          }}
        />
        <PasswordField
          label={t('auth.field.password')}
          name="new-password"
          autoComplete="new-password"
          required
          value={password}
          hint={t('auth.signup.passwordHint')}
          error={errors.password}
          onChange={(e) => {
            setPassword(e.target.value);
            clearError('password');
          }}
        />
        <Turnstile onToken={setCaptchaToken} resetKey={captchaReset} action="signup" />
        <Button
          type="submit"
          className="w-full"
          loading={signup.isPending}
          icon={<UserPlus className="size-4" aria-hidden="true" />}
        >
          {t('auth.signup.submit')}
        </Button>
        <p className="flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm text-muted">
          <Eye className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{t('auth.signup.privacy')}</span>
        </p>
      </form>
    </AuthCard>
  );
}
