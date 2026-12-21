import type { User } from '@supabase/supabase-js';
import { useContext, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { AuthContext } from '../../auth/AuthContext';

/**
 * Trang không bị chuyển đi khi đang ở đó: hai trang đặt mật khẩu, và /auth/confirm (đang cầm
 * token của một link trong thư: chuyển đi là mất link, người dùng phải mở lại thư).
 */
const EXEMPT_PAGES = new Set(['/welcome', '/reset-password', '/auth/confirm']);

/** Người được mời qua email, chưa tự đặt mật khẩu (admin-users `invite` đặt, setNewPassword xoá). */
export function isPendingWelcome(user: Pick<User, 'user_metadata'> | null | undefined): boolean {
  return user?.user_metadata?.sv_welcome === true;
}

/**
 * Trang phải chuyển tới, hoặc null (D-48): tài khoản còn cờ `sv_welcome` (chưa có mật khẩu) →
 * luôn về /welcome, bước này bắt buộc. Khách, phiên ẩn danh, đang tải, đang ở trang miễn: không
 * làm gì. Link trong thư không còn rơi nhầm trang (trước D-58 GoTrue có thể lùi về SITE_URL): trang
 * /auth/confirm tự chuyển đúng trang sau khi xác nhận.
 */
export function passwordSetupRedirect(input: {
  status: 'loading' | 'ready';
  user: Pick<User, 'user_metadata' | 'is_anonymous'> | null;
  pathname: string;
}): string | null {
  const { user } = input;
  if (input.status !== 'ready' || !user || user.is_anonymous) return null;
  if (EXEMPT_PAGES.has(input.pathname)) return null;
  return isPendingWelcome(user) ? '/welcome' : null;
}

/** Bọc layout gốc: người được mời chưa đặt mật khẩu luôn về /welcome (D-48). */
export function PasswordSetupGuard({ children }: { children: ReactNode }) {
  const auth = useContext(AuthContext);
  const { pathname } = useLocation();
  if (!auth) return <>{children}</>;
  const to = passwordSetupRedirect({ status: auth.status, user: auth.user, pathname });
  if (!to) return <>{children}</>;
  return <Navigate to={to} replace />;
}
