// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import og, { config } from '../../../netlify/edge-functions/og.ts';
import ogImage from '../../../public/icons/og-default.png?inline';

// Lớp vỏ Netlify Edge Function: cấu hình + thoát sớm cho người dùng, trước khi đọc biến môi trường.

const BOT = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';
const HUMAN =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

function req(ua: string, method = 'GET') {
  return new Request('https://studyvault.test/s/triet-hoc', {
    method,
    headers: { 'user-agent': ua },
  });
}

const page = () =>
  new Response('<html><head><title>StudyVault</title></head><body></body></html>', {
    headers: { 'content-type': 'text/html; charset=utf-8' },
  });

describe('netlify/edge-functions/og.ts', () => {
  const env = new Map<string, string>();
  const get = vi.fn<(name: string) => string | undefined>((name) => env.get(name));
  const fetchMock = vi.fn<typeof fetch>();

  beforeEach(() => {
    env.clear();
    get.mockReset();
    get.mockImplementation((name) => env.get(name));
    fetchMock.mockReset();
    vi.stubGlobal('Netlify', { env: { get } });
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('khai báo đường dẫn /s/* và onError = bypass (lỗi bất ngờ không làm hỏng trang)', () => {
    expect(config).toEqual({ path: '/s/*', onError: 'bypass' });
  });

  it('người dùng / HEAD / POST: thoát trước khi đọc biến môi trường hay gọi next()', async () => {
    get.mockImplementation(() => {
      throw new Error('không được đọc env');
    });
    const next = vi.fn<() => Promise<Response>>(async () => page());
    expect(await og(req(HUMAN), { next })).toBeUndefined();
    expect(await og(req(BOT, 'HEAD'), { next })).toBeUndefined();
    expect(await og(req(BOT, 'POST'), { next })).toBeUndefined();
    expect(get).not.toHaveBeenCalled();
    expect(next).not.toHaveBeenCalled();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('bot: đọc biến môi trường, gọi Supabase chỉ với apikey', async () => {
    env.set('VITE_SUPABASE_URL', 'https://api.test');
    env.set('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_test');
    fetchMock.mockImplementation(async (input) => {
      const url = String(input);
      const body = url.includes('site_settings')
        ? [{ site_name: 'StudyVault', tagline: 'Ôn thi' }]
        : { reason: 'not_found', can_view: false, space: null };
      return new Response(JSON.stringify(body), {
        headers: { 'content-type': 'application/json' },
      });
    });
    const res = await og(req(BOT), { next: async () => page() });
    expect(get).toHaveBeenCalledWith('VITE_SUPABASE_URL');
    expect(get).toHaveBeenCalledWith('VITE_SUPABASE_PUBLISHABLE_KEY');
    expect(fetchMock).toHaveBeenCalled();
    for (const [, init] of fetchMock.mock.calls) {
      const headers = new Headers(init?.headers);
      expect(headers.get('apikey')).toBe('sb_publishable_test');
      expect(headers.get('authorization')).toBeNull();
    }
    expect(await res?.text()).toContain('<meta property="og:site_name" content="StudyVault" />');
  });
});

describe('public/icons/og-default.png', () => {
  const bytes = Uint8Array.from(atob(ogImage.slice(ogImage.indexOf(',') + 1)), (c) =>
    c.charCodeAt(0),
  );

  it('PNG 1200×630 (khớp DEFAULT_OG_IMAGE_SIZE)', () => {
    expect(Array.from(bytes.slice(1, 4), (b) => String.fromCharCode(b)).join('')).toBe('PNG');
    const view = new DataView(bytes.buffer);
    expect(view.getUint32(16)).toBe(1200);
    expect(view.getUint32(20)).toBe(630);
  });

  it('dưới 200 KB (WhatsApp bỏ ảnh og:image quá ~300 KB)', () => {
    expect(bytes.byteLength).toBeLessThan(200 * 1024);
  });
});
