import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../api/errors';
import { ToastProvider } from '../../components/ui';
import { ForgotPasswordPage, revealsResetError } from './ForgotPasswordPage';

const api = vi.hoisted(() => ({
  requestPasswordReset: vi.fn<(email: string, captchaToken?: string) => Promise<void>>(),
}));
vi.mock('../../api/auth', () => api);
vi.mock('../../components/Turnstile', () => ({ Turnstile: () => null, isCaptchaEnabled: false }));

function renderAt(state?: unknown) {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[{ pathname: '/forgot-password', state }]}>
          <Routes>
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          </Routes>
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

describe('revealsResetError', () => {
  it('chỉ lỗi như nhau với mọi email mới được báo', () => {
    for (const code of ['captcha_failed', 'network', 'invalid_email', 'not_configured'])
      expect(revealsResetError(new ApiError(code))).toBe(true);
    for (const code of ['rate_limited', 'unexpected_failure', 'unknown'])
      expect(revealsResetError(new ApiError(code))).toBe(false);
    expect(revealsResetError(new Error('x'))).toBe(false);
  });
});

describe('ForgotPasswordPage', () => {
  beforeEach(() => {
    api.requestPasswordReset.mockReset();
  });
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('cờ tắt: chỉ hướng dẫn liên hệ admin, không có form', () => {
    renderAt();
    expect(screen.getByText(/Liên hệ admin để đặt lại mật khẩu/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Gửi liên kết' })).not.toBeInTheDocument();
  });

  describe('cờ bật', () => {
    beforeEach(() => {
      vi.stubEnv('VITE_EMAIL_AUTH_ENABLED', 'true');
    });

    it('điền sẵn email từ /login, gửi xong hiện "kiểm tra hộp thư" (không lộ email có tồn tại)', async () => {
      const user = userEvent.setup();
      api.requestPasswordReset.mockResolvedValue(undefined);
      renderAt({ email: 'ban@vidu.vn' });
      expect(screen.getByLabelText(/^Email/)).toHaveValue('ban@vidu.vn');
      await user.click(screen.getByRole('button', { name: 'Gửi liên kết' }));
      expect(await screen.findByRole('heading', { name: 'Kiểm tra hộp thư' })).toBeInTheDocument();
      expect(screen.getByText(/Nếu ban@vidu\.vn có tài khoản/)).toBeInTheDocument();
      expect(api.requestPasswordReset).toHaveBeenCalledWith('ban@vidu.vn', undefined);

      await user.click(screen.getByRole('button', { name: 'Gửi lại' }));
      expect(screen.getByRole('button', { name: 'Gửi liên kết' })).toBeInTheDocument();
    });

    it('email sai dạng thì báo dưới ô, không gọi server', async () => {
      const user = userEvent.setup();
      renderAt();
      await user.type(screen.getByLabelText(/^Email/), 'khongphaiemail');
      await user.click(screen.getByRole('button', { name: 'Gửi liên kết' }));
      expect(api.requestPasswordReset).not.toHaveBeenCalled();
      expect(screen.getByLabelText(/^Email/)).toHaveAttribute('aria-invalid', 'true');
    });

    // GoTrue chỉ trả 429 (gửi lại trong 60 giây) / 500 (SMTP hỏng) cho email CÓ tài khoản; email
    // lạ luôn 200. Báo các lỗi đó là lộ email nào tồn tại → phải hiện y như khi gửi được.
    it.each([
      ['rate_limited', new ApiError('rate_limited', 429)],
      ['lỗi server khi gửi thư', new ApiError('unexpected_failure', 500)],
      ['lỗi lạ', new Error('boom')],
    ])('%s: hiện màn "kiểm tra hộp thư" như khi gửi được, không báo lỗi', async (_name, err) => {
      const user = userEvent.setup();
      api.requestPasswordReset.mockRejectedValue(err);
      renderAt({ email: 'ban@vidu.vn' });
      await user.click(screen.getByRole('button', { name: 'Gửi liên kết' }));
      expect(await screen.findByRole('heading', { name: 'Kiểm tra hộp thư' })).toBeInTheDocument();
      expect(screen.getByText(/Nếu ban@vidu\.vn có tài khoản/)).toBeInTheDocument();
      expect(screen.queryByText(/Thử quá nhiều lần/)).not.toBeInTheDocument();
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('lỗi không phụ thuộc email (captcha): báo lỗi, vẫn ở form', async () => {
      const user = userEvent.setup();
      api.requestPasswordReset.mockRejectedValue(new ApiError('captcha_failed'));
      renderAt({ email: 'ban@vidu.vn' });
      await user.click(screen.getByRole('button', { name: 'Gửi liên kết' }));
      expect(await screen.findByText(/captcha|xác minh/i)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Gửi liên kết' })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Kiểm tra hộp thư' })).not.toBeInTheDocument();
    });
  });
});
