/*
  Worker studyvault-web (D-64). Cloudflare tự phục vụ file tĩnh; mã này chỉ chạy khi không có file
  nào khớp (notFoundHandling 'none') và với /s/* (runWorkerFirst):
  - đường dẫn trang của SPA: trả index.html; /s/* thêm thẻ OG cho bot xem trước link (D-41), logic
    trong ../../src/lib/og/core.ts;
  - file băm bị thiếu: trả 404, xem MISSING_FILE.
  Chỉ dùng publishable key, hỏi Supabase như khách nên RLS giới hạn dữ liệu.
*/
import { createOgHandler, wantsOg, type OgHandler } from '../../src/lib/og/core.ts';

export interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
  SUPABASE_URL: string;
  SUPABASE_PUBLISHABLE_KEY: string;
}

/*
  Thư mục mà public/_headers cho cache vĩnh viễn. File có thật được trả trước khi tới mã này, nên
  tới đây là file thiếu: chunk của bản cũ, hoặc bản mới chưa lan tới máy chủ gần người xem ngay sau
  khi deploy. Trả index.html như đường dẫn khác thì trình duyệt giữ HTML dưới tên file JS một năm,
  trang trắng tới khi xoá cache. 404 không lưu: tải lại là lấy được file, chunk lazy thì app tự tải
  lại (src/lib/offline/chunkReload.ts).
*/
const MISSING_FILE = /^\/(?:assets|pdfjs)\//;

function notFound(): Response {
  // _headers không áp dụng cho phản hồi do mã tạo ra.
  return new Response('Not found', {
    status: 404,
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

/** index.html cho đường dẫn trang; giữ method và header (ETag) của yêu cầu, kèm header ở _headers. */
function page(request: Request, env: Env): Promise<Response> {
  return env.ASSETS.fetch(new Request(new URL('/index.html', request.url), request));
}

let handler: OgHandler | null = null;

async function withOg(request: Request, env: Env): Promise<Response | undefined> {
  handler ??= createOgHandler({
    supabaseUrl: env.SUPABASE_URL,
    publishableKey: env.SUPABASE_PUBLISHABLE_KEY,
    fetch: (url, init) => fetch(url, init),
  });
  return handler(request, { next: () => page(request, env) });
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (MISSING_FILE.test(new URL(request.url).pathname)) return notFound();
    if (wantsOg(request)) {
      try {
        const response = await withOg(request, env);
        if (response) return response;
      } catch (error) {
        // Lỗi ngoài dự kiến: vẫn trả trang như thường.
        console.warn('[og]', String(error));
      }
    }
    return page(request, env);
  },
};
