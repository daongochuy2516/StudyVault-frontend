import { expect, test } from '@playwright/test';
import { createOgHandler } from '../../src/lib/og/core.ts';

// P6-21 (D-41): hợp đồng của Edge Function `og` với Supabase local thật (có seed). vite preview
// không chạy Netlify Edge Function nên gọi thẳng handler (cùng mã với netlify/edge-functions/og.ts)
// bằng fetch thật, còn trang gốc là index.html của bản build do preview phục vụ.
test.skip(!process.env.E2E_SUPABASE, 'Cần Supabase local có seed (E2E_SUPABASE=1)');

const API = process.env.VITE_SUPABASE_URL ?? 'http://localhost:54321';
// Mặc định: khoá publishable mặc định của Supabase CLI (local, không bí mật).
const KEY =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH';
const BOT = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';

function ogTitle(html: string) {
  return html.match(/<meta property="og:title" content="([^"]*)"/)?.[1];
}

test.describe('thẻ OG cho bot xem trước link', () => {
  let render: (path: string, ua?: string) => Promise<string | undefined>;
  let errors: unknown[];

  test.beforeEach(({ baseURL }, info) => {
    test.skip(info.project.name === 'mobile', 'Chỉ gọi API, một project là đủ');
    errors = [];
    const handler = createOgHandler({
      supabaseUrl: API,
      publishableKey: KEY,
      fetch: (url, init) => fetch(url, init),
      onError: (e) => errors.push(e),
    });
    render = async (path, ua = BOT) => {
      const origin = baseURL ?? 'http://localhost:4173';
      const res = await handler(
        new Request(`${origin}${path}`, { headers: { 'user-agent': ua } }),
        {
          next: () => fetch(`${origin}${path}`),
        },
      );
      return res?.text();
    };
  });

  test('không gian public: tiêu đề, mô tả, ảnh mặc định', async ({ baseURL }) => {
    const html = (await render('/s/triet-hoc'))!;
    expect(ogTitle(html)).toBe('Triết học Mác – Lênin');
    expect(html).toContain('<title>Triết học Mác – Lênin · StudyVault</title>');
    expect(html).toContain(
      '<meta property="og:description" content="Ôn tập giữa kỳ: câu hỏi trắc nghiệm và tài liệu tham khảo." />',
    );
    expect(html).toContain(`<meta property="og:url" content="${baseURL}/s/triet-hoc" />`);
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(html).toContain('<div id="root"></div>');
    expect(errors).toEqual([]);

    const image = await fetch(`${baseURL}/icons/og-default.png`);
    expect(image.status).toBe(200);
    expect(image.headers.get('content-type')).toContain('image/png');
  });

  test('mục của không gian public', async () => {
    const html = (await render('/s/triet-hoc/giao-trinh'))!;
    expect(ogTitle(html)).toBe('Giáo trình chính thức · Triết học Mác – Lênin');
    expect(html).toContain('<meta property="og:description" content="Bản PDF của Bộ." />');
    expect(html).toContain('<meta property="og:type" content="article" />');
  });

  for (const [name, path, secret] of [
    ['password', '/s/kinh-te-vi-mo', 'Kinh tế vĩ mô'],
    ['mục trong không gian password', '/s/kinh-te-vi-mo/de-cuong', 'Đề cương'],
    ['members', '/s/lop-k1', 'Không gian lớp K1'],
    ['private', '/s/ghi-chu-rieng', 'Ghi chú riêng'],
    ['nháp', '/s/ban-nhap', 'Bản nháp chưa xuất bản'],
    ['không tồn tại', '/s/khong-ton-tai', 'khong-ton-tai</title>'],
  ] as const) {
    test(`${name}: meta chung, không lộ tiêu đề`, async () => {
      const html = (await render(path))!;
      expect(ogTitle(html)).toBe('StudyVault');
      expect(html).toContain('<title>StudyVault</title>');
      expect(html).not.toContain(secret);
      expect(errors).toEqual([]);
    });
  }

  test('người dùng thật: không xử lý', async () => {
    expect(
      await render(
        '/s/triet-hoc',
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0 Safari/537.36',
      ),
    ).toBeUndefined();
  });
});
