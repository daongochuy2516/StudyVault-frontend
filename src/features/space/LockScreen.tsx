import { Lock, LogIn, ShieldOff, UserRound, UsersRound } from 'lucide-react';
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useLocation } from 'react-router';
import { useUnlockSpace } from '../../api/access';
import { errorMessage } from '../../api/errors';
import { useAuth } from '../../auth/AuthContext';
import { MarkdownView } from '../../components/MarkdownView';
import { Turnstile, isCaptchaEnabled } from '../../components/Turnstile';
import { Button, ButtonLink, PasswordField, useNotify } from '../../components/ui';
import { t } from '../../i18n/t';
import { formatRelative, formatTime } from '../../lib/format';
import { SpaceCover } from './spaceArt';
import type { GateAccess } from './types';

/** Link đăng nhập quay lại đúng trang đang đứng (không gian hoặc mục bên trong). */
function useLoginHref(): string {
  const { pathname } = useLocation();
  return `/login?next=${encodeURIComponent(pathname)}`;
}

/** Rung nhẹ ô mật khẩu khi sai (09-ui-ux §3.3). Dùng Web Animations để khỏi thêm keyframe vào CSS chung. */
function shake(el: HTMLElement | null) {
  if (!el || typeof el.animate !== 'function') return;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  el.animate(
    [
      { transform: 'translateX(0)' },
      { transform: 'translateX(-8px)' },
      { transform: 'translateX(8px)' },
      { transform: 'translateX(-5px)' },
      { transform: 'translateX(5px)' },
      { transform: 'translateX(0)' },
    ],
    { duration: 360, easing: 'ease-in-out' },
  );
}

/** Cửa sổ chặn của unlock_space (003_spaces.sql), dùng khi server không gửi retry_at. */
const RATE_LIMIT_MS = 15 * 60_000;

function PasswordForm({ access }: { access: GateAccess }) {
  const { space } = access;
  const { session, isAccount, isDisabled } = useAuth();
  const notify = useNotify();
  const unlock = useUnlockSpace(space.slug);
  const loginHref = useLoginHref();

  const [password, setPassword] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [retryAt, setRetryAt] = useState<string | null>(null);
  const [blocked, setBlocked] = useState(false);
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaKey, setCaptchaKey] = useState(0);
  const shakeRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Turnstile chỉ cần khi phải tạo phiên ẩn danh (chưa có phiên nào). Đã đăng nhập / đã có
  // phiên ẩn danh thì unlock_space gọi thẳng, không bắt khách giải CAPTCHA.
  const needCaptcha = isCaptchaEnabled && !session;

  // Hết thời gian chặn thì tự mở lại nút, khỏi bắt người dùng tải lại trang.
  useEffect(() => {
    if (!blocked) return;
    const until = retryAt ? new Date(retryAt).getTime() - Date.now() : NaN;
    if (!Number.isFinite(until)) return;
    const id = window.setTimeout(() => setBlocked(false), Math.max(0, until));
    return () => window.clearTimeout(id);
  }, [blocked, retryAt]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (unlock.isPending || blocked) return;
    if (!password) {
      setFieldError(t('lock.passwordRequired'));
      return;
    }
    if (needCaptcha && !captchaToken) {
      notify.info(t('lock.captchaPending'));
      return;
    }
    setFieldError(null);
    try {
      const res = await unlock.mutateAsync({
        spaceId: space.id,
        password,
        captchaToken: needCaptcha ? (captchaToken ?? undefined) : undefined,
      });
      if (res.ok) {
        // useUnlockSpace invalidate space_access → SpaceGate tự chuyển sang nội dung.
        notify.success(t('lock.unlocked'));
        return;
      }
      if (res.reason === 'wrong_password') {
        const n = res.remaining;
        setFieldError(
          n === 0
            ? t('lock.wrongLast')
            : n !== undefined && n <= 3
              ? t('lock.wrongRemaining', { n })
              : t('lock.wrong'),
        );
        shake(shakeRef.current);
        // Đưa con trỏ về ô và chọn sẵn chữ để gõ lại ngay; trình đọc màn hình đọc luôn lỗi của ô.
        inputRef.current?.focus();
        inputRef.current?.select();
      } else if (res.reason === 'rate_limited') {
        // Server luôn gửi retry_at; thiếu thì lấy mốc 15 phút (cửa sổ chặn ở unlock_space) để
        // nút không bị khoá vĩnh viễn tới khi tải lại trang.
        setRetryAt(res.retry_at ?? new Date(Date.now() + RATE_LIMIT_MS).toISOString());
        setBlocked(true);
      } else {
        notify.error(t('error.notFound'));
      }
    } catch (err) {
      notify.error(errorMessage(err));
    } finally {
      // Token Turnstile dùng một lần: lấy token mới cho lần bấm sau.
      if (needCaptcha) {
        setCaptchaToken(null);
        setCaptchaKey((k) => k + 1);
      }
    }
  }

  const retryDate = retryAt ? new Date(retryAt) : null;
  const retryValid = retryDate && !Number.isNaN(retryDate.getTime());

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div ref={shakeRef}>
        <PasswordField
          ref={inputRef}
          label={t('lock.passwordLabel')}
          name="space-password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (fieldError) setFieldError(null);
          }}
          error={fieldError}
          disabled={blocked}
        />
      </div>

      {blocked && (
        <div
          role="alert"
          className="rounded-lg border border-warning/40 bg-warning/10 px-4 py-3 text-sm"
        >
          <p className="font-semibold text-warning">{t('lock.rateLimited')}</p>
          <p className="mt-1 text-text">
            {retryValid
              ? t('lock.rateLimitedBody', {
                  time: formatTime(retryDate),
                  relative: formatRelative(retryDate.toISOString()),
                })
              : t('lock.rateLimitedNoTime')}
          </p>
        </div>
      )}

      {needCaptcha && <Turnstile onToken={setCaptchaToken} resetKey={captchaKey} action="unlock" />}

      <Button
        type="submit"
        className="w-full"
        loading={unlock.isPending}
        disabled={blocked}
        icon={<Lock className="size-4" aria-hidden="true" />}
      >
        {t('lock.submit')}
      </Button>

      {space.members_skip_password && !isAccount && !isDisabled && (
        <p className="flex items-center justify-center gap-1 text-sm text-muted">
          {t('lock.haveAccount')}
          <Link
            to={loginHref}
            className="inline-flex h-11 items-center px-1 font-medium text-accent underline-offset-2 hover:underline sm:h-auto"
          >
            {t('lock.login')}
          </Link>
        </p>
      )}
    </form>
  );
}

function Notice({
  icon,
  title,
  body,
  children,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  children?: ReactNode;
}) {
  return (
    <div className="space-y-3 text-center">
      <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-accent-soft text-accent">
        {icon}
      </div>
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="text-sm text-muted">{body}</p>
      {children}
    </div>
  );
}

function DisabledNotice() {
  return (
    <div role="note" className="rounded-lg border border-danger/40 bg-danger/10 px-4 py-3 text-sm">
      <p className="flex items-center gap-2 font-semibold text-danger">
        <ShieldOff className="size-4 shrink-0" aria-hidden="true" />
        {t('lock.disabledTitle')}
      </p>
      <p className="mt-1 text-text">{t('lock.disabledBody')}</p>
    </div>
  );
}

function LoginButton() {
  const href = useLoginHref();
  return (
    <ButtonLink
      to={href}
      className="w-full sm:w-auto"
      icon={<LogIn className="size-4" aria-hidden="true" />}
    >
      {t('lock.login')}
    </ButtonLink>
  );
}

/** Trang khoá (P1-22): bìa, tiêu đề, mô tả luôn công khai; phần dưới tuỳ lý do bị chặn. */
export function LockScreen({ access }: { access: GateAccess }) {
  const { space, reason } = access;
  const { isDisabled } = useAuth();

  let body: ReactNode;
  if (reason === 'need_password') {
    body = (
      <>
        <h2 className="flex items-center gap-2 text-lg font-semibold">
          <Lock className="size-5 text-warning" aria-hidden="true" />
          {t('lock.passwordTitle')}
        </h2>
        {isDisabled && <DisabledNotice />}
        <PasswordForm access={access} />
      </>
    );
  } else if (reason === 'not_invited') {
    body = (
      <Notice
        icon={<UsersRound className="size-6" aria-hidden="true" />}
        title={t('lock.notInvitedTitle')}
        body={t('lock.notInvitedBody')}
      >
        <ButtonLink to="/" variant="secondary">
          {t('space.backToHome')}
        </ButtonLink>
      </Notice>
    );
  } else if (isDisabled) {
    // need_login mà đã đăng nhập: chỉ có thể là tài khoản bị khoá (is_account() = false).
    body = <DisabledNotice />;
  } else {
    body = (
      <Notice
        icon={<UserRound className="size-6" aria-hidden="true" />}
        title={t('lock.membersTitle')}
        body={t('lock.membersBody')}
      >
        <LoginButton />
      </Notice>
    );
  }

  return (
    <article className="mx-auto max-w-lg overflow-hidden rounded-2xl border border-border bg-surface">
      <SpaceCover space={space} className="aspect-video w-full" />
      <div className="space-y-5 p-5 sm:p-6">
        <header className="space-y-2">
          <h1 className="text-2xl font-semibold">{space.title}</h1>
          {space.description_md && (
            <MarkdownView className="text-muted">{space.description_md}</MarkdownView>
          )}
        </header>
        {body}
      </div>
    </article>
  );
}
