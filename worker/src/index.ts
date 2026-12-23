/*
  Worker studyvault-web (D-64). File tĩnh do Cloudflare phục vụ trước, mã này chỉ chạy khi:
  - /s/*: chèn thẻ OG cho bot xem trước link (D-41), logic trong ../../src/lib/og/core.ts;
  - đường dẫn không khớp file nào và không phải mở trang (fetch, <script>, bot…).
  Chỉ dùng publishable key, hỏi Supabase như khách nên RLS giới hạn dữ liệu.
*/
import { createOgHandler, wantsOg, type OgHandler } from '../../src/lib/og/core.ts';

export interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
}

/** File có hash / số phiên bản trong tên: không còn nghĩa là bản cũ, trả index.html là sai kiểu. */
const VERSIONED = /^\/(?:assets|pdfjs)\//;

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
    const { pathname } = new URL(request.url);
    if (VERSIONED.test(pathname)) {
      return new Response('Not found', {
        status: 404,
        headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
      });
    }
    if (pathname.startsWith('/s/') && wantsOg(request)) {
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
