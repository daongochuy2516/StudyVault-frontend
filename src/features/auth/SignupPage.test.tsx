import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuthState } from '../../auth/AuthContext';
import { ToastProvider } from '../../components/ui';
import { SignupPage } from './SignupPage';

const api = vi.hoisted(() => ({
  signUp: vi.fn<typeof import('../../api/auth').signUp>(),
  checkInvite: vi.fn<typeof import('../../api/invites').checkInvite>(),
}));

vi.mock('../../api/auth', () => ({
  signUp: api.signUp,
  appUrl: (path: string) => `https://sv.test${path}`,
}));
vi.mock('../../api/invites', async () => {
  const { useQuery } = await import('@tanstack/react-query');
  return {
    checkInvite: api.checkInvite,
    // Giống bản thật nhưng gọi checkInvite đã mock.
    useInviteCheck: (code: string, enabled: boolean) =>
      useQuery({
        queryKey: ['invite-check', code],
        queryFn: () => api.checkInvite(code),
        enabled,
        retry: false,
      }),
  };
});
// Turnstile thật cần ThemeProvider + script ngoài; ở đây coi như chưa bật CAPTCHA.
vi.mock('../../components/Turnstile', () => ({ Turnstile: () => null, isCaptchaEnabled: false }));

const authState: AuthState = {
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
vi.mock('../../auth/AuthContext', () => ({ useAuth: () => authState }));

function renderAt(url: string) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/s/:slug" element={<p>Trang đích</p>} />
            <Route path="/" element={<p>Trang chủ</p>} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

async function fillForm(user: ReturnType<typeof userEvent.setup>, password = 'matkhau123') {
  await user.type(screen.getByLabelText(/^Email/), 'ban@vidu.vn');
  await user.type(screen.getByLabelText(/^Tên hiển thị/), '  Lan Anh ');
  await user.type(screen.getByLabelText(/^Mật khẩu/), password);
}

describe('SignupPage', () => {
  beforeEach(() => {
    api.signUp.mockReset();
    api.checkInvite.mockReset();
  });

  it('điền sẵn mã từ ?code= (chữ hoa, bỏ gạch ngang / khoảng trắng) và báo mã dùng được', async () => {
    api.checkInvite.mockResolvedValue({ valid: true, reason: 'ok' });
    renderAt('/signup?code=abcd-efgh%20ijkl');

    expect(screen.getByLabelText(/^Mã mời/)).toHaveValue('ABCDEFGHIJKL');
    expect(await screen.findByText('Mã mời dùng được.')).toBeInTheDocument();
    expect(api.checkInvite).toHaveBeenCalledWith('ABCDEFGHIJKL');
  });

  it('báo mã hết hạn ngay dưới ô (chỉ để thông tin)', async () => {
    api.checkInvite.mockResolvedValue({ valid: false, reason: 'expired' });
    renderAt('/signup?code=ABCDEFGHIJKL');
    expect(await screen.findByText('Mã mời đã hết hạn.')).toBeInTheDocument();
  });

  it('kiểm sớm lỗi mạng thì thôi quay "Đang kiểm tra", quay về gợi ý mặc định', async () => {
    api.checkInvite.mockRejectedValue(new Error('network'));
    renderAt('/signup?code=ABCDEFGHIJKL');
    expect(screen.getByText('Đang kiểm tra mã…')).toBeInTheDocument();
    expect(await screen.findByText('12 ký tự, có trong link mời.')).toBeInTheDocument();
    expect(screen.queryByText('Đang kiểm tra mã…')).not.toBeInTheDocument();
  });

  it('không gọi kiểm khi mã chưa đủ 12 ký tự', async () => {
    const user = userEvent.setup();
    renderAt('/signup');
    await user.type(screen.getByLabelText(/^Mã mời/), 'abc');
    await new Promise((r) => setTimeout(r, 500));
    expect(api.checkInvite).not.toHaveBeenCalled();
    expect(screen.getByText('12 ký tự, có trong link mời.')).toBeInTheDocument();
  });

  it('kiểm lại lúc gửi: mã đã bị thu hồi thì không tạo tài khoản và báo dưới ô mã', async () => {
    const user = userEvent.setup();
    api.checkInvite
      .mockResolvedValueOnce({ valid: true, reason: 'ok' })
      .mockResolvedValue({ valid: false, reason: 'revoked' });
    renderAt('/signup?code=ABCDEFGHIJKL');
    await screen.findByText('Mã mời dùng được.');
    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Tạo tài khoản' }));

    const input = screen.getByLabelText(/^Mã mời/);
    await waitFor(() => expect(input).toHaveAttribute('aria-invalid', 'true'));
    expect(api.signUp).not.toHaveBeenCalled();
    // Lỗi xuất hiện cả dưới ô lẫn trong toast.
    expect(screen.getAllByText('Mã mời đã bị thu hồi.').length).toBeGreaterThanOrEqual(2);
  });

  it('mật khẩu ngắn hơn 8 ký tự thì báo dưới ô và không gửi', async () => {
    const user = userEvent.setup();
    api.checkInvite.mockResolvedValue({ valid: true, reason: 'ok' });
    renderAt('/signup?code=ABCDEFGHIJKL');
    await fillForm(user, 'ngan');
    await user.click(screen.getByRole('button', { name: 'Tạo tài khoản' }));

    expect(screen.getByText('Mật khẩu cần ít nhất 8 ký tự.')).toBeInTheDocument();
    expect(api.signUp).not.toHaveBeenCalled();
  });

  it('đăng ký xong thì về đúng trang ?next=', async () => {
    const user = userEvent.setup();
    api.checkInvite.mockResolvedValue({ valid: true, reason: 'ok' });
    api.signUp.mockResolvedValue({ needsConfirmation: false });
    renderAt('/signup?code=ABCDEFGHIJKL&next=%2Fs%2Fhoa-hoc');
    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Tạo tài khoản' }));

    expect(await screen.findByText('Trang đích')).toBeInTheDocument();
    expect(api.signUp).toHaveBeenCalledWith({
      email: 'ban@vidu.vn',
      password: 'matkhau123',
      displayName: '  Lan Anh ',
      inviteCode: 'ABCDEFGHIJKL',
      captchaToken: undefined,
    });
  });

  it('bỏ qua ?next= trỏ ra ngoài (chống open redirect)', async () => {
    const user = userEvent.setup();
    api.checkInvite.mockResolvedValue({ valid: true, reason: 'ok' });
    api.signUp.mockResolvedValue({ needsConfirmation: false });
    renderAt('/signup?code=ABCDEFGHIJKL&next=%2F%2Fevil.example');
    await fillForm(user);
    await user.click(screen.getByRole('button', { name: 'Tạo tài khoản' }));
    expect(await screen.findByText('Trang chủ')).toBeInTheDocument();
  });

  describe('cờ email (D-48)', () => {
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it('bật cờ + GoTrue chờ xác nhận: hiện "kiểm tra hộp thư", không chuyển trang', async () => {
      vi.stubEnv('VITE_EMAIL_AUTH_ENABLED', 'true');
      const user = userEvent.setup();
      api.checkInvite.mockResolvedValue({ valid: true, reason: 'ok' });
      api.signUp.mockResolvedValue({ needsConfirmation: true });
      renderAt('/signup?code=ABCDEFGHIJKL&next=%2Fs%2Fhoa-hoc');
      await fillForm(user);
      await user.click(screen.getByRole('button', { name: 'Tạo tài khoản' }));

      expect(await screen.findByRole('heading', { name: 'Kiểm tra hộp thư' })).toBeInTheDocument();
      expect(screen.getByText(/Đã gửi liên kết xác nhận tới ban@vidu\.vn/)).toBeInTheDocument();
      expect(screen.queryByText('Trang đích')).not.toBeInTheDocument();
      expect(api.signUp).toHaveBeenCalledWith(
        expect.objectContaining({ emailRedirectTo: 'https://sv.test/s/hoa-hoc' }),
      );
    });

    it('tắt cờ: không gửi emailRedirectTo, đăng ký xong vẫn chuyển trang như cũ', async () => {
      const user = userEvent.setup();
      api.checkInvite.mockResolvedValue({ valid: true, reason: 'ok' });
      api.signUp.mockResolvedValue({ needsConfirmation: true });
      renderAt('/signup?code=ABCDEFGHIJKL');
      await fillForm(user);
      await user.click(screen.getByRole('button', { name: 'Tạo tài khoản' }));

      expect(await screen.findByText('Trang chủ')).toBeInTheDocument();
      expect(api.signUp.mock.calls[0]?.[0]).not.toHaveProperty('emailRedirectTo');
    });
  });

  it('ghi rõ admin xem được lịch sử làm bài (D-20)', () => {
    renderAt('/signup');
    expect(screen.getByText('Admin xem được lịch sử làm bài của bạn.')).toBeInTheDocument();
  });
});
