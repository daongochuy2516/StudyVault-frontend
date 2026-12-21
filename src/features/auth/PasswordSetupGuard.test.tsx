import type { User } from '@supabase/supabase-js';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Outlet, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthLanding } from '../../api/auth';
import { AuthContext, type AuthState } from '../../auth/AuthContext';
import { isPendingWelcome, passwordSetupRedirect, PasswordSetupGuard } from './PasswordSetupGuard';

const api = vi.hoisted(() => ({
  getAuthLanding: vi.fn<() => AuthLanding | null>(),
  retargetAuthLanding: vi.fn<(path: string) => void>(),
}));
vi.mock('../../api/auth', () => ({
  getAuthLanding: api.getAuthLanding,
  retargetAuthLanding: api.retargetAuthLanding,
}));

const pending = { user_metadata: { sv_welcome: true }, is_anonymous: false };
const active = { user_metadata: { display_name: 'A' }, is_anonymous: false };
const recoveryAtRoot: AuthLanding = { type: 'recovery', path: '/', error: null, at: 1 };

describe('passwordSetupRedirect', () => {
  const base = { status: 'ready' as const, pathname: '/help', landing: null };

  it('tài khoản còn sv_welcome: mọi trang → /welcome, trừ hai trang đặt mật khẩu', () => {
    expect(passwordSetupRedirect({ ...base, user: pending })).toBe('/welcome');
    expect(passwordSetupRedirect({ ...base, user: pending, pathname: '/' })).toBe('/welcome');
    expect(passwordSetupRedirect({ ...base, user: pending, pathname: '/welcome' })).toBeNull();
    expect(
      passwordSetupRedirect({ ...base, user: pending, pathname: '/reset-password' }),
    ).toBeNull();
  });

  it('GoTrue lùi về SITE_URL (link recovery rơi vào /): → /reset-password; người được mời → /welcome', () => {
    expect(
      passwordSetupRedirect({ ...base, user: active, pathname: '/', landing: recoveryAtRoot }),
    ).toBe('/reset-password');
    expect(
      passwordSetupRedirect({ ...base, user: pending, pathname: '/', landing: recoveryAtRoot }),
    ).toBe('/welcome');
    // Đã chuyển rồi (landing trỏ về trang đặt mật khẩu), link lỗi, link xác nhận đăng ký: thôi.
    for (const landing of [
      { ...recoveryAtRoot, path: '/reset-password' },
      { ...recoveryAtRoot, type: null, error: { code: 'otp_expired', description: '' } },
      { ...recoveryAtRoot, type: 'signup' as const },
    ]) {
      expect(passwordSetupRedirect({ ...base, user: active, pathname: '/', landing })).toBeNull();
    }
  });

  it('khách, phiên ẩn danh, đang tải, tài khoản bình thường: không làm gì', () => {
    expect(passwordSetupRedirect({ ...base, user: null })).toBeNull();
    expect(passwordSetupRedirect({ ...base, user: { ...pending, is_anonymous: true } })).toBeNull();
    expect(passwordSetupRedirect({ ...base, status: 'loading', user: pending })).toBeNull();
    expect(passwordSetupRedirect({ ...base, user: active })).toBeNull();
  });

  it('isPendingWelcome chỉ nhận đúng true (setNewPassword đặt null)', () => {
    expect(isPendingWelcome(pending)).toBe(true);
    expect(isPendingWelcome({ user_metadata: { sv_welcome: null } })).toBe(false);
    expect(isPendingWelcome({ user_metadata: { sv_welcome: 'true' } })).toBe(false);
    expect(isPendingWelcome(null)).toBe(false);
  });
});

function authWith(user: Partial<User> | null): AuthState {
  return {
    status: 'ready',
    session: null,
    user: user as User | null,
    profile: null,
    isAnonymous: false,
    isAccount: Boolean(user),
    isAdmin: false,
    isEditor: false,
    canCreateSpace: false,
    isDisabled: false,
    refreshProfile: async () => undefined,
  };
}

function renderAt(url: string, auth: AuthState | null) {
  const tree = (
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route
          element={
            <PasswordSetupGuard>
              <Outlet />
            </PasswordSetupGuard>
          }
        >
          <Route path="/" element={<p>Trang chủ</p>} />
          <Route path="/help" element={<p>Trợ giúp</p>} />
          <Route path="/welcome" element={<p>Trang chào mừng</p>} />
          <Route path="/reset-password" element={<p>Trang đặt lại</p>} />
        </Route>
      </Routes>
    </MemoryRouter>
  );
  return render(auth ? <AuthContext.Provider value={auth}>{tree}</AuthContext.Provider> : tree);
}

describe('PasswordSetupGuard', () => {
  beforeEach(() => {
    api.getAuthLanding.mockReset().mockReturnValue(null);
    api.retargetAuthLanding.mockReset();
  });

  it('người được mời chưa đặt mật khẩu rời /welcome → bị đưa về /welcome', () => {
    renderAt('/help', authWith({ id: 'u1', ...pending }));
    expect(screen.getByText('Trang chào mừng')).toBeInTheDocument();
    expect(screen.queryByText('Trợ giúp')).not.toBeInTheDocument();
  });

  it('đã đặt mật khẩu (sv_welcome xoá) → đi lại bình thường', () => {
    renderAt('/help', authWith({ id: 'u1', ...active }));
    expect(screen.getByText('Trợ giúp')).toBeInTheDocument();
  });

  it('link recovery rơi vào / → /reset-password và ghi lại trang đích để chỉ chuyển một lần', () => {
    api.getAuthLanding.mockReturnValue(recoveryAtRoot);
    renderAt('/', authWith({ id: 'u1', ...active }));
    expect(screen.getByText('Trang đặt lại')).toBeInTheDocument();
    expect(api.retargetAuthLanding).toHaveBeenCalledWith('/reset-password');
  });

  it('không có AuthProvider (test, xem trước): không làm gì', () => {
    renderAt('/help', null);
    expect(screen.getByText('Trợ giúp')).toBeInTheDocument();
  });
});
