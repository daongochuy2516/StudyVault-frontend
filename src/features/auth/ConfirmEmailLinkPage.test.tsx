import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { User } from '@supabase/supabase-js';
import { MemoryRouter, Route, Routes, useLocation, type InitialEntry } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EmailLinkResult, EmailLinkType } from '../../api/auth';
import { ApiError } from '../../api/errors';
import type { AuthState } from '../../auth/AuthContext';
import { ToastProvider } from '../../components/ui';
import { ConfirmEmailLinkPage } from './ConfirmEmailLinkPage';

const calls = vi.hoisted(() => ({ order: [] as string[] }));
const api = vi.hoisted(() => ({
  EMAIL_LINK_TYPES: ['recovery', 'invite', 'magiclink', 'signup', 'email', 'email_change'],
  verifyEmailLink: vi.fn<(hash: string, type: EmailLinkType) => Promise<EmailLinkResult>>(),
  signOut: vi.fn<() => Promise<void>>(),
  rememberAuthLanding: vi.fn<(input: unknown) => void>(),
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

const signedInOther: AuthState = {
  ...guest,
  user: { id: 'khac', email: 'nguoi-dang-dung@vidu.vn', is_anonymous: false } as User,
  profile: { display_name: 'Người đang dùng' } as AuthState['profile'],
  isAccount: true,
};

const HASH = 'a3f1c0de9b8e7d6c5b4a39281706f5e4d3c2b1a0f9e8d7c6b5a49382';
const ok = (over: Partial<EmailLinkResult> = {}): EmailLinkResult => ({
  userId: 'u1',
  email: 'moi@vidu.vn',
  newEmail: null,
  pendingWelcome: false,
  hasSession: true,
  ...over,
});

function Where() {
  const location = useLocation();
  return <output data-testid="where">{location.pathname + location.search + location.hash}</output>;
}

function renderAt(entry: InitialEntry) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[entry]}>
          <Routes>
            <Route path="/auth/confirm" element={<ConfirmEmailLinkPage />} />
            <Route path="/reset-password" element={<p>Trang đặt lại</p>} />
            <Route path="/welcome" element={<p>Trang chào mừng</p>} />
            <Route path="/account" element={<p>Trang tài khoản</p>} />
            <Route path="/s/:slug" element={<p>Trang không gian</p>} />
            <Route path="/" element={<p>Trang chủ</p>} />
          </Routes>
          <Where />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const TARGET = 'moi@vidu.vn';
const link = (type: string, next?: string, email: string | null = TARGET) =>
  `/auth/confirm?token_hash=${HASH}&type=${type}` +
  (email === null ? '' : `&email=${encodeURIComponent(email)}`) +
  (next === undefined ? '' : `&next=${encodeURIComponent(next)}`);

beforeEach(() => {
  vi.stubEnv('VITE_EMAIL_AUTH_ENABLED', 'true');
  authState.current = guest;
  calls.order.length = 0;
  api.verifyEmailLink.mockReset().mockImplementation(async () => {
    calls.order.push('verify');
    return ok();
  });
  api.signOut.mockReset().mockImplementation(async () => {
    calls.order.push('signOut');
  });
  api.rememberAuthLanding.mockReset();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe('ConfirmEmailLinkPage (/auth/confirm, 10 §4b)', () => {
  it('mở trang không dùng link; xoá token khỏi URL; chỉ verify khi bấm, rồi sang /reset-password', async () => {
    const user = userEvent.setup();
    renderAt(link('recovery'));
    expect(
      await screen.findByRole('heading', { name: 'Đặt mật khẩu qua liên kết' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/auth\/confirm$/);
    expect(api.verifyEmailLink).not.toHaveBeenCalled();
    // Email đích hiện rõ trước khi bấm.
    expect(screen.getByText('Liên kết này dành cho')).toBeInTheDocument();
    expect(screen.getByText(TARGET)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tiếp tục đặt mật khẩu' }));
    expect(await screen.findByText('Trang đặt lại')).toBeInTheDocument();
    expect(api.verifyEmailLink).toHaveBeenCalledExactlyOnceWith(HASH, 'recovery');
    expect(api.signOut).not.toHaveBeenCalled();
    expect(api.rememberAuthLanding).toHaveBeenCalledWith({
      type: 'recovery',
      path: '/reset-password',
      uid: 'u1',
    });
  });

  it('huỷ: về trang chủ, không verify', async () => {
    const user = userEvent.setup();
    renderAt(link('invite'));
    await user.click(await screen.findByRole('button', { name: 'Huỷ' }));
    expect(await screen.findByText('Trang chủ')).toBeInTheDocument();
    expect(api.verifyEmailLink).not.toHaveBeenCalled();
  });

  it('link recovery của người được mời (sv_welcome) → /welcome', async () => {
    const user = userEvent.setup();
    api.verifyEmailLink.mockResolvedValue(ok({ pendingWelcome: true }));
    renderAt(link('recovery'));
    await user.click(await screen.findByRole('button', { name: 'Tiếp tục đặt mật khẩu' }));
    expect(await screen.findByText('Trang chào mừng')).toBeInTheDocument();
    expect(api.rememberAuthLanding).toHaveBeenCalledWith(
      expect.objectContaining({ path: '/welcome' }),
    );
  });

  it('tải lại sau khi URL đã sạch: đọc lại link từ history state', async () => {
    const user = userEvent.setup();
    renderAt({
      pathname: '/auth/confirm',
      state: { svConfirm: { tokenHash: HASH, type: 'invite', email: TARGET, next: null } },
    });
    await user.click(await screen.findByRole('button', { name: 'Nhận lời mời' }));
    expect(await screen.findByText('Trang chào mừng')).toBeInTheDocument();
    expect(api.verifyEmailLink).toHaveBeenCalledWith(HASH, 'invite');
  });

  describe('đang đăng nhập tài khoản khác', () => {
    beforeEach(() => {
      authState.current = signedInOther;
    });

    it('không thay phiên lặng lẽ: hiện ai đang đăng nhập, không verify; huỷ thì giữ phiên', async () => {
      const user = userEvent.setup();
      renderAt(link('magiclink'));
      expect(
        await screen.findByRole('heading', { name: 'Bạn đang đăng nhập' }),
      ).toBeInTheDocument();
      expect(screen.getByText(/nguoi-dang-dung@vidu\.vn/)).toBeInTheDocument();
      expect(screen.getByText(TARGET)).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Đăng nhập' })).not.toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: 'Huỷ, giữ tài khoản này' }));
      expect(await screen.findByText('Trang chủ')).toBeInTheDocument();
      expect(api.signOut).not.toHaveBeenCalled();
      expect(api.verifyEmailLink).not.toHaveBeenCalled();
    });

    it('"Đăng xuất và tiếp tục": đăng xuất trước, rồi mới verify', async () => {
      const user = userEvent.setup();
      renderAt(link('magiclink', '/s/abc'));
      await user.click(await screen.findByRole('button', { name: 'Đăng xuất và tiếp tục' }));
      expect(await screen.findByText('Trang không gian')).toBeInTheDocument();
      expect(calls.order).toEqual(['signOut', 'verify']);
    });

    it('đăng xuất rồi mà link hết hạn: báo rõ đã đăng xuất', async () => {
      const user = userEvent.setup();
      api.verifyEmailLink.mockRejectedValue(new ApiError('otp_expired', 403));
      renderAt(link('invite'));
      await user.click(await screen.findByRole('button', { name: 'Đăng xuất và tiếp tục' }));
      expect(await screen.findByText(/Liên kết đã hết hạn hoặc đã được dùng/)).toBeInTheDocument();
      expect(
        screen.getByText('Bạn đã được đăng xuất khỏi tài khoản trước đó.'),
      ).toBeInTheDocument();
      expect(screen.getByText('Nhờ admin gửi lại liên kết mời cho bạn.')).toBeInTheDocument();
    });
  });

  it('phiên ẩn danh (khách mở khoá) không bị coi là tài khoản đang dùng', async () => {
    authState.current = {
      ...guest,
      user: { id: 'anon', is_anonymous: true } as User,
      isAnonymous: true,
    };
    renderAt(link('signup'));
    expect(await screen.findByRole('button', { name: 'Xác nhận email' })).toBeInTheDocument();
    expect(screen.queryByText('Bạn đang đăng nhập')).not.toBeInTheDocument();
  });

  it('next hợp lệ (cùng origin) được dùng; next ra ngoài bị bỏ, về trang chủ', async () => {
    const user = userEvent.setup();
    const first = renderAt(link('magiclink', `${window.location.origin}/s/abc`));
    await user.click(await screen.findByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByText('Trang không gian')).toBeInTheDocument();
    expect(await screen.findByText('Đã đăng nhập: moi@vidu.vn')).toBeInTheDocument();
    first.unmount();

    renderAt(link('magiclink', 'https://evil.example/phish'));
    await user.click(await screen.findByRole('button', { name: 'Đăng nhập' }));
    expect(await screen.findByText('Trang chủ')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/);
  });

  it('link hết hạn / đã dùng (recovery): báo rõ, mời gửi link mới', async () => {
    const user = userEvent.setup();
    api.verifyEmailLink.mockRejectedValue(new ApiError('otp_expired', 403));
    renderAt(link('recovery'));
    await user.click(await screen.findByRole('button', { name: 'Tiếp tục đặt mật khẩu' }));
    expect(await screen.findByRole('heading', { name: 'Liên kết không dùng được' })).toBeVisible();
    expect(screen.getByRole('alert')).toHaveTextContent(/Liên kết đã hết hạn hoặc đã được dùng/);
    expect(screen.getByRole('link', { name: 'Gửi liên kết mới' })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
    expect(screen.queryByRole('button', { name: 'Thử lại' })).not.toBeInTheDocument();
  });

  it('lỗi khác (mạng): thông báo + "Thử lại" quay về màn xác nhận', async () => {
    const user = userEvent.setup();
    api.verifyEmailLink.mockRejectedValueOnce(new ApiError('network'));
    renderAt(link('signup'));
    await user.click(await screen.findByRole('button', { name: 'Xác nhận email' }));
    expect(await screen.findByRole('heading', { name: 'Chưa dùng được liên kết' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    await user.click(await screen.findByRole('button', { name: 'Xác nhận email' }));
    expect(await screen.findByText('Trang chủ')).toBeInTheDocument();
    expect(api.verifyEmailLink).toHaveBeenCalledTimes(2);
  });

  it('đổi email hai bước (không có phiên): báo đã xác nhận, ở lại trang', async () => {
    const user = userEvent.setup();
    api.verifyEmailLink.mockResolvedValue(ok({ hasSession: false }));
    renderAt(link('email_change'));
    await user.click(await screen.findByRole('button', { name: 'Xác nhận' }));
    expect(await screen.findByRole('heading', { name: 'Đã xác nhận' })).toBeInTheDocument();
    expect(api.rememberAuthLanding).not.toHaveBeenCalled();
  });

  describe('email đích phải khớp tài khoản vừa đăng nhập (chống login CSRF)', () => {
    it('token của tài khoản khác: đăng xuất ngay sau verify, báo lỗi, không chuyển trang', async () => {
      const user = userEvent.setup();
      api.verifyEmailLink.mockImplementation(async () => {
        calls.order.push('verify');
        return ok({ userId: 'ke-gian', email: 'ke-gian@vidu.vn' });
      });
      renderAt(link('magiclink', '/s/abc'));
      await user.click(await screen.findByRole('button', { name: 'Đăng nhập' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        /không thuộc về email ghi trên nó/,
      );
      expect(calls.order).toEqual(['verify', 'signOut']);
      expect(api.rememberAuthLanding).not.toHaveBeenCalled();
      expect(screen.getByTestId('where')).toHaveTextContent(/^\/auth\/confirm$/);
      expect(screen.queryByText(/Đã đăng nhập:/)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Thử lại' })).not.toBeInTheDocument();
    });

    it('đổi nhãn type (hash recovery gửi dưới type=email) không lách được: vẫn so email', async () => {
      const user = userEvent.setup();
      api.verifyEmailLink.mockResolvedValue(ok({ email: 'ke-gian@vidu.vn' }));
      renderAt(link('email', '/'));
      await user.click(await screen.findByRole('button', { name: 'Xác nhận email' }));
      expect(await screen.findByRole('alert')).toHaveTextContent(
        /không thuộc về email ghi trên nó/,
      );
      expect(api.signOut).toHaveBeenCalledOnce();
      expect(api.verifyEmailLink).toHaveBeenCalledWith(HASH, 'email');
    });

    it('khớp không phân biệt hoa thường; đổi email thì khớp cả email mới', async () => {
      const user = userEvent.setup();
      api.verifyEmailLink.mockResolvedValue(ok({ email: 'MOI@vidu.vn' }));
      const first = renderAt(link('magiclink', '/s/abc', 'Moi@Vidu.vn'));
      await user.click(await screen.findByRole('button', { name: 'Đăng nhập' }));
      expect(await screen.findByText('Trang không gian')).toBeInTheDocument();
      first.unmount();

      api.verifyEmailLink.mockResolvedValue(ok({ email: 'cu@vidu.vn', newEmail: TARGET }));
      renderAt(link('email_change'));
      await user.click(await screen.findByRole('button', { name: 'Xác nhận' }));
      expect(await screen.findByText('Trang tài khoản')).toBeInTheDocument();
      expect(api.signOut).not.toHaveBeenCalled();
    });

    it('link thiếu email / email sai dạng: không nhận, không có nút xác nhận', async () => {
      for (const email of [null, 'khong-phai-email', 'a b@vidu.vn']) {
        const view = renderAt(link('recovery', undefined, email));
        expect(
          await screen.findByRole('heading', { name: 'Liên kết không dùng được' }),
        ).toBeVisible();
        expect(screen.queryAllByRole('button')).toHaveLength(0);
        view.unmount();
      }
      expect(api.verifyEmailLink).not.toHaveBeenCalled();
    });
  });

  it('thiếu / sai tham số: "Liên kết không dùng được", không có nút xác nhận', async () => {
    renderAt('/auth/confirm?token_hash=abc&type=hack');
    expect(await screen.findByRole('heading', { name: 'Liên kết không dùng được' })).toBeVisible();
    expect(screen.getByText(/Không tìm thấy liên kết hợp lệ/)).toBeInTheDocument();
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/auth\/confirm$/);
  });

  it('cờ VITE_EMAIL_AUTH_ENABLED tắt: chỉ báo chưa bật, vẫn xoá token khỏi URL, không verify', async () => {
    vi.stubEnv('VITE_EMAIL_AUTH_ENABLED', '');
    renderAt(link('recovery'));
    expect(
      await screen.findByRole('heading', { name: 'Chưa nhận liên kết qua email' }),
    ).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/auth\/confirm$/);
    expect(screen.queryByRole('button', { name: 'Tiếp tục đặt mật khẩu' })).not.toBeInTheDocument();
    expect(api.verifyEmailLink).not.toHaveBeenCalled();
  });
});
