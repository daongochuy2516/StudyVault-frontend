import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import { env } from './env';

/**
 * Đọc phiên từ token trên URL (`#access_token=…`, luồng implicit của link mời / đặt lại mật khẩu)
 * chỉ khi bật nhóm tính năng email (D-48; cùng cờ với features/auth/flag.ts, đọc thẳng ở đây để
 * lib/ không phụ thuộc features/). Cờ tắt thì app không phát link nào, mà auth-js vẫn nhận mọi
 * token trên URL và ghi đè phiên đang có: ai cũng gửi được link chứa token của chính họ để âm thầm
 * đăng nhập người nhận vào tài khoản của mình (login CSRF).
 */
export function emailLinksEnabled(raw: unknown = import.meta.env.VITE_EMAIL_AUTH_ENABLED): boolean {
  return typeof raw === 'string' && ['true', '1', 'yes', 'on'].includes(raw.trim().toLowerCase());
}

// Client duy nhất của app. Chỉ src/api/* được import file này, component thì không.
export const supabase: SupabaseClient<Database> | null =
  env.VITE_SUPABASE_URL && env.VITE_SUPABASE_PUBLISHABLE_KEY
    ? createClient<Database>(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: emailLinksEnabled(),
        },
      })
    : null;

export const isSupabaseConfigured = supabase !== null;
