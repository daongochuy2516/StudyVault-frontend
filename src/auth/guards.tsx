import type { ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { PageSkeleton } from '../components/ui';
import { NotFoundPage } from '../features/errors/NotFoundPage';
import { useAuth, type AuthState } from './AuthContext';

/** Cần tài khoản thật (is_account). Chưa có thì sang /login?next=<trang hiện tại>. */
export function RequireAccount({ children }: { children: ReactNode }) {
  const auth = useAuth();
  const location = useLocation();
  if (auth.status === 'loading') return <PageSkeleton variant="detail" />;
  if (!auth.isAccount) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  return <>{children}</>;
}

export type RoleNeed = 'admin' | 'editor';

/** Vai trò đủ cho `need` không: 'editor' = biên tập viên hoặc admin. */
export function hasRole(
  auth: Pick<AuthState, 'isAccount' | 'isAdmin' | 'isEditor'>,
  need: RoleNeed,
): boolean {
  if (!auth.isAccount) return false;
  return auth.isAdmin || (need === 'editor' && auth.isEditor);
}

/**
 * Cần vai trò: 'admin' chỉ admin; 'editor' biên tập viên hoặc admin. Không đủ quyền thì hiện 404
 * (không lộ là trang có tồn tại). Quyền thật chặn ở Postgres.
 */
export function RequireRole({ need, children }: { need: RoleNeed; children: ReactNode }) {
  const auth = useAuth();
  const location = useLocation();
  if (auth.status === 'loading') return <PageSkeleton variant="detail" />;
  if (!auth.isAccount) {
    const next = encodeURIComponent(location.pathname + location.search);
    return <Navigate to={`/login?next=${next}`} replace />;
  }
  if (!hasRole(auth, need)) return <NotFoundPage />;
  return <>{children}</>;
}
