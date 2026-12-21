import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { User } from '@supabase/supabase-js';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthLanding } from '../../api/auth';
import { ApiError } from '../../api/errors';
import type { AuthState } from '../../auth/AuthContext';
import { ToastProvider } from '../../components/ui';
import { linkPageState, ResetPasswordPage, WelcomePage } from './PasswordLinkPage';

const api = vi.hoisted(() => ({
  getAuthLanding: vi.fn<() => AuthLanding | null>(),
  clearAuthLanding: vi.fn<() => void>(),
  setNewPassword: vi.fn<(password: string) => Promise<void>>(),
}));
vi.mock('../../api/auth', () => api);

const guest: AuthState = {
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
};
const authState = vi.hoisted(() => ({ current: null as unknown as AuthState }));
vi.mock('../../auth/AuthContext', () => ({ useAuth: () => authState.current }));

const invited: AuthState = {
  ...guest,
  user: { id: 'u1', email: 'moi@vidu.vn', is_anonymous: false } as User,
  profile: { display_name: 'Lan Anh' } as AuthState['profile'],
  isAccount: true,
};

const recovery: AuthLanding = { type: 'recovery', path: '/welcome', error: null, at: 1 };

function renderAt(url: string) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route path="/welcome" element={<WelcomePage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/" element={<p>Trang chủ</p>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('linkPageState', () => {
  const base = { status: 'ready' as const, hasAccountSession: true, landing: recovery };
  it('đang tải phiên', () => {
    expect(linkPageState({ ...base, status: 'loading' })).toBe('loading');
  });
  it('link hỏng thắng mọi thứ (kể cả đang đăng nhập)', () => {
    const err = (code: string): AuthLanding => ({
      ...recovery,
      type: null,
      error: { code, description: '' },
    });
    expect(linkPageState({ ...base, landing: err('otp_expired') })).toBe('expired');
    expect(linkPageState({ ...base, landing: err('access_denied') })).toBe('expired');
    expect(linkPageState({ ...base, landing: err('bad_jwt') })).toBe('invalid');
  });
  it('có phiên từ link recovery / invite / magiclink → form', () => {
    expect(linkPageState(base)).toBe('form');
    expect(linkPageState({ ...base, landing: { ...recovery, type: 'magiclink' } })).toBe('form');
  });
  it('link xác nhận đăng ký không mở form đặt mật khẩu; đăng nhập thường → signed-in', () => {
    expect(linkPageState({ ...base, landing: { ...recovery, type: 'signup' } })).toBe('signed-in');
    expect(linkPageState({ ...base, landing: null })).toBe('signed-in');
  });
  it('không có phiên tài khoản (khách / ẩn danh) → invalid', () => {
    expect(linkPageState({ ...base, hasAccountSession: false })).toBe('invalid');
  });
  it('người được mời chưa đặt mật khẩu (sv_welcome): form kể cả khi không còn nhớ link', () => {
    expect(linkPageState({ ...base, landing: null, pendingWelcome: true })).toBe('form');
    expect(
      linkPageState({ ...base, landing: { ...recovery, type: 'signup' }, pendingWelcome: true }),
    ).toBe('form');
    // Link hỏng / không có phiên vẫn thắng.
    expect(linkPageState({ ...base, hasAccountSession: false, pendingWelcome: true })).toBe(
      'invalid',
    );
  });
});

describe('WelcomePage / ResetPasswordPage', () => {
  beforeEach(() => {
    authState.current = invited;
    api.getAuthLanding.mockReturnValue(recovery);
    api.setNewPassword.mockReset();
    api.clearAuthLanding.mockReset();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('chào đúng người, bắt đặt mật khẩu (khớp hai lần, ≥ 8 ký tự) rồi về trang chủ', async () => {
    const user = userEvent.setup();
    api.setNewPassword.mockResolvedValue(undefined);
    renderAt('/welcome');
    expect(screen.getByRole('heading', { name: 'Chào mừng đến StudyVault' })).toBeInTheDocument();
    expect(screen.getByText('Xin chào Lan Anh!')).toBeInTheDocument();
    expect(screen.getByText('Tài khoản: moi@vidu.vn')).toBeInTheDocument();

    const submit = screen.getByRole('button', { name: 'Đặt mật khẩu và bắt đầu' });
    await user.type(screen.getByLabelText(/^Mật khẩu mới/), 'ngan');
    await user.click(submit);
    expect(screen.getByText('Mật khẩu cần ít nhất 8 ký tự.')).toBeInTheDocument();

    await user.clear(screen.getByLabelText(/^Mật khẩu mới/));
    await user.type(screen.getByLabelText(/^Mật khẩu mới/), 'matkhau-moi');
    await user.type(screen.getByLabelText(/^Nhập lại mật khẩu/), 'matkhau-khac');
    await user.click(submit);
    expect(screen.getByText('Hai lần nhập không khớp.')).toBeInTheDocument();
    expect(api.setNewPassword).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText(/^Nhập lại mật khẩu/));
    await user.type(screen.getByLabelText(/^Nhập lại mật khẩu/), 'matkhau-moi');
    await user.click(submit);
    expect(await screen.findByText('Trang chủ')).toBeInTheDocument();
    expect(api.setNewPassword.mock.calls[0]?.[0]).toBe('matkhau-moi');
    expect(api.clearAuthLanding).toHaveBeenCalled();
  });

  it('mật khẩu trùng mật khẩu cũ: báo ngay dưới ô', async () => {
    const user = userEvent.setup();
    api.setNewPassword.mockRejectedValue(new ApiError('same_password'));
    renderAt('/reset-password');
    expect(screen.getByRole('heading', { name: 'Đặt mật khẩu mới' })).toBeInTheDocument();
    await user.type(screen.getByLabelText(/^Mật khẩu mới/), 'matkhau-cu1');
    await user.type(screen.getByLabelText(/^Nhập lại mật khẩu/), 'matkhau-cu1');
    await user.click(screen.getByRole('button', { name: 'Lưu mật khẩu' }));
    expect(await screen.findAllByText('Mật khẩu mới phải khác mật khẩu cũ.')).not.toHaveLength(0);
    expect(screen.queryByText('Trang chủ')).not.toBeInTheDocument();
  });

  it('link hết hạn ở /reset-password: cờ bật thì mời gửi link mới', () => {
    vi.stubEnv('VITE_EMAIL_AUTH_ENABLED', 'true');
    authState.current = guest;
    api.getAuthLanding.mockReturnValue({
      type: null,
      path: '/reset-password',
      error: { code: 'otp_expired', description: '' },
      at: 1,
    });
    renderAt('/reset-password');
    expect(screen.getByText(/Liên kết đã hết hạn hoặc đã được dùng/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Gửi liên kết mới' })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
  });

  it('/welcome không có link hợp lệ: nhờ admin gửi lại (không tự gửi được)', () => {
    vi.stubEnv('VITE_EMAIL_AUTH_ENABLED', 'true');
    authState.current = guest;
    api.getAuthLanding.mockReturnValue(null);
    renderAt('/welcome');
    expect(screen.getByText(/Không tìm thấy liên kết hợp lệ/)).toBeInTheDocument();
    expect(screen.getByText('Nhờ admin gửi lại liên kết mời cho bạn.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Gửi liên kết mới' })).not.toBeInTheDocument();
  });

  it('/welcome ở tab khác (không còn link) nhưng tài khoản còn sv_welcome: vẫn bắt đặt mật khẩu', () => {
    authState.current = {
      ...invited,
      user: { ...invited.user, user_metadata: { sv_welcome: true } } as User,
    };
    api.getAuthLanding.mockReturnValue(null);
    const { container } = renderAt('/welcome');
    expect(screen.getByRole('heading', { name: 'Chào mừng đến StudyVault' })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Mật khẩu mới/)).toBeInTheDocument();
    // Ô username ẩn để trình quản lý mật khẩu lưu kèm email.
    const username = container.querySelector('input[autocomplete="username"]');
    expect(username).toHaveValue('moi@vidu.vn');
    expect(username).not.toBeVisible();
  });

  it('đã đăng nhập bình thường, mở thẳng /reset-password: chỉ sang trang Tài khoản', () => {
    api.getAuthLanding.mockReturnValue(null);
    renderAt('/reset-password');
    expect(screen.getByRole('heading', { name: 'Bạn đang đăng nhập' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mở trang Tài khoản' })).toHaveAttribute(
      'href',
      '/account',
    );
    expect(screen.queryByLabelText(/^Mật khẩu mới/)).not.toBeInTheDocument();
  });
});
