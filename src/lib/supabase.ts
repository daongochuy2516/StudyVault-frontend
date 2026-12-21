import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import { env } from './env';

// Client duy nhất của app. Chỉ src/api/* được import file này, component thì không.
//
// detectSessionInUrl luôn tắt (10 §4b, D-58), kể cả khi bật nhóm tính năng email: auth-js mà đọc
// token trên URL (`#access_token=…`, `?code=…`) thì nhận mọi token và ghi đè phiên đang có, nên ai
// cũng gửi được link chứa token của chính họ để âm thầm đăng nhập người nhận vào tài khoản của mình
// (login CSRF). Link trong thư mang `token_hash` về /auth/confirm; trang đó chỉ gọi verifyOtp khi
// người dùng bấm xác nhận (api/auth.ts `verifyEmailLink`).
export const supabase: SupabaseClient<Database> | null =
  env.VITE_SUPABASE_URL && env.VITE_SUPABASE_PUBLISHABLE_KEY
    ? createClient<Database>(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
        },
      })
    : null;

export const isSupabaseConfigured = supabase !== null;
