import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTH_LANDING_KEY,
  captureAuthLanding,
  clearAuthLanding,
  getAuthLanding,
  parseAuthLanding,
  requestPasswordReset,
  retargetAuthLanding,
  setNewPassword,
  signUp,
} from './auth';
import { ApiError } from './errors';

const auth = vi.hoisted(() => ({
  resetPasswordForEmail: vi.fn<(email: string, opts: unknown) => Promise<unknown>>(),
  updateUser: vi.fn<(attrs: unknown) => Promise<unknown>>(),
  signUp: vi.fn<(input: { options: Record<string, unknown> }) => Promise<unknown>>(),
}));
vi.mock('./client', () => ({ db: () => ({ auth }) }));
vi.mock('../lib/supabase', () => ({ supabase: null }));

const NOW = Date.UTC(2026, 11, 21, 8, 0, 0);
const ORIGIN = window.location.origin;

describe('parseAuthLanding', () => {
  it('link hợp lệ (implicit): lấy type và trang, không có lỗi', () => {
    const l = parseAuthLanding(
      'https://sv.test/welcome#access_token=a.b.c&expires_in=3600&refresh_token=r&token_type=bearer&type=recovery',
      NOW,
    );
    expect(l).toEqual({ type: 'recovery', path: '/welcome', error: null, at: NOW });
  });

  it('link hết hạn: GoTrue gắn error_code (trong hash hoặc query)', () => {
    expect(
      parseAuthLanding(
        'https://sv.test/reset-password#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired',
        NOW,
      ),
    ).toEqual({
      type: null,
      path: '/reset-password',
      error: { code: 'otp_expired', description: 'Email link is invalid or has expired' },
      at: NOW,
    });
    expect(parseAuthLanding('https://sv.test/welcome?error=server_error', NOW)?.error?.code).toBe(
      'server_error',
    );
  });

  it('không phải link của Auth, hoặc type lạ', () => {
    expect(parseAuthLanding('https://sv.test/s/triet-hoc#muc-2', NOW)).toBeNull();
    expect(parseAuthLanding('khong-phai-url', NOW)).toBeNull();
    expect(parseAuthLanding('https://sv.test/#access_token=x&type=hack', NOW)?.type).toBeNull();
  });
});

describe('capture / get / clear', () => {
  beforeEach(() => {
    clearAuthLanding();
    sessionStorage.clear();
  });

  it('link hợp lệ được nhớ trong sessionStorage (tải lại /welcome vẫn còn)', () => {
    captureAuthLanding('https://sv.test/welcome#access_token=x&type=invite', NOW);
    expect(getAuthLanding(NOW)?.type).toBe('invite');
    expect(JSON.parse(sessionStorage.getItem(AUTH_LANDING_KEY) ?? '{}')).toMatchObject({
      type: 'invite',
      path: '/welcome',
    });
    // Mất bản trong bộ nhớ (tải lại trang) → đọc từ sessionStorage.
    const raw = sessionStorage.getItem(AUTH_LANDING_KEY);
    clearAuthLanding();
    sessionStorage.setItem(AUTH_LANDING_KEY, raw ?? '');
    expect(getAuthLanding(NOW + 60_000)?.type).toBe('invite');
  });

  it('quá 1 giờ, dữ liệu hỏng hoặc sai dạng thì bỏ và xoá', () => {
    sessionStorage.setItem(
      AUTH_LANDING_KEY,
      JSON.stringify({ type: 'recovery', path: '/welcome', error: null, at: NOW }),
    );
    expect(getAuthLanding(NOW + 61 * 60_000)).toBeNull();
    expect(sessionStorage.getItem(AUTH_LANDING_KEY)).toBeNull();

    sessionStorage.setItem(AUTH_LANDING_KEY, '{hong');
    expect(getAuthLanding(NOW)).toBeNull();
    sessionStorage.setItem(AUTH_LANDING_KEY, JSON.stringify({ type: 'root', at: NOW }));
    expect(getAuthLanding(NOW)).toBeNull();
  });

  it('retargetAuthLanding: đổi trang đích trong bộ nhớ và sessionStorage (chỉ chuyển một lần)', () => {
    captureAuthLanding('https://sv.test/#access_token=x&type=recovery', Date.now());
    expect(getAuthLanding()?.path).toBe('/');
    retargetAuthLanding('/reset-password');
    expect(getAuthLanding()).toMatchObject({ type: 'recovery', path: '/reset-password' });
    expect(JSON.parse(sessionStorage.getItem(AUTH_LANDING_KEY) ?? '{}')).toMatchObject({
      path: '/reset-password',
    });
    // Không có link thì không làm gì.
    clearAuthLanding();
    retargetAuthLanding('/welcome');
    expect(getAuthLanding()).toBeNull();
    expect(sessionStorage.getItem(AUTH_LANDING_KEY)).toBeNull();
  });

  it('link lỗi chỉ giữ trong bộ nhớ, không ghi sessionStorage', () => {
    captureAuthLanding('https://sv.test/welcome#error_code=otp_expired', NOW);
    expect(getAuthLanding(NOW)?.error?.code).toBe('otp_expired');
    expect(sessionStorage.getItem(AUTH_LANDING_KEY)).toBeNull();
    clearAuthLanding();
    expect(getAuthLanding(NOW)).toBeNull();
  });
});

describe('gọi GoTrue', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('requestPasswordReset: redirect về /reset-password của origin hiện tại, kèm captcha', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({ data: {}, error: null });
    await requestPasswordReset('  ban@vidu.vn ', 'tok');
    expect(auth.resetPasswordForEmail).toHaveBeenCalledWith('ban@vidu.vn', {
      redirectTo: `${ORIGIN}/reset-password`,
      captchaToken: 'tok',
    });
  });

  it('requestPasswordReset: quá giới hạn gửi → rate_limited', async () => {
    auth.resetPasswordForEmail.mockResolvedValue({
      data: null,
      error: { code: 'over_email_send_rate_limit', status: 429, message: 'limit' },
    });
    await expect(requestPasswordReset('a@b.vn')).rejects.toMatchObject({ code: 'rate_limited' });
  });

  it('setNewPassword: đặt mật khẩu và xoá cờ sv_welcome; ngắn quá thì không gọi', async () => {
    auth.updateUser.mockResolvedValue({ data: {}, error: null });
    await setNewPassword('matkhau-moi');
    expect(auth.updateUser).toHaveBeenCalledWith({
      password: 'matkhau-moi',
      data: { sv_welcome: null },
    });
    await expect(setNewPassword('ngan')).rejects.toBeInstanceOf(ApiError);
    expect(auth.updateUser).toHaveBeenCalledTimes(1);
  });

  it('setNewPassword: trùng mật khẩu cũ → same_password', async () => {
    auth.updateUser.mockResolvedValue({
      data: null,
      error: { code: 'same_password', status: 422, message: 'same' },
    });
    await expect(setNewPassword('matkhau-cu1')).rejects.toMatchObject({ code: 'same_password' });
  });

  it('signUp: không có phiên = chờ xác nhận email; emailRedirectTo chỉ gửi khi có', async () => {
    auth.signUp.mockResolvedValue({ data: { user: { id: 'u' }, session: null }, error: null });
    const input = {
      email: ' a@b.vn ',
      password: 'matkhau123',
      displayName: ' An ',
      inviteCode: 'ABCDEFGHIJKL',
    };
    await expect(signUp(input)).resolves.toEqual({ needsConfirmation: true });
    expect(auth.signUp.mock.calls[0]?.[0].options).not.toHaveProperty('emailRedirectTo');

    auth.signUp.mockResolvedValue({ data: { user: { id: 'u' }, session: {} }, error: null });
    await expect(signUp({ ...input, emailRedirectTo: 'https://sv.test/' })).resolves.toEqual({
      needsConfirmation: false,
    });
    expect(auth.signUp.mock.calls[1]?.[0].options.emailRedirectTo).toBe('https://sv.test/');
  });
});
