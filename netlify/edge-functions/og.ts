/*
  Netlify Edge Function `og` (P6-21, D-41): chèn thẻ OG vào /s/* cho bot xem trước link.
  Khai báo ngay trong file (export `config`: path + onError), KHÔNG khai báo thêm trong
  netlify.toml (giữ một chỗ khai báo duy nhất; toml không có `onError`). Mọi logic nằm trong
  src/lib/og/core.ts (không import gì, Vitest kiểm); file này chỉ nối biến môi trường và fetch.

  Biến môi trường: VITE_SUPABASE_URL, VITE_SUPABASE_PUBLISHABLE_KEY (chỉ publishable key, gọi như
  khách nên RLS giới hạn dữ liệu). Trên Netlify phải bật scope "Functions" cho hai biến này, ngoài
  "Builds". Thiếu biến: hàm không làm gì (trang đi thẳng như cũ).
*/
import {
  createOgHandler,
  wantsOg,
  type EdgeContextLike,
  type OgHandler,
} from '../../src/lib/og/core.ts';

declare const Netlify: { env: { get(name: string): string | undefined } };

export const config = {
  path: '/s/*',
  // Lỗi ngoài dự kiến trong hàm: Netlify bỏ qua hàm và phục vụ trang như thường, thay vì trang lỗi
  // cho mọi người (mặc định của Netlify là "fail").
  onError: 'bypass',
};

let handler: OgHandler | null = null;

export default async function og(request: Request, context: EdgeContextLike) {
  // Người dùng thật / HEAD / POST: thoát trước khi đọc biến môi trường hay dựng handler.
  if (!wantsOg(request)) return undefined;
  handler ??= createOgHandler({
    supabaseUrl: Netlify.env.get('VITE_SUPABASE_URL'),
    publishableKey: Netlify.env.get('VITE_SUPABASE_PUBLISHABLE_KEY'),
    fetch: (url, init) => fetch(url, init),
  });
  return handler(request, context);
}
