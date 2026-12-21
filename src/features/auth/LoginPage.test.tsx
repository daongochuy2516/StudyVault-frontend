import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/errors';
import type { AuthState } from '../../auth/AuthContext';
import { ToastProvider } from '../../components/ui';
import { LoginPage } from './LoginPage';

const api = vi.hoisted(() => ({
  signIn: vi.fn<typeof import('../../api/auth').signIn>(),
  signOut: vi.fn<typeof import('../../api/auth').signOut>(),
  fetchProfile: vi.fn<typeof import('../../api/auth').fetchProfile>(),
  getSession: vi.fn<typeof import('../../api/auth').getSession>(),
}));
vi.mock('../../api/auth', () => api);
vi.mock('../../components/Turnstile', () => ({ Turnstile: () => null, isCaptchaEnabled: false }));

const authState: { current: AuthState } = vi.hoisted(() => ({
  current: {
    status: 'ready',
    session: null,
    user: null,
    profile: null,
    isAnonymous: false,
    isAccount: false,
    isAdmin: false,
    isEditor: false,
    canCreateSpace: false,
    isDisabled: false,
    refreshProfile: async () => undefined,
  },
}));
vi.mock('../../auth/AuthContext', () => ({ useAuth: () => authState.current }));

const guest = { ...authState.current };

function ForgotProbe() {
  const { state } = useLocation();
  return <p>Trang quên mật khẩu {JSON.stringify(state)}</p>;
}

function renderAt(url: string) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotProbe />} />
            <Route path="/s/:slug" element={<p>Trang đích</p>} />
            <Route path="/" element={<p>Trang chủ</p>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('LoginPage', () => {
  beforeEach(() => {
    authState.current = { ...guest };
    for (const fn of Object.values(api)) fn.mockReset();
    api.signOut.mockResolvedValue(undefined);
  });

  it('đã đăng nhập thì chuyển thẳng tới ?next=', () => {
    authState.current = { ...guest, isAccount: true };
    renderAt('/login?next=%2Fs%2Fhoa-hoc');
    expect(screen.getByText('Trang đích')).toBeInTheDocument();
  });

  it('thiếu email thì báo dưới ô và không gọi signIn', async () => {
    const user = userEvent.setup();
    renderAt('/login');
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(screen.getByLabelText(/^Email/)).toHaveAttribute('aria-invalid', 'true');
    expect(api.signIn).not.toHaveBeenCalled();
  });

  it('tài khoản bị khoá (GoTrue trả user_banned) thì báo "Tài khoản đã bị khoá"', async () => {
    const user = userEvent.setup();
    api.signIn.mockRejectedValue(new ApiError('user_banned', 400));
    renderAt('/login');
    await user.type(screen.getByLabelText(/^Email/), 'ban@vidu.vn');
    await user.type(screen.getByLabelText(/^Mật khẩu/), 'matkhau123');
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByText('Tài khoản đã bị khoá')).toBeInTheDocument();
    expect(api.signIn).toHaveBeenCalledWith('ban@vidu.vn', 'matkhau123', undefined);
  });

  it('đăng nhập được nhưng profile bị khoá thì đăng xuất ngay và báo khoá', async () => {
    const user = userEvent.setup();
    api.signIn.mockResolvedValue(undefined);
    api.getSession.mockResolvedValue({ user: { id: 'u1' } } as never);
    api.fetchProfile.mockResolvedValue({ id: 'u1', disabled: true } as never);
    renderAt('/login');
    await user.type(screen.getByLabelText(/^Email/), 'ban@vidu.vn');
    await user.type(screen.getByLabelText(/^Mật khẩu/), 'matkhau123');
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByText('Tài khoản đã bị khoá')).toBeInTheDocument();
    expect(api.signOut).toHaveBeenCalled();
  });

  it('đăng nhập thành công thì về ?next=', async () => {
    const user = userEvent.setup();
    api.signIn.mockResolvedValue(undefined);
    api.getSession.mockResolvedValue({ user: { id: 'u1' } } as never);
    api.fetchProfile.mockResolvedValue({ id: 'u1', disabled: false } as never);
    renderAt('/login?next=%2Fs%2Fhoa-hoc');
    await user.type(screen.getByLabelText(/^Email/), 'ban@vidu.vn');
    await user.type(screen.getByLabelText(/^Mật khẩu/), 'matkhau123');
    await user.click(screen.getByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByText('Trang đích')).toBeInTheDocument();
    expect(api.signOut).not.toHaveBeenCalled();
  });

  it('link đăng ký giữ ?next=', () => {
    renderAt('/login?next=%2Fs%2Fhoa-hoc');
    expect(screen.getByRole('link', { name: 'Đăng ký' })).toHaveAttribute(
      'href',
      '/signup?next=%2Fs%2Fhoa-hoc',
    );
  });

  it('"Quên mật khẩu?" hướng dẫn liên hệ admin', async () => {
    const user = userEvent.setup();
    renderAt('/login');
    await user.click(screen.getByRole('button', { name: 'Quên mật khẩu?' }));
    expect(screen.getByText('Liên hệ admin để đặt lại mật khẩu.')).toBeInTheDocument();
  });

  describe('cờ email bật (D-48)', () => {
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it('"Quên mật khẩu?" là link sang /forgot-password, mang theo email đã gõ qua state', async () => {
      vi.stubEnv('VITE_EMAIL_AUTH_ENABLED', 'true');
      const user = userEvent.setup();
      renderAt('/login');
      await user.type(screen.getByLabelText(/^Email/), ' ban@vidu.vn ');
      await user.click(screen.getByRole('link', { name: 'Quên mật khẩu?' }));
      expect(
        await screen.findByText('Trang quên mật khẩu {"email":"ban@vidu.vn"}'),
      ).toBeInTheDocument();
    });
  });
});
