import { CircleAlert, Home, LogIn, Mail, UserRound } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router';
import { clearAuthLanding, getAuthLanding, type AuthLanding } from '../../api/auth';
import { useAuth } from '../../auth/AuthContext';
import { ButtonLink, PageSkeleton, useNotify } from '../../components/ui';
import { t } from '../../i18n/t';
import { AuthCard } from './AuthCard';
import { isEmailAuthEnabled } from './flag';
import { isPendingWelcome } from './PasswordSetupGuard';
import { SetPasswordForm } from './SetPasswordForm';

type Mode = 'welcome' | 'reset';

/** Trạng thái của trang sau khi bấm link trong email. */
export type LinkPageState = 'loading' | 'form' | 'signed-in' | 'expired' | 'invalid';

/**
 * Quyết định hiện gì: link hỏng (GoTrue chuyển về kèm error_code) → expired / invalid; có phiên
 * tài khoản thật vừa tạo từ link, hoặc tài khoản được mời chưa đặt mật khẩu (`sv_welcome`, kể cả
 * ở tab khác / sau khi link đã hết hạn nhớ) → form; đã đăng nhập bình thường → signed-in;
 * còn lại (mở thẳng URL, link đã bị client khác dùng) → invalid.
 */
export function linkPageState(input: {
  status: 'loading' | 'ready';
  hasAccountSession: boolean;
  landing: AuthLanding | null;
  pendingWelcome?: boolean;
}): LinkPageState {
  if (input.status === 'loading') return 'loading';
  const { landing } = input;
  if (landing?.error) {
    return landing.error.code === 'otp_expired' || landing.error.code === 'access_denied'
      ? 'expired'
      : 'invalid';
  }
  if (!input.hasAccountSession) return 'invalid';
  if (input.pendingWelcome) return 'form';
  return landing && PASSWORD_LINK_TYPES.has(landing.type) ? 'form' : 'signed-in';
}

/** Link cho phép đặt mật khẩu không cần mật khẩu cũ. Link xác nhận đăng ký / đổi email thì không. */
const PASSWORD_LINK_TYPES = new Set<AuthLanding['type']>(['recovery', 'invite', 'magiclink']);

function Notice({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm text-text">
      {icon}
      <span>{children}</span>
    </p>
  );
}

function PasswordLinkPage({ mode }: { mode: Mode }) {
  const auth = useAuth();
  const notify = useNotify();
  const navigate = useNavigate();
  // Đọc một lần: sau khi đặt mật khẩu xong thì xoá, trang không nhảy sang "signed-in" giữa chừng.
  const [landing] = useState(() => getAuthLanding());
  const hasAccountSession = Boolean(auth.user) && !auth.isAnonymous;
  const state = linkPageState({
    status: auth.status,
    hasAccountSession,
    landing,
    pendingWelcome: isPendingWelcome(auth.user),
  });
  const welcome = mode === 'welcome';
  const flag = isEmailAuthEnabled();

  if (state === 'loading') return <PageSkeleton variant="detail" />;

  if (state === 'expired' || state === 'invalid') {
    const canRequest = !welcome && flag;
    return (
      <AuthCard
        title={t('emailAuth.link.invalidTitle')}
        footer={
          <ButtonLink
            to="/login"
            variant="ghost"
            icon={<LogIn className="size-4" aria-hidden="true" />}
          >
            {t('emailAuth.backToLogin')}
          </ButtonLink>
        }
      >
        <div className="space-y-4">
          <Notice
            icon={
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
            }
          >
            {t(state === 'expired' ? 'emailAuth.link.expired' : 'emailAuth.link.invalid')}
          </Notice>
          {canRequest ? (
            <ButtonLink
              to="/forgot-password"
              className="w-full"
              icon={<Mail className="size-4" aria-hidden="true" />}
            >
              {t('emailAuth.link.requestNew')}
            </ButtonLink>
          ) : (
            <p className="text-sm text-muted">
              {t(welcome ? 'emailAuth.link.askAdmin' : 'emailAuth.link.askAdminReset')}
            </p>
          )}
        </div>
      </AuthCard>
    );
  }

  if (state === 'signed-in') {
    return (
      <AuthCard
        title={t(welcome ? 'emailAuth.welcome.readyTitle' : 'emailAuth.reset.signedInTitle')}
        subtitle={t(welcome ? 'emailAuth.welcome.readyBody' : 'emailAuth.reset.signedInBody')}
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          <ButtonLink
            to="/"
            icon={<Home className="size-4" aria-hidden="true" />}
            className="flex-1"
          >
            {t('emailAuth.welcome.toHome')}
          </ButtonLink>
          <ButtonLink
            to="/account"
            variant="secondary"
            icon={<UserRound className="size-4" aria-hidden="true" />}
            className="flex-1"
          >
            {t('emailAuth.reset.toAccount')}
          </ButtonLink>
        </div>
      </AuthCard>
    );
  }

  const name = auth.profile?.display_name;
  const email = auth.user?.email;
  return (
    <AuthCard
      title={t(welcome ? 'emailAuth.welcome.title' : 'emailAuth.reset.title')}
      subtitle={t(welcome ? 'emailAuth.welcome.subtitle' : 'emailAuth.reset.subtitle')}
    >
      <div className="space-y-4">
        {(name || email) && (
          <div className="rounded-lg bg-surface-2 px-3 py-2 text-sm">
            {welcome && name && (
              <p className="font-medium text-text">{t('emailAuth.welcome.hello', { name })}</p>
            )}
            {email && (
              <p className="break-all text-muted">{t('emailAuth.password.account', { email })}</p>
            )}
          </div>
        )}
        <SetPasswordForm
          email={email}
          submitLabel={t(welcome ? 'emailAuth.welcome.submit' : 'emailAuth.reset.submit')}
          onDone={() => {
            clearAuthLanding();
            notify.success(t(welcome ? 'emailAuth.welcome.success' : 'emailAuth.reset.success'));
            void navigate('/', { replace: true });
          }}
        />
      </div>
    </AuthCard>
  );
}

/** /welcome: người được admin mời bấm link trong thư, bắt buộc đặt mật khẩu (D-48). */
export function WelcomePage() {
  return <PasswordLinkPage mode="welcome" />;
}

/** /reset-password: bấm link "đặt lại mật khẩu" trong thư (PASSWORD_RECOVERY) → updateUser. */
export function ResetPasswordPage() {
  return <PasswordLinkPage mode="reset" />;
}
