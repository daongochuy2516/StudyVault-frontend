import { z } from 'zod';

/*
  Giao thức postMessage giữa app (cha) và trang loader trên origin sandbox (D-31, P4-17).
  Bản sao phía loader: workers/sandbox/src/loader.ts trong repo backend
  (https://github.com/daongochuy2516/StudyVault-backend) — đổi một bên thì đổi cả hai.

    cha ──init{nonce}──▶ loader        (sau sự kiện load của iframe)
    cha ◀─ready{nonce}── loader        (loader ghi nhớ origin của cha, chỉ chấp nhận origin trong
                                         danh sách cho phép, và chỉ nonce của lần init đầu)
    cha ──render{nonce, html, title}─▶ loader → ghi HTML vào iframe con sandbox (srcdoc)
    cha ◀─rendered{nonce} | error{nonce, code}── loader

  Phía cha chấp nhận tin chỉ khi: event.source đúng là contentWindow của iframe loader; origin là
  "null" (iframe sandbox không allow-same-origin nên origin mờ) hoặc đúng origin sandbox; dữ liệu
  qua zod; nonce khớp nonce cha vừa sinh. Tin gửi tới loader phải dùng targetOrigin '*' (origin mờ
  không khớp chuỗi nào), nên chỉ gửi tới đúng contentWindow sau khi nhận ready có nonce đúng.
*/

export const SANDBOX_CHANNEL = 'studyvault-sandbox';
export const SANDBOX_PROTOCOL = 1;
/** Trang HTML tự chứa tối đa 10 MB (P4-15); loader cũng chặn ở cùng ngưỡng (đếm ký tự). */
export const MAX_HTML_CHARS = 10 * 1024 * 1024;
export const SANDBOX_IFRAME_SANDBOX = 'allow-scripts allow-popups allow-modals allow-forms';

const NONCE = /^[0-9a-f]{32}$/;

const base = {
  channel: z.literal(SANDBOX_CHANNEL),
  v: z.literal(SANDBOX_PROTOCOL),
  nonce: z.string().regex(NONCE),
};

export const loaderMessageSchema = z.discriminatedUnion('type', [
  z.object({ ...base, type: z.literal('ready') }),
  z.object({ ...base, type: z.literal('rendered') }),
  z.object({ ...base, type: z.literal('error'), code: z.enum(['too_large', 'bad_message']) }),
]);

export type LoaderMessage = z.infer<typeof loaderMessageSchema>;

export type ParentMessage =
  | { channel: typeof SANDBOX_CHANNEL; v: typeof SANDBOX_PROTOCOL; type: 'init'; nonce: string }
  | {
      channel: typeof SANDBOX_CHANNEL;
      v: typeof SANDBOX_PROTOCOL;
      type: 'render';
      nonce: string;
      html: string;
      title: string;
    };

export function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function initMessage(nonce: string): ParentMessage {
  return { channel: SANDBOX_CHANNEL, v: SANDBOX_PROTOCOL, type: 'init', nonce };
}

export function renderMessage(nonce: string, html: string, title: string): ParentMessage {
  return { channel: SANDBOX_CHANNEL, v: SANDBOX_PROTOCOL, type: 'render', nonce, html, title };
}

export interface AcceptContext {
  /** contentWindow của iframe loader. */
  frame: Window | null | undefined;
  nonce: string;
  /** Origin sandbox đã cấu hình (vd. https://stvsandbox.daongochuy.qzz.io). */
  sandboxOrigin: string;
}

/** Kiểm một MessageEvent từ loader; trả tin đã kiểm hoặc null (bỏ qua lặng lẽ). */
export function acceptLoaderMessage(
  event: Pick<MessageEvent, 'source' | 'origin' | 'data'>,
  ctx: AcceptContext,
): LoaderMessage | null {
  if (!ctx.frame || event.source !== ctx.frame) return null;
  if (event.origin !== 'null' && event.origin !== ctx.sandboxOrigin) return null;
  const parsed = loaderMessageSchema.safeParse(event.data);
  if (!parsed.success || parsed.data.nonce !== ctx.nonce) return null;
  return parsed.data;
}

/**
 * Chuẩn hoá origin sandbox: chỉ nhận origin trơn (không đường dẫn), https hoặc http://localhost
 * (dev), và KHÁC origin của app (cùng origin thì iframe sandbox mất tác dụng cách ly).
 */
export function normalizeSandboxOrigin(
  value: string | undefined,
  appOrigin: string,
): string | null {
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  const local =
    url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1');
  if (url.protocol !== 'https:' && !local) return null;
  if (url.username || url.password || url.search || url.hash) return null;
  if (url.pathname !== '/' && url.pathname !== '') return null;
  if (url.origin === appOrigin) return null;
  return url.origin;
}

export function loaderUrl(origin: string): string {
  return `${origin}/loader`;
}
