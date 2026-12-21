import type { User } from '@supabase/supabase-js';
import { useContext, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { getAuthLanding, retargetAuthLanding, type AuthLanding } from '../../api/auth';
import { AuthContext } from '../../auth/AuthContext';

/** Trang đặt mật khẩu từ link email: không chuyển đi đâu khi đang ở đây. */
const PASSWORD_PAGES = new Set(['/welcome', '/reset-password']);
/** Link cho phép đặt mật khẩu không cần mật khẩu cũ (khớp PasswordLinkPage). */
const PASSWORD_LINK_TYPES = new Set<AuthLanding['type']>(['recovery', 'invite', 'magiclink']);

/** Người được mời qua email, chưa tự đặt mật khẩu (admin-users `invite` đặt, setNewPassword xoá). */
export function isPendingWelcome(user: Pick<User, 'user_metadata'> | null | undefined): boolean {
  return user?.user_metadata?.sv_welcome === true;
}

/**
 * Trang phải chuyển tới, hoặc null (D-48):
 * - tài khoản còn cờ `sv_welcome` (chưa có mật khẩu) → luôn về /welcome, bước này bắt buộc;
 * - vừa bấm link đặt mật khẩu nhưng GoTrue chuyển về trang khác (redirect không nằm trong allow
 *   list thì GoTrue lùi về SITE_URL) → /welcome hoặc /reset-password, một lần.
 * Khách, phiên ẩn danh, đang tải, đang ở trang đặt mật khẩu: không làm gì.
 */
export function passwordSetupRedirect(input: {
  status: 'loading' | 'ready';
  user: Pick<User, 'user_metadata' | 'is_anonymous'> | null;
  pathname: string;
  landing: AuthLanding | null;
}): string | null {
  const { user, landing } = input;
  if (input.status !== 'ready' || !user || user.is_anonymous) return null;
  if (PASSWORD_PAGES.has(input.pathname)) return null;
  if (isPendingWelcome(user)) return '/welcome';
  if (
    landing &&
    !landing.error &&
    PASSWORD_LINK_TYPES.has(landing.type) &&
    !PASSWORD_PAGES.has(landing.path)
  ) {
    return '/reset-password';
  }
  return null;
}

/** Bọc layout gốc: chuyển người vừa vào bằng link email tới trang đặt mật khẩu (D-48). */
export function PasswordSetupGuard({ children }: { children: ReactNode }) {
  const auth = useContext(AuthContext);
  const { pathname } = useLocation();
  if (!auth) return <>{children}</>;
  const landing = getAuthLanding();
  const to = passwordSetupRedirect({ status: auth.status, user: auth.user, pathname, landing });
  if (!to) return <>{children}</>;
  if (landing && !landing.error && !PASSWORD_PAGES.has(landing.path)) retargetAuthLanding(to);
  return <Navigate to={to} replace />;
}
