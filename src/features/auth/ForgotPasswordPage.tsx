import { useMutation } from '@tanstack/react-query';
import { Info, LogIn, MailCheck, Send } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useLocation } from 'react-router';
import { requestPasswordReset } from '../../api/auth';
import { ApiError, errorMessage } from '../../api/errors';
import { Turnstile, isCaptchaEnabled } from '../../components/Turnstile';
import { Button, TextField, useNotify } from '../../components/ui';
import { t } from '../../i18n/t';
import { AuthCard, inlineLinkClass } from './AuthCard';
import { isEmailAuthEnabled } from './flag';
import { isEmailLike } from './loginHref';

/**
 * Lỗi được phép báo ra: chỉ những lỗi như nhau dù email có tài khoản hay không (captcha, mạng,
 * email sai dạng). GoTrue trả 200 ngay cho email lạ, nhưng với email có thật thì gửi lần hai trong
 * SMTP_MAX_FREQUENCY bị 429, SMTP hỏng bị 500: báo các lỗi đó là lộ email nào có tài khoản. Lỗi
 * còn lại hiện đúng màn "kiểm tra hộp thư" như khi gửi được (lời nhắn đã có "đợi một phút").
 */
const NEUTRAL_ERRORS = new Set([
  'captcha_failed',
  'network',
  'invalid_email',
  'email_address_invalid',
  'not_configured',
]);

export function revealsResetError(error: unknown): boolean {
  return error instanceof ApiError && NEUTRAL_ERRORS.has(error.code);
}

/** Email gõ dở ở /login, chuyển sang qua state của router (không đưa email lên URL). */
function emailFromState(state: unknown): string {
  if (state && typeof state === 'object' && 'email' in state && typeof state.email === 'string')
    return state.email.slice(0, 254);
  return '';
}

function BackToLogin() {
  return (
    <Link to="/login" className={inlineLinkClass + ' gap-1.5'}>
      <LogIn className="size-4" aria-hidden="true" />
      {t('emailAuth.backToLogin')}
    </Link>
  );
}

/** /forgot-password: gửi email đặt lại mật khẩu (P6-06). Cờ tắt thì chỉ hướng dẫn liên hệ admin. */
export function ForgotPasswordPage() {
  const location = useLocation();
  const notify = useNotify();
  const [email, setEmail] = useState(() => emailFromState(location.state));
  const [error, setError] = useState<string | undefined>();
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const send = useMutation({
    mutationFn: (input: { email: string; captchaToken?: string }) =>
      requestPasswordReset(input.email, input.captchaToken),
  });

  if (!isEmailAuthEnabled()) {
    return (
      <AuthCard title={t('emailAuth.forgot.title')} footer={<BackToLogin />}>
        <p className="flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm text-muted">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span>{t('emailAuth.forgot.offBody')}</span>
        </p>
      </AuthCard>
    );
  }

  if (sentTo) {
    return (
      <AuthCard title={t('emailAuth.forgot.sentTitle')} footer={<BackToLogin />}>
        <div className="space-y-4" role="status">
          <p className="flex items-start gap-2 text-sm text-text">
            <MailCheck className="mt-0.5 size-5 shrink-0 text-success" aria-hidden="true" />
            <span className="break-words">{t('emailAuth.forgot.sentBody', { email: sentTo })}</span>
          </p>
          <p className="text-sm text-muted">{t('emailAuth.forgot.spamHint')}</p>
          <Button variant="secondary" className="w-full" onClick={() => setSentTo(null)}>
            {t('emailAuth.forgot.again')}
          </Button>
        </div>
      </AuthCard>
    );
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = email.trim();
    if (!clean) return setError(t('auth.field.required'));
    if (!isEmailLike(clean)) return setError(t('auth.field.emailInvalid'));
    setError(undefined);
    if (isCaptchaEnabled && !captchaToken) {
      notify.error(t('auth.captcha.required'));
      return;
    }
    send.mutate(
      { email: clean, captchaToken: captchaToken ?? undefined },
      {
        onSuccess: () => setSentTo(clean),
        onError: (e) => {
          if (revealsResetError(e)) notify.error(errorMessage(e));
          else setSentTo(clean);
        },
        onSettled: () => {
          setCaptchaToken(null);
          setCaptchaReset((k) => k + 1);
        },
      },
    );
  }

  return (
    <AuthCard
      title={t('emailAuth.forgot.title')}
      subtitle={t('emailAuth.forgot.subtitle')}
      footer={<BackToLogin />}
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
          maxLength={254}
          value={email}
          error={error}
          onChange={(e) => {
            setEmail(e.target.value);
            if (error) setError(undefined);
          }}
        />
        <Turnstile onToken={setCaptchaToken} resetKey={captchaReset} action="forgot" />
        <Button
          type="submit"
          className="w-full"
          loading={send.isPending}
          icon={<Send className="size-4" aria-hidden="true" />}
        >
          {t('emailAuth.forgot.submit')}
        </Button>
      </form>
    </AuthCard>
  );
}
