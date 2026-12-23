/*
  Worker studyvault-web (D-64). Cloudflare tự phục vụ file tĩnh và trả index.html cho đường dẫn lạ;
  mã này chỉ chạy với /s/* (runWorkerFirst): chèn thẻ OG cho bot xem trước link (D-41), logic trong
  ../../src/lib/og/core.ts. Chunk của bản cũ (/assets/<hash>.js) cũng nhận index.html như trên
  Netlify; app tự tải lại (src/lib/offline/chunkReload.ts).
  Chỉ dùng publishable key, hỏi Supabase như khách nên RLS giới hạn dữ liệu.
*/
import { createOgHandler, wantsOg, type OgHandler } from '../../src/lib/og/core.ts';

export interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
}

let handler: OgHandler | null = null;

async function withOg(request: Request, env: Env): Promise<Response | undefined> {
  handler ??= createOgHandler({
    supabaseUrl: env.SUPABASE_URL,
    publishableKey: env.SUPABASE_PUBLISHABLE_KEY,
    fetch: (url, init) => fetch(url, init),
  });
  return handler(request, { next: () => env.ASSETS.fetch(request) });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (wantsOg(request)) {
      try {
        const response = await withOg(request, env);
        if (response) return response;
      } catch (error) {
        // Lỗi ngoài dự kiến: vẫn trả trang như thường.
        console.warn('[og]', String(error));
      }
    }
    return env.ASSETS.fetch(request);
  },
};
