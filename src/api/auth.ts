import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Tables } from '../lib/database.types';
import { supabase } from '../lib/supabase';
import { db } from './client';
import { ApiError, fromAuth, fromPostgrest } from './errors';

export type Profile = Tables<'profiles'>;

export async function getSession(): Promise<Session | null> {
  if (!supabase) return null;
  const { data } = await supabase.auth.getSession();
  return data.session;
}

export function onAuthChange(cb: (event: AuthChangeEvent, session: Session | null) => void) {
  if (!supabase) return () => {};
  const { data } = supabase.auth.onAuthStateChange(cb);
  return () => data.subscription.unsubscribe();
}

export async function fetchProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await db().from('profiles').select('*').eq('id', userId).maybeSingle();
  if (error) throw fromPostgrest(error);
  return data;
}

export async function signIn(email: string, password: string, captchaToken?: string) {
  const { error } = await db().auth.signInWithPassword({
    email: email.trim(),
    password,
    options: captchaToken ? { captchaToken } : undefined,
  });
  if (error) throw fromAuth(error);
}

export interface SignUpInput {
  email: string;
  password: string;
  displayName: string;
  inviteCode: string;
  captchaToken?: string;
}

export interface SignUpResult {
  /** GoTrue tạo tài khoản nhưng chưa cấp phiên: đang bật xác nhận email (D-21), chờ bấm link. */
  needsConfirmation: boolean;
}

export async function signUp(
  input: SignUpInput & { emailRedirectTo?: string },
): Promise<SignUpResult> {
  const { data, error } = await db().auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: {
      data: { display_name: input.displayName.trim(), invite_code: input.inviteCode.trim() },
      captchaToken: input.captchaToken,
      ...(input.emailRedirectTo ? { emailRedirectTo: input.emailRedirectTo } : {}),
    },
  });
  if (error) throw fromAuth(error, 'signup');
  return { needsConfirmation: data.session === null };
}

/** Gửi lại thư xác nhận đăng ký. Gửi dày quá thì GoTrue trả 429 (`rate_limited`). */
export async function resendConfirmation(input: {
  email: string;
  emailRedirectTo: string;
  captchaToken?: string;
}) {
  const { error } = await db().auth.resend({
    type: 'signup',
    email: input.email.trim(),
    options: { emailRedirectTo: input.emailRedirectTo, captchaToken: input.captchaToken },
  });
  if (error) throw fromAuth(error);
}

// ---- Liên kết qua email: đặt lại mật khẩu, lời mời (P6-06, D-48) ------------------------------

/** URL tuyệt đối của một trang trong app, để GoTrue chuyển về sau khi bấm link trong email. */
export function appUrl(path: string): string {
  return `${window.location.origin}${path}`;
}

/** Gửi email đặt lại mật khẩu. GoTrue trả về như nhau dù email có tài khoản hay không. */
export async function requestPasswordReset(email: string, captchaToken?: string) {
  const { error } = await db().auth.resetPasswordForEmail(email.trim(), {
    redirectTo: appUrl('/reset-password'),
    captchaToken,
  });
  if (error) throw fromAuth(error);
}

/** Đặt mật khẩu mới cho phiên đang có (phiên từ link đặt lại / lời mời). Xoá cờ `sv_welcome`
 *  (chỉ dùng để mẫu email chọn lời "mời") để lần quên mật khẩu sau nhận đúng mẫu "đặt lại". */
export async function setNewPassword(password: string) {
  if (password.length < 8) throw new ApiError('weak_password');
  const { error } = await db().auth.updateUser({ password, data: { sv_welcome: null } });
  if (error) throw fromAuth(error);
}

/** Loại link trong thư (tham số `type` của /auth/confirm, cũng là `type` của `verifyOtp`). */
export const EMAIL_LINK_TYPES = [
  'recovery',
  'invite',
  'magiclink',
  'signup',
  'email',
  'email_change',
] as const;
export type EmailLinkType = (typeof EMAIL_LINK_TYPES)[number];

export interface EmailLinkResult {
  /** Tài khoản của phiên vừa tạo (null nếu GoTrue không trả user). */
  userId: string | null;
  /** Email của tài khoản vừa xác nhận (GoTrue trả về), để báo cho người dùng. */
  email: string | null;
  /** Email mới đang chờ xác nhận (đổi email), cũng là email của tài khoản này. */
  newEmail: string | null;
  /** Người được mời chưa đặt mật khẩu (`sv_welcome`): đưa sang /welcome thay vì /reset-password. */
  pendingWelcome: boolean;
  /** GoTrue cấp phiên chưa (đổi email hai bước: lần xác nhận đầu không có phiên). */
  hasSession: boolean;
}

/**
 * Dùng link trong thư (10 §4b, D-58): đổi `token_hash` thành phiên. Chỉ trang /auth/confirm gọi,
 * và chỉ sau khi người dùng bấm xác nhận; app không bao giờ tự đọc token trên URL
 * (`detectSessionInUrl: false` ở lib/supabase.ts). Thành công thì auth-js thay phiên đang có.
 */
export async function verifyEmailLink(
  tokenHash: string,
  type: EmailLinkType,
): Promise<EmailLinkResult> {
  const { data, error } = await db().auth.verifyOtp({ token_hash: tokenHash, type });
  if (error) throw fromAuth(error);
  return {
    userId: data.user?.id ?? null,
    email: data.user?.email ?? null,
    newEmail: data.user?.new_email ?? null,
    pendingWelcome: data.user?.user_metadata?.sv_welcome === true,
    hasSession: Boolean(data.session?.access_token),
  };
}

/** Loại link cho phép đặt mật khẩu không cần mật khẩu cũ (/welcome, /reset-password). */
export type AuthLandingType = 'recovery' | 'invite' | 'magiclink';

/** Vừa dùng một link đặt mật khẩu trong tab này (trang /auth/confirm ghi, sau verifyOtp). */
export interface AuthLanding {
  type: AuthLandingType;
  /** Trang đã chuyển tới (/welcome, /reset-password…). */
  path: string;
  /** Tài khoản của phiên tạo từ link: trang đặt mật khẩu chỉ tin bản ghi của đúng người này. */
  uid: string;
  at: number;
}

export const AUTH_LANDING_KEY = 'sv:auth-landing:v2';
/** Bằng hạn mặc định của link recovery (GOTRUE_MAILER_OTP_EXP = 1 giờ). */
const LANDING_TTL_MS = 60 * 60_000;

const storedLandingSchema = z.object({
  type: z.enum(['recovery', 'invite', 'magiclink']),
  path: z.string().max(200),
  uid: z.string().min(1).max(64),
  at: z.number(),
});

function sessionStore(): Storage | null {
  try {
    return typeof window === 'undefined' ? null : window.sessionStorage;
  } catch {
    return null;
  }
}

let landing: AuthLanding | null = null;

/**
 * Ghi lại "vừa vào bằng link đặt mật khẩu" sau khi verifyOtp thành công, nhớ trong sessionStorage
 * để tải lại /welcome hay /reset-password giữa chừng vẫn còn form. Không còn đọc từ URL: một link
 * `#access_token=…&type=recovery` do người khác gửi không mở được form đặt mật khẩu nữa.
 */
export function rememberAuthLanding(
  input: { type: AuthLandingType; path: string; uid: string },
  now = Date.now(),
): AuthLanding {
  landing = { ...input, at: now };
  try {
    sessionStore()?.setItem(AUTH_LANDING_KEY, JSON.stringify(landing));
  } catch {
    // hết chỗ / bị chặn: vẫn còn bản trong bộ nhớ
  }
  return landing;
}

/** Link đặt mật khẩu đã dùng trong tab này (còn hạn), hoặc null. */
export function getAuthLanding(now = Date.now()): AuthLanding | null {
  if (landing) return landing;
  const raw = sessionStore()?.getItem(AUTH_LANDING_KEY);
  if (!raw) return null;
  let value: unknown;
  try {
    value = JSON.parse(raw);
  } catch {
    value = null;
  }
  const parsed = storedLandingSchema.safeParse(value);
  if (!parsed.success || now - parsed.data.at > LANDING_TTL_MS || parsed.data.at > now) {
    clearAuthLanding();
    return null;
  }
  return parsed.data;
}

export function clearAuthLanding() {
  landing = null;
  try {
    const store = sessionStore();
    store?.removeItem(AUTH_LANDING_KEY);
    // Bản cũ (luồng implicit, trước D-58): không còn ai đọc.
    store?.removeItem('sv:auth-landing:v1');
  } catch {
    // bỏ qua
  }
}

export async function signOut() {
  if (!supabase) return;
  // scope 'local': chỉ đăng xuất thiết bị này.
  const { error } = await supabase.auth.signOut({ scope: 'local' });
  if (error) throw fromAuth(error);
}

/** Phiên ẩn danh để mở khoá không gian có mật khẩu (D-06). Đã có phiên thì không tạo mới. */
export async function ensureSession(captchaToken?: string): Promise<void> {
  const client = db();
  const { data } = await client.auth.getSession();
  if (data.session) return;
  const { error } = await client.auth.signInAnonymously({
    options: captchaToken ? { captchaToken } : undefined,
  });
  if (error) throw fromAuth(error);
}

export async function updatePassword(password: string) {
  if (password.length < 8) throw new ApiError('weak_password');
  const { error } = await db().auth.updateUser({ password });
  if (error) throw fromAuth(error);
}

export async function updateDisplayName(userId: string, displayName: string) {
  const name = displayName.trim();
  if (!name || name.length > 80) throw new ApiError('invalid_input');
  const { error } = await db().from('profiles').update({ display_name: name }).eq('id', userId);
  if (error) throw fromPostgrest(error);
}

export async function touchLastSeen() {
  if (!supabase) return;
  await supabase.rpc('touch_last_seen');
}
