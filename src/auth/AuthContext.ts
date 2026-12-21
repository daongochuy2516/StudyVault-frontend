import type { Session, User } from '@supabase/supabase-js';
import { createContext, useContext, useMemo } from 'react';
import type { Profile } from '../api/auth';

export interface AuthState {
  /** 'loading' cho tới khi đọc xong phiên (và profile nếu có). */
  status: 'loading' | 'ready';
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  /** Phiên ẩn danh (chỉ để mở khoá mật khẩu), không phải tài khoản. */
  isAnonymous: boolean;
  /** Đăng nhập thật, có profile, không bị khoá. Khớp is_account() ở Postgres. */
  isAccount: boolean;
  isAdmin: boolean;
  /** Biên tập viên (profiles.role = 'editor', tài khoản thật đang hoạt động). Khớp is_editor(). */
  isEditor: boolean;
  /** Tạo được không gian (admin hoặc biên tập viên). Khớp can_create_space(). */
  canCreateSpace: boolean;
  /** Tài khoản đã bị khoá (profile.disabled). */
  isDisabled: boolean;
  refreshProfile: () => Promise<void>;
}

export const AuthContext = createContext<AuthState | null>(null);

/**
 * Tài khoản đang đăng nhập thật (khớp is_account()), hoặc null: khách, phiên ẩn danh, tài khoản
 * bị khoá, đang tải, hay không có AuthProvider (test, xem trước). Không ném lỗi như useAuth.
 */
export function useAccountIdentity(): { userId: string } | null {
  const auth = useContext(AuthContext);
  const userId = auth?.isAccount && auth.user ? auth.user.id : null;
  return useMemo(() => (userId === null ? null : { userId }), [userId]);
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth phải nằm trong <AuthProvider>');
  return ctx;
}
