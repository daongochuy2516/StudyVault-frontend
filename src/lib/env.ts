import { z } from 'zod';

// Chỉ biến công khai (VITE_*). Không bao giờ đặt service_role / secret key ở đây.
const envSchema = z.object({
  VITE_SUPABASE_URL: z.url().optional(),
  VITE_SUPABASE_PUBLISHABLE_KEY: z.string().min(1).optional(),
  VITE_TURNSTILE_SITE_KEY: z.string().min(1).optional(),
  // Origin riêng chạy trang HTML tự chứa (D-31, Worker studyvault-sandbox). Trống: HtmlFrame lùi về
  // srcdoc (script inline của trang bị CSP app chặn). Chỉ là chuỗi ở đây để giá trị sai không làm
  // hỏng cả env; kiểm và chuẩn hoá ở components/html/protocol.ts (normalizeSandboxOrigin).
  VITE_SANDBOX_ORIGIN: z.string().min(1).optional(),
});

function emptyToUndefined(value: string | undefined): string | undefined {
  return value === undefined || value.trim() === '' ? undefined : value;
}

const parsed = envSchema.safeParse({
  VITE_SUPABASE_URL: emptyToUndefined(import.meta.env.VITE_SUPABASE_URL),
  VITE_SUPABASE_PUBLISHABLE_KEY: emptyToUndefined(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY),
  VITE_TURNSTILE_SITE_KEY: emptyToUndefined(import.meta.env.VITE_TURNSTILE_SITE_KEY),
  VITE_SANDBOX_ORIGIN: emptyToUndefined(import.meta.env.VITE_SANDBOX_ORIGIN),
});

if (!parsed.success) {
  console.error('Biến môi trường không hợp lệ', z.prettifyError(parsed.error));
}

export const env: z.infer<typeof envSchema> = parsed.success ? parsed.data : {};
