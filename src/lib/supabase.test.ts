import { describe, expect, it, vi } from 'vitest';

// Link trong thư không bao giờ tự đăng nhập (10 §4b, D-58): client không đọc token trên URL,
// kể cả khi bật cờ email. Chỉ /auth/confirm gọi verifyOtp sau khi người dùng bấm.
const created = vi.hoisted(() => ({ options: [] as unknown[] }));
vi.mock('@supabase/supabase-js', () => ({
  createClient: (_url: string, _key: string, options: unknown) => {
    created.options.push(options);
    return { auth: {} };
  },
}));
vi.mock('./env', () => ({
  env: { VITE_SUPABASE_URL: 'https://sv.test', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x' },
}));

describe('client Supabase', () => {
  it('detectSessionInUrl tắt kể cả khi VITE_EMAIL_AUTH_ENABLED bật', async () => {
    vi.stubEnv('VITE_EMAIL_AUTH_ENABLED', 'true');
    const mod = await import('./supabase');
    expect(mod.isSupabaseConfigured).toBe(true);
    expect(created.options).toEqual([
      { auth: expect.objectContaining({ detectSessionInUrl: false, persistSession: true }) },
    ]);
    vi.unstubAllEnvs();
  });
});
