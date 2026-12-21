import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  AUTH_LANDING_KEY,
  clearAuthLanding,
  getAuthLanding,
  rememberAuthLanding,
  requestPasswordReset,
  setNewPassword,
  signUp,
  verifyEmailLink,
} from './auth';
import { ApiError } from './errors';

const auth = vi.hoisted(() => ({
  resetPasswordForEmail: vi.fn<(email: string, opts: unknown) => Promise<unknown>>(),
  updateUser: vi.fn<(attrs: unknown) => Promise<unknown>>(),
  signUp: vi.fn<(input: { options: Record<string, unknown> }) => Promise<unknown>>(),
  verifyOtp: vi.fn<(params: unknown) => Promise<unknown>>(),
}));
vi.mock('./client', () => ({ db: () => ({ auth }) }));
vi.mock('../lib/supabase', () => ({ supabase: null }));

const NOW = Date.UTC(2026, 11, 21, 8, 0, 0);
const ORIGIN = window.location.origin;

describe('remember / get / clear (bản ghi "vừa dùng link đặt mật khẩu")', () => {
  beforeEach(() => {
    clearAuthLanding();
    sessionStorage.clear();
  });

  it('chỉ ghi khi /auth/confirm gọi (không đọc từ URL); nhớ trong sessionStorage', () => {
    // URL kiểu implicit cũ (#access_token…) không còn tạo bản ghi nào.
    expect(getAuthLanding(NOW)).toBeNull();
    rememberAuthLanding({ type: 'invite', path: '/welcome', uid: 'u1' }, NOW);
    expect(getAuthLanding(NOW)).toEqual({ type: 'invite', path: '/welcome', uid: 'u1', at: NOW });
    expect(JSON.parse(sessionStorage.getItem(AUTH_LANDING_KEY) ?? '{}')).toMatchObject({
      type: 'invite',
      path: '/welcome',
      uid: 'u1',
    });
    // Mất bản trong bộ nhớ (tải lại trang) → đọc từ sessionStorage.
    const raw = sessionStorage.getItem(AUTH_LANDING_KEY);
    clearAuthLanding();
    sessionStorage.setItem(AUTH_LANDING_KEY, raw ?? '');
    expect(getAuthLanding(NOW + 60_000)?.type).toBe('invite');
  });

  it('quá 1 giờ, dữ liệu hỏng hoặc sai dạng (thiếu uid, loại không đặt mật khẩu) thì bỏ và xoá', () => {
    sessionStorage.setItem(
      AUTH_LANDING_KEY,
      JSON.stringify({ type: 'recovery', path: '/welcome', uid: 'u1', at: NOW }),
    );
    expect(getAuthLanding(NOW + 61 * 60_000)).toBeNull();
    expect(sessionStorage.getItem(AUTH_LANDING_KEY)).toBeNull();

    sessionStorage.setItem(AUTH_LANDING_KEY, '{hong');
    expect(getAuthLanding(NOW)).toBeNull();
    for (const bad of [
      { type: 'recovery', path: '/welcome', at: NOW },
      { type: 'signup', path: '/', uid: 'u1', at: NOW },
    ]) {
      sessionStorage.setItem(AUTH_LANDING_KEY, JSON.stringify(bad));
      expect(getAuthLanding(NOW)).toBeNull();
    }
  });

  it('clearAuthLanding xoá cả bản cũ của luồng implicit (sv:auth-landing:v1)', () => {
    sessionStorage.setItem('sv:auth-landing:v1', '{}');
    rememberAuthLanding({ type: 'recovery', path: '/reset-password', uid: 'u1' }, NOW);
    clearAuthLanding();
    expect(getAuthLanding(NOW)).toBeNull();
    expect(sessionStorage.getItem('sv:auth-landing:v1')).toBeNull();
  });
});

describe('verifyEmailLink (10 §4b)', () => {
  afterEach(() => {
    vi.clearAllMocks();
  });

  it('gọi verifyOtp đúng token_hash + type, trả email / sv_welcome / có phiên', async () => {
    auth.verifyOtp.mockResolvedValue({
      data: {
        user: { id: 'u1', email: 'moi@vidu.vn', user_metadata: { sv_welcome: true } },
        session: { access_token: 'a' },
      },
      error: null,
    });
    await expect(verifyEmailLink('abc123', 'recovery')).resolves.toEqual({
      userId: 'u1',
      email: 'moi@vidu.vn',
      newEmail: null,
      pendingWelcome: true,
      hasSession: true,
    });
    expect(auth.verifyOtp).toHaveBeenCalledWith({ token_hash: 'abc123', type: 'recovery' });
  });

  it('đổi email hai bước: không có phiên; link hết hạn / đã dùng → otp_expired', async () => {
    auth.verifyOtp.mockResolvedValueOnce({
      data: { user: { email: 'a@b.vn', new_email: 'moi@b.vn', user_metadata: {} }, session: null },
      error: null,
    });
    await expect(verifyEmailLink('abc123', 'email_change')).resolves.toMatchObject({
      newEmail: 'moi@b.vn',
      hasSession: false,
      pendingWelcome: false,
    });
    auth.verifyOtp.mockResolvedValueOnce({
      data: { user: null, session: null },
      error: { code: 'otp_expired', status: 403, message: 'Email link is invalid or has expired' },
    });
    await expect(verifyEmailLink('abc123', 'recovery')).rejects.toMatchObject({
      code: 'otp_expired',
    });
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
