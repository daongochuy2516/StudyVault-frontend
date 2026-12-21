import { useMutation } from '@tanstack/react-query';
import { CircleAlert, LogIn, LogOut, Mail, MailCheck, ShieldAlert } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import {
  rememberAuthLanding,
  signOut,
  verifyEmailLink,
  type AuthLandingType,
  type EmailLinkResult,
  type EmailLinkType,
} from '../../api/auth';
import { ApiError, errorMessage } from '../../api/errors';
import { useAuth } from '../../auth/AuthContext';
import { Button, ButtonLink, PageSkeleton, useNotify } from '../../components/ui';
import type { TranslationKey } from '../../i18n/vi';
import { t } from '../../i18n/t';
import { AuthCard } from './AuthCard';
import {
  CONFIRM_STATE_KEY,
  confirmDestination,
  confirmFromState,
  parseConfirmParams,
  sameEmail,
  type ConfirmParams,
} from './confirmLink';
import { isEmailAuthEnabled } from './flag';

type TypeCopy = { title: TranslationKey; body: TranslationKey; submit: TranslationKey };

const COPY: Record<EmailLinkType, TypeCopy> = {
  recovery: {
    title: 'emailAuth.confirm.recovery.title',
    body: 'emailAuth.confirm.recovery.body',
    submit: 'emailAuth.confirm.recovery.submit',
  },
  invite: {
    title: 'emailAuth.confirm.invite.title',
    body: 'emailAuth.confirm.invite.body',
    submit: 'emailAuth.confirm.invite.submit',
  },
  magiclink: {
    title: 'emailAuth.confirm.magiclink.title',
    body: 'emailAuth.confirm.magiclink.body',
    submit: 'emailAuth.confirm.magiclink.submit',
  },
  signup: {
    title: 'emailAuth.confirm.signup.title',
    body: 'emailAuth.confirm.signup.body',
    submit: 'emailAuth.confirm.signup.submit',
  },
  email: {
    title: 'emailAuth.confirm.signup.title',
    body: 'emailAuth.confirm.signup.body',
    submit: 'emailAuth.confirm.signup.submit',
  },
  email_change: {
    title: 'emailAuth.confirm.emailChange.title',
    body: 'emailAuth.confirm.emailChange.body',
    submit: 'emailAuth.confirm.emailChange.submit',
  },
};

/** Loại link mở được form đặt mật khẩu không cần mật khẩu cũ (khớp PasswordLinkPage). */
const PASSWORD_TYPES = new Set<EmailLinkType>([
  'recovery',
  'invite',
  'magiclink',
] satisfies AuthLandingType[]);

function Notice({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-lg bg-surface-2 px-3 py-2 text-sm text-text">
      {icon}
      <span>{children}</span>
    </p>
  );
}

/** Email đích ghi trên link, hiện rõ trước khi bấm (10 §4b). */
function TargetEmail({ email }: { email: string }) {
  return (
    <div className="rounded-lg border border-border bg-surface px-3 py-2">
      <p className="text-xs text-muted">{t('emailAuth.confirm.target')}</p>
      <p className="break-all text-lg font-semibold text-text">{email}</p>
    </div>
  );
}

function BackToLogin() {
  return (
    <ButtonLink to="/login" variant="ghost" icon={<LogIn className="size-4" aria-hidden="true" />}>
      {t('emailAuth.backToLogin')}
    </ButtonLink>
  );
}

function readParams(search: string, state: unknown): ConfirmParams | null {
  const origin = window.location.origin;
  return parseConfirmParams(search, origin) ?? confirmFromState(state, origin);
}

/**
 * /auth/confirm (10 §4b, D-58): link trong thư (mẫu `public/email-templates`, hoặc liên kết
 * "tự gửi" của admin-users) mang `token_hash` + `type` về đây.
 * - Xoá tham số khỏi thanh địa chỉ ngay (giữ trong history state để tải lại vẫn còn).
 * - Không tự dùng link: chỉ gọi verifyOtp khi người dùng bấm nút. Máy quét link của hộp thư mở
 *   trang không đốt link, và link do người khác gửi không âm thầm đăng nhập ai.
 * - Hiện email đích ghi trên link (`email=`, bắt buộc) trước khi bấm. Email trên URL tự nó giả được,
 *   nên sau verifyOtp so với email của tài khoản GoTrue vừa đăng nhập: lệch thì đăng xuất ngay và
 *   báo lỗi. Kẻ gửi link token của chính họ chỉ còn hai cách: ghi email của họ (người nhận thấy
 *   email lạ trước khi bấm) hoặc ghi email của nạn nhân (bị chặn sau verify). Không dựa vào `type`:
 *   GoTrue tra recovery / magiclink / email bằng cùng một token, kẻ gửi đổi nhãn được.
 * - Đang đăng nhập tài khoản thật: hiện tài khoản đó, bắt chọn "Đăng xuất và tiếp tục" hoặc huỷ.
 * - Cờ VITE_EMAIL_AUTH_ENABLED tắt: route vẫn có nhưng chỉ báo chưa bật, không gọi gì.
 */
export function ConfirmEmailLinkPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const auth = useAuth();
  const notify = useNotify();
  const flag = isEmailAuthEnabled();
  const [params] = useState(() => readParams(location.search, location.state));

  // Token không ở lại trên thanh địa chỉ / lịch sử / Referer. Cờ tắt thì bỏ luôn, không giữ.
  useEffect(() => {
    if (!location.search && !location.hash) return;
    void navigate(
      { pathname: location.pathname, search: '', hash: '' },
      { replace: true, state: flag && params ? { [CONFIRM_STATE_KEY]: params } : null },
    );
  }, [flag, location.hash, location.pathname, location.search, navigate, params]);

  const verify = useMutation({
    mutationFn: async (input: { replace: boolean }): Promise<EmailLinkResult> => {
      if (!params) throw new ApiError('invalid_input');
      // Người dùng đã chọn rõ "Đăng xuất và tiếp tục": đăng xuất trước, không để verifyOtp âm
      // thầm ghi đè phiên của người đang dùng máy.
      if (input.replace) await signOut();
      const result = await verifyEmailLink(params.tokenHash, params.type);
      // Token thuộc tài khoản khác với email đã hiện (link do người khác gửi): GoTrue đã đăng nhập
      // vào tài khoản đó. Đăng xuất ngay, không ghi gì, không chuyển trang. Đổi email: email mới
      // đang chờ cũng là của tài khoản này.
      if (
        result.hasSession &&
        !sameEmail(result.email, params.email) &&
        !sameEmail(result.newEmail, params.email)
      ) {
        await signOut().catch(() => undefined);
        throw new ApiError('email_mismatch');
      }
      return result;
    },
    onSuccess: (result) => {
      if (!params || !result.hasSession) return;
      const to = confirmDestination(params.type, result, params.next);
      if (PASSWORD_TYPES.has(params.type) && result.userId) {
        rememberAuthLanding({
          type: params.type as AuthLandingType,
          path: to,
          uid: result.userId,
        });
      }
      // /welcome và /reset-password tự hiện email của tài khoản; trang khác thì báo bằng toast.
      if (to !== '/welcome' && to !== '/reset-password' && result.email) {
        notify.success(t('emailAuth.confirm.signedIn', { email: result.email }));
      }
      void navigate(to, { replace: true });
    },
  });

  if (!flag) {
    return (
      <AuthCard title={t('emailAuth.confirm.offTitle')} footer={<BackToLogin />}>
        <Notice
          icon={<CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />}
        >
          {t('emailAuth.confirm.offBody')}
        </Notice>
      </AuthCard>
    );
  }

  if (!params) {
    return (
      <AuthCard title={t('emailAuth.link.invalidTitle')} footer={<BackToLogin />}>
        <Notice
          icon={<CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />}
        >
          {t('emailAuth.link.invalid')}
        </Notice>
      </AuthCard>
    );
  }

  if (auth.status === 'loading') return <PageSkeleton variant="detail" />;

  if (verify.isError) {
    const code = verify.error instanceof ApiError ? verify.error.code : 'unknown';
    const expired = code === 'otp_expired';
    const mismatch = code === 'email_mismatch';
    const signedOut = verify.variables?.replace === true && !mismatch;
    return (
      <AuthCard
        title={t(expired ? 'emailAuth.link.invalidTitle' : 'emailAuth.confirm.errorTitle')}
        footer={<BackToLogin />}
      >
        <div className="space-y-4">
          <Notice
            icon={
              <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
            }
          >
            <span role="alert">
              {expired ? t('emailAuth.link.expired') : errorMessage(verify.error)}
            </span>
          </Notice>
          {signedOut && (
            <p className="text-sm text-muted">{t('emailAuth.confirm.signedOutNote')}</p>
          )}
          {!expired && !mismatch && (
            <Button className="w-full" onClick={() => verify.reset()}>
              {t('emailAuth.confirm.retry')}
            </Button>
          )}
          {expired && params.type === 'recovery' && (
            <>
              <ButtonLink
                to="/forgot-password"
                className="w-full"
                icon={<Mail className="size-4" aria-hidden="true" />}
              >
                {t('emailAuth.link.requestNew')}
              </ButtonLink>
              <p className="text-sm text-muted">{t('emailAuth.confirm.invitedHint')}</p>
            </>
          )}
          {expired && params.type === 'invite' && (
            <p className="text-sm text-muted">{t('emailAuth.link.askAdmin')}</p>
          )}
        </div>
      </AuthCard>
    );
  }

  if (verify.isSuccess) {
    if (verify.data.hasSession) return <PageSkeleton variant="detail" />;
    return (
      <AuthCard title={t('emailAuth.confirm.doneTitle')} footer={<BackToLogin />}>
        <Notice
          icon={<MailCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />}
        >
          {t('emailAuth.confirm.doneBody')}
        </Notice>
      </AuthCard>
    );
  }

  const copy = COPY[params.type];
  const cancel = () => void navigate('/', { replace: true });
  const hasAccountSession = Boolean(auth.user) && !auth.isAnonymous;

  // Phiên của người khác (hoặc chính họ: chưa biết được trước khi dùng token) đang mở: không thay
  // lặng lẽ. Phiên ẩn danh (khách mở khoá không gian) thì không hỏi: không phải tài khoản của ai.
  if (hasAccountSession && !verify.isPending) {
    const who =
      auth.user?.email || auth.profile?.display_name || t('emailAuth.confirm.someAccount');
    return (
      <AuthCard title={t('emailAuth.confirm.conflictTitle')} subtitle={t(copy.title)}>
        <div className="space-y-4">
          <Notice
            icon={
              <ShieldAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
            }
          >
            <span className="break-words">{t('emailAuth.confirm.conflictBody', { who })}</span>
          </Notice>
          <TargetEmail email={params.email} />
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button
              className="w-full sm:w-auto sm:flex-1"
              variant="secondary"
              icon={<LogOut className="size-4" aria-hidden="true" />}
              onClick={() => verify.mutate({ replace: true })}
            >
              {t('emailAuth.confirm.signOutContinue')}
            </Button>
            <Button className="w-full sm:w-auto sm:flex-1" onClick={cancel}>
              {t('emailAuth.confirm.keepSession')}
            </Button>
          </div>
        </div>
      </AuthCard>
    );
  }

  return (
    <AuthCard title={t(copy.title)} subtitle={t(copy.body)}>
      <div className="space-y-4">
        <TargetEmail email={params.email} />
        <Notice
          icon={<ShieldAlert className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />}
        >
          {t('emailAuth.confirm.notice')}
        </Notice>
        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            className="w-full sm:w-auto sm:flex-1"
            loading={verify.isPending}
            onClick={() => verify.mutate({ replace: false })}
          >
            {t(copy.submit)}
          </Button>
          <Button
            className="w-full sm:w-auto sm:flex-1"
            variant="ghost"
            disabled={verify.isPending}
            onClick={cancel}
          >
            {t('emailAuth.confirm.cancel')}
          </Button>
        </div>
      </div>
    </AuthCard>
  );
}
