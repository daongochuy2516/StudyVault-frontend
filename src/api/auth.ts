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

/** Loại link GoTrue gửi kèm trong `#type=` khi chuyển về app (luồng implicit). */
export type AuthLandingType = 'recovery' | 'invite' | 'magiclink' | 'signup' | 'email_change';

export interface AuthLanding {
  type: AuthLandingType | null;
  /** Trang link trỏ về (/welcome, /reset-password…). */
  path: string;
  /** Link hỏng / hết hạn: GoTrue chuyển về kèm `error_code` thay vì token. */
  error: { code: string; description: string } | null;
  at: number;
}

const LANDING_TYPES = new Set<string>([
  'recovery',
  'invite',
  'magiclink',
  'signup',
  'email_change',
]);
export const AUTH_LANDING_KEY = 'sv:auth-landing:v1';
/** Bằng hạn mặc định của link recovery (GOTRUE_MAILER_OTP_EXP = 1 giờ). */
const LANDING_TTL_MS = 60 * 60_000;

/** Đọc tham số GoTrue gắn vào URL khi chuyển về app (`#access_token=…&type=recovery` hoặc
 *  `#error=…&error_code=otp_expired`). Không phải link của Auth thì trả null. */
export function parseAuthLanding(href: string, now = Date.now()): AuthLanding | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  const params = new URLSearchParams(url.search);
  for (const [k, v] of new URLSearchParams(url.hash.replace(/^#/, ''))) params.set(k, v);
  const hasToken = params.has('access_token');
  const errorCode = params.get('error_code') ?? params.get('error');
  if (!hasToken && !errorCode) return null;
  const type = params.get('type');
  return {
    type: type && LANDING_TYPES.has(type) ? (type as AuthLandingType) : null,
    path: url.pathname,
    error: hasToken
      ? null
      : {
          code: errorCode ?? 'unknown',
          description: (params.get('error_description') ?? '').slice(0, 300),
        },
    at: now,
  };
}

const storedLandingSchema = z.object({
  type: z.enum(['recovery', 'invite', 'magiclink', 'signup', 'email_change']).nullable(),
  path: z.string().max(200),
  error: z.null(),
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
 * Chụp lại tham số link Auth ngay khi module này nạp (cùng lúc với client Supabase, trước khi
 * client đổi token trong `#…` thành phiên rồi xoá hash). Link hợp lệ được nhớ trong sessionStorage
 * để tải lại /welcome giữa chừng vẫn còn biết người dùng đến từ link (chưa đặt mật khẩu).
 */
export function captureAuthLanding(href: string, now = Date.now()): AuthLanding | null {
  const found = parseAuthLanding(href, now);
  if (!found) return null;
  landing = found;
  if (!found.error) {
    try {
      sessionStore()?.setItem(AUTH_LANDING_KEY, JSON.stringify(found));
    } catch {
      // hết chỗ / bị chặn: vẫn còn bản trong bộ nhớ
    }
  }
  return found;
}

/** Link Auth của lần mở trang này (hoặc của lần trước trong cùng tab, còn hạn). */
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

/** Ghi lại trang đích của link (sau khi chuyển người dùng từ trang GoTrue lùi về, vd. SITE_URL,
 *  sang /welcome hay /reset-password), để chỉ chuyển một lần. */
export function retargetAuthLanding(path: string) {
  const current = getAuthLanding();
  if (!current) return;
  landing = { ...current, path };
  if (!current.error) {
    try {
      sessionStore()?.setItem(AUTH_LANDING_KEY, JSON.stringify(landing));
    } catch {
      // bỏ qua: bản trong bộ nhớ đã đổi
    }
  }
}

export function clearAuthLanding() {
  landing = null;
  try {
    sessionStore()?.removeItem(AUTH_LANDING_KEY);
  } catch {
    // bỏ qua
  }
}

if (typeof window !== 'undefined') captureAuthLanding(window.location.href);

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
