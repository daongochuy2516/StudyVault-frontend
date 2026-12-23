// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import workerConfig from '../../../worker/cloudflare.config.ts?raw';
import worker, { type Env } from '../../../worker/src/index.ts';

// Lớp vỏ Worker studyvault-web (D-64): chỉ định tuyến; logic thẻ OG có test riêng ở core.test.ts.

const BOT = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';
const HUMAN =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36';

const req = (path: string, ua = HUMAN) =>
  new Request(`https://studyvault.test${path}`, { headers: { 'user-agent': ua } });

const assets = vi.fn<(request: Request) => Promise<Response>>();
const fetchMock = vi.fn<typeof fetch>();
const env: Env = {
  ASSETS: { fetch: assets },
  SUPABASE_URL: 'https://api.test',
  SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_test',
};

beforeEach(() => {
  assets.mockReset();
  assets.mockImplementation(
    async () =>
      new Response('<html><head><title>StudyVault</title></head><body></body></html>', {
        headers: { 'content-type': 'text/html; charset=utf-8', 'x-frame-options': 'DENY' },
      }),
  );
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('worker/src/index.ts', () => {
  it('người dùng mở /s/*: trả trang, không hỏi Supabase', async () => {
    const res = await worker.fetch(req('/s/triet-hoc'), env);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('<title>StudyVault</title>');
    expect(assets).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('bot mở /s/*: chèn thẻ OG, giữ header bảo mật, chỉ gửi apikey', async () => {
    fetchMock.mockImplementation(async (input) =>
      Response.json(
        String(input).includes('site_settings')
          ? [{ site_name: 'StudyVault', tagline: 'Ôn thi' }]
          : { reason: 'not_found', can_view: false, space: null },
      ),
    );
    const res = await worker.fetch(req('/s/triet-hoc', BOT), env);
    expect(await res.text()).toContain('<meta property="og:site_name" content="StudyVault" />');
    expect(res.headers.get('x-frame-options')).toBe('DENY');
    expect(fetchMock).toHaveBeenCalled();
    for (const [, init] of fetchMock.mock.calls) {
      const headers = new Headers(init?.headers);
      expect(headers.get('apikey')).toBe('sb_publishable_test');
      expect(headers.get('authorization')).toBeNull();
    }
  });

  it.each(['/assets/index-cu.js', '/assets/index-cu.css', '/pdfjs/1.0.0/cmaps/cu.bcmap'])(
    'file băm bị thiếu %s: 404 không lưu cache, không trả index.html',
    async (path) => {
      const res = await worker.fetch(req(path), env);
      expect(res.status).toBe(404);
      expect(res.headers.get('cache-control')).toBe('no-store');
      expect(await res.text()).not.toContain('<html');
      expect(assets).not.toHaveBeenCalled();
    },
  );

  it.each(['/', '/admin', '/assets', '/s/assets/bai-1'])(
    'đường dẫn trang %s vẫn trả index.html',
    async (path) => {
      const res = await worker.fetch(req(path), env);
      expect(res.status).toBe(200);
      expect(await res.text()).toContain('<title>StudyVault</title>');
      expect(assets.mock.calls.map(([r]) => new URL(r.url).pathname)).toEqual(['/index.html']);
    },
  );

  it("cấu hình để file thiếu tới được Worker (notFoundHandling 'none')", () => {
    expect(workerConfig).toMatch(/^\s*notFoundHandling: 'none',$/m);
  });

  it('lỗi ngoài dự kiến khi dựng thẻ OG: vẫn trả trang', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    fetchMock.mockRejectedValue(new Error('mất mạng'));
    const res = await worker.fetch(req('/s/triet-hoc', BOT), env);
    expect(res.status).toBe(200);
    expect(await res.text()).toContain('<title>StudyVault</title>');
  });
});
