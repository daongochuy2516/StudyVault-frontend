// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import indexHtml from '../../../index.html?raw';
import { FILES_BASE_URL } from '../../api/files';
import {
  CACHE_MAX_ENTRIES,
  CACHE_TTL_MS,
  DEFAULT_FILES_BASE,
  DEFAULT_SITE_NAME,
  LOOKUP_TIMEOUT_MS,
  TtlCache,
  buildMeta,
  createOgHandler,
  decodeEntities,
  escapeHtml,
  injectHead,
  isCrawler,
  markdownToPlain,
  parseItem,
  parseSiteSettings,
  parseSpaceAccess,
  parseSpacePath,
  readExistingDescription,
  siteImageUrl,
  truncate,
  type FetchLike,
  type Meta,
  type SiteInfo,
  type SpaceInfo,
  wantsOg,
} from './core';

const UA = {
  facebook: 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)',
  facebot: 'Facebot',
  zalo: 'Mozilla/5.0 (compatible; Zalo/1.0; +https://zalo.me)',
  twitter: 'Twitterbot/1.0',
  slack: 'Slackbot-LinkExpanding 1.0 (+https://api.slack.com/robots)',
  discord: 'Mozilla/5.0 (compatible; Discordbot/2.0; +https://discordapp.com)',
  telegram: 'TelegramBot (like TwitterBot)',
  linkedin: 'LinkedInBot/1.0 (compatible; Mozilla/5.0; Apache-HttpClient +http://www.linkedin.com)',
  whatsapp: 'WhatsApp/2.23.20.0 A',
  apple: 'Mozilla/5.0 (Macintosh) AppleWebKit/605.1.15 (KHTML, like Gecko) Applebot/0.1',
  skype: 'Mozilla/5.0 (Windows NT 6.1; WOW64) SkypeUriPreview Preview/0.5',
  chrome:
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36',
  iphone:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1',
  fbInApp:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/450.0]',
  // Trình duyệt trong app Zalo: người thật, không phải bot xem trước.
  zaloInAppAndroid:
    'Mozilla/5.0 (Linux; Android 13; SM-A536E Build/TP1A.220624.014; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/120.0.6099.230 Mobile Safari/537.36 Zalo android/12100656 ZaloTheme/light ZaloLanguage/vi',
  zaloInAppIos:
    'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Zalo iOS/24.07.01 ZaloTheme/dark ZaloLanguage/vi',
  google: 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)',
  bing: 'Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)',
  yandex: 'Mozilla/5.0 (compatible; YandexBot/3.0)',
};

describe('isCrawler', () => {
  it.each([
    'facebook',
    'facebot',
    'zalo',
    'twitter',
    'slack',
    'discord',
    'telegram',
    'linkedin',
    'whatsapp',
    'apple',
    'skype',
  ] as const)('nhận bot xem trước link: %s', (name) => {
    expect(isCrawler(UA[name])).toBe(true);
  });

  it.each([
    'chrome',
    'iphone',
    'fbInApp',
    'zaloInAppAndroid',
    'zaloInAppIos',
    'google',
    'bing',
    'yandex',
  ] as const)('bỏ qua người dùng và bot tìm kiếm: %s', (name) => {
    expect(isCrawler(UA[name])).toBe(false);
  });

  it('UA rỗng hoặc thiếu không phải bot', () => {
    expect(isCrawler('')).toBe(false);
    expect(isCrawler(null)).toBe(false);
    expect(isCrawler(undefined)).toBe(false);
  });

  it('chỉ một dấu hiệu app Zalo cũng đủ coi là người dùng', () => {
    expect(isCrawler('Mozilla/5.0 Zalo android/12100656')).toBe(false);
    expect(isCrawler('Mozilla/5.0 Zalo iOS/24.07.01')).toBe(false);
    expect(isCrawler('Mozilla/5.0 Zalo ZaloTheme/light')).toBe(false);
    expect(isCrawler('Mozilla/5.0 Zalo ZaloLanguage/vi')).toBe(false);
  });
});

describe('wantsOg', () => {
  const at = (ua: string | null, method = 'GET') => {
    const headers = new Headers();
    if (ua !== null) headers.set('user-agent', ua);
    return new Request('https://studyvault.test/s/triet-hoc', { method, headers });
  };

  it('chỉ GET của bot xem trước link', () => {
    expect(wantsOg(at(UA.facebook))).toBe(true);
    expect(wantsOg(at(UA.zalo))).toBe(true);
    expect(wantsOg(at(UA.facebook, 'HEAD'))).toBe(false);
    expect(wantsOg(at(UA.facebook, 'POST'))).toBe(false);
    expect(wantsOg(at(UA.chrome))).toBe(false);
    expect(wantsOg(at(UA.zaloInAppAndroid))).toBe(false);
    expect(wantsOg(at(null))).toBe(false);
  });
});

describe('escapeHtml / decodeEntities', () => {
  it('escape đủ & < > " \'', () => {
    expect(escapeHtml(`a&b<c>d"e'f`)).toBe('a&amp;b&lt;c&gt;d&quot;e&#39;f');
  });

  it('escape & trước để không escape hai lần', () => {
    expect(escapeHtml('&lt;')).toBe('&amp;lt;');
  });

  it('decode rồi escape lại ra đúng một lớp', () => {
    expect(decodeEntities('A &amp; B &lt;x&gt; &quot;q&quot; &#39;s&#39; &#7871; &#x1F600;')).toBe(
      'A & B <x> "q" \'s\' ế 😀',
    );
    expect(decodeEntities('&amp;lt;')).toBe('&lt;');
    expect(decodeEntities('&#0; &#99999999;')).toBe('&#0; &#99999999;');
  });
});

describe('truncate', () => {
  it('giữ nguyên chuỗi ngắn', () => {
    expect(truncate('ngắn', 10)).toBe('ngắn');
  });

  it('cắt theo ranh giới từ và thêm …', () => {
    const out = truncate('một hai ba bốn năm sáu bảy tám chín mười', 20);
    expect(out.endsWith('…')).toBe(true);
    expect(Array.from(out).length).toBeLessThanOrEqual(20);
    expect(out).toBe('một hai ba bốn năm…');
  });

  it('không cắt đôi emoji', () => {
    const out = truncate('😀'.repeat(30), 10);
    expect(Array.from(out)).toHaveLength(10);
    expect(out).not.toMatch(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])/);
  });
});

describe('markdownToPlain', () => {
  it('rỗng / null → chuỗi rỗng', () => {
    expect(markdownToPlain(null)).toBe('');
    expect(markdownToPlain(undefined)).toBe('');
    expect(markdownToPlain('   ')).toBe('');
  });

  it('bỏ cú pháp Markdown, giữ chữ', () => {
    const md = [
      '# Tiêu đề',
      '',
      'Ôn tập **giữa kỳ** và *cuối kỳ*, xem [giáo trình](https://x.test/a) hoặc ![sơ đồ](a.png).',
      '',
      '> Trích dẫn ~~cũ~~',
      '',
      '- mục một',
      '1. mục hai',
      '- [x] xong',
      '',
      '```js',
      'const secret = 1;',
      '```',
      '',
      'Lệnh `npm test` và công thức $E=mc^2$ và $$\\int x$$.',
      '<b>đậm</b> &amp; thực thể',
      '| a | b |',
      '|---|---|',
      '| 1 | 2 |',
    ].join('\n');
    const out = markdownToPlain(md, 500);
    expect(out).toBe(
      'Tiêu đề Ôn tập giữa kỳ và cuối kỳ, xem giáo trình hoặc sơ đồ. Trích dẫn cũ mục một mục hai xong Lệnh npm test và công thức E=mc^2 và . đậm & thực thể a b 1 2',
    );
    expect(out).not.toContain('secret');
  });

  it('bỏ chỉ thị SVLF :::', () => {
    expect(markdownToPlain(':::note Ghi chú\nNội dung bên trong\n:::\nSau đó')).toBe(
      'Nội dung bên trong Sau đó',
    );
  });

  it('cắt ở 200 ký tự mặc định', () => {
    const out = markdownToPlain('từ '.repeat(200));
    expect(Array.from(out).length).toBeLessThanOrEqual(200);
    expect(out.endsWith('…')).toBe(true);
  });

  it('link có ngoặc trong URL và autolink', () => {
    expect(
      markdownToPlain(
        'Xem [Triết học](https://vi.wikipedia.org/wiki/Triết_học_(định_nghĩa)) và <https://a.b/c> nhé',
      ),
    ).toBe('Xem Triết học và https://a.b/c nhé');
    expect(markdownToPlain('![sơ đồ](a_(1).png "Tiêu đề") và [x](u "t")')).toBe('sơ đồ và x');
    expect(markdownToPlain('Thư <mailto:a@b.c> và <b>đậm</b>')).toBe('Thư mailto:a@b.c và đậm');
  });

  it('giữ snake_case trong chữ thường', () => {
    expect(markdownToPlain('biến snake_case_name ở đây')).toBe('biến snake_case_name ở đây');
    expect(markdownToPlain('_nghiêng_ và __đậm__ và a*b')).toBe('nghiêng và đậm và a*b');
  });
});

describe('parseSpacePath', () => {
  it.each([
    ['/s/triet-hoc', { space: 'triet-hoc', item: null }],
    ['/s/triet-hoc/', { space: 'triet-hoc', item: null }],
    ['/s/Triet-Hoc', { space: 'triet-hoc', item: null }],
    ['/s/triet-hoc/giao-trinh', { space: 'triet-hoc', item: 'giao-trinh' }],
    ['/s/triet-hoc/a', { space: 'triet-hoc', item: 'a' }],
  ])('%s', (path, expected) => {
    expect(parseSpacePath(path)).toEqual(expected);
  });

  it.each([
    '/s/triet-hoc/Giao_Trinh',
    '/s/triet-hoc/%3Cscript%3E',
    `/s/triet-hoc/${'a'.repeat(81)}`,
    '/s/triet-hoc/%E0%A4%A',
    '/s/triet-hoc/-abc',
  ])('chỉ đoạn mục sai dạng → giữ không gian, item = null: %s', (path) => {
    expect(parseSpacePath(path)).toEqual({ space: 'triet-hoc', item: null });
  });

  it.each([
    '/',
    '/s',
    '/s/',
    '/x/triet-hoc',
    '/s/ab',
    `/s/${'a'.repeat(61)}`,
    '/s/triet_hoc',
    '/s/triet-hoc/a/b',
    '/s/%E0%A4%A',
    '/s/Bad_Slug!/giao-trinh',
    '/s/-abc',
  ])('đường dẫn không hợp lệ: %s', (path) => {
    expect(parseSpacePath(path)).toBeNull();
  });
});

const SPACE_ID = 'b0000000-0000-4000-8000-000000000001';

function accessJson(over: {
  reason?: string;
  can_view?: boolean;
  space?: Record<string, unknown> | null;
}) {
  const space =
    over.space === null
      ? null
      : {
          id: SPACE_ID,
          slug: 'triet-hoc',
          title: 'Triết học Mác – Lênin',
          description_md: 'Ôn tập **giữa kỳ**.',
          cover_path: null,
          accent: 'indigo',
          icon: null,
          visibility: 'public',
          members_skip_password: false,
          listed: true,
          status: 'published',
          published_at: '2026-01-01T00:00:00Z',
          ...over.space,
        };
  const reason = over.reason ?? 'ok';
  return { space, can_view: over.can_view ?? reason === 'ok', reason, can_edit: false };
}

describe('parseSpaceAccess (hợp đồng: chỉ public mới giàu)', () => {
  it('public đã xuất bản → giàu', () => {
    expect(parseSpaceAccess(accessJson({}))).toEqual({
      id: SPACE_ID,
      slug: 'triet-hoc',
      title: 'Triết học Mác – Lênin',
      descriptionMd: 'Ôn tập **giữa kỳ**.',
      coverPath: null,
    });
  });

  it('public không liệt kê (listed = false) vẫn giàu', () => {
    expect(parseSpaceAccess(accessJson({ space: { listed: false } }))?.title).toBe(
      'Triết học Mác – Lênin',
    );
  });

  it.each([
    ['password (chưa mở khoá)', { reason: 'need_password', space: { visibility: 'password' } }],
    ['members (khách)', { reason: 'need_login', space: { visibility: 'members' } }],
    ['restricted (khách)', { reason: 'need_login', space: { visibility: 'restricted' } }],
    ['restricted (không được mời)', { reason: 'not_invited', space: { visibility: 'restricted' } }],
    ['private', { reason: 'not_found', space: null }],
    ['nháp', { reason: 'not_found', space: null }],
    ['không tồn tại', { reason: 'not_found', space: null }],
    // Phòng thủ: dù RPC có trả ok, chỉ visibility public + published mới giàu.
    ['password nhưng ok', { reason: 'ok', space: { visibility: 'password' } }],
    ['members nhưng ok', { reason: 'ok', space: { visibility: 'members' } }],
    ['restricted nhưng ok', { reason: 'ok', space: { visibility: 'restricted' } }],
    ['private nhưng ok', { reason: 'ok', space: { visibility: 'private' } }],
    ['public nháp nhưng ok', { reason: 'ok', space: { status: 'draft' } }],
    ['ok nhưng can_view false', { reason: 'ok', can_view: false }],
  ] as const)('%s → meta chung', (_name, over) => {
    expect(parseSpaceAccess(accessJson(over))).toBeNull();
  });

  it('sai dạng → ném lỗi', () => {
    expect(() => parseSpaceAccess(null)).toThrow('unexpected shape');
    expect(() => parseSpaceAccess([])).toThrow('unexpected shape');
    expect(() => parseSpaceAccess({ space: null })).toThrow('unexpected shape');
    expect(() => parseSpaceAccess({ reason: 'ok', can_view: true, space: null })).toThrow(
      'missing space',
    );
    expect(() => parseSpaceAccess(accessJson({ space: { title: '  ' } }))).toThrow(
      'missing fields',
    );
    expect(() => parseSpaceAccess(accessJson({ space: { id: 5 } }))).toThrow('missing fields');
  });
});

describe('parseItem / parseSiteSettings', () => {
  it('mục có / không có', () => {
    expect(parseItem([{ slug: 'a', title: 'T', summary: ' ', type: 'quiz' }])).toEqual({
      slug: 'a',
      title: 'T',
      summary: null,
      type: 'quiz',
    });
    expect(parseItem([])).toBeNull();
    expect(() => parseItem({})).toThrow('unexpected shape');
    expect(() => parseItem([1])).toThrow('unexpected row');
    expect(() => parseItem([{ slug: 'a' }])).toThrow('missing fields');
  });

  it('cài đặt site', () => {
    expect(parseSiteSettings([{ site_name: 'Kho', tagline: 'Học', og_image_path: null }])).toEqual({
      siteName: 'Kho',
      tagline: 'Học',
      ogImagePath: null,
    });
    expect(parseSiteSettings([{ site_name: '' }])).toEqual({
      siteName: DEFAULT_SITE_NAME,
      tagline: null,
      ogImagePath: null,
    });
    expect(parseSiteSettings([])).toBeNull();
    expect(parseSiteSettings('x')).toBeNull();
  });
});

describe('siteImageUrl', () => {
  const origin = 'https://sv.test';
  it('https tuyệt đối giữ nguyên', () => {
    expect(siteImageUrl('https://cdn.test/a.png', origin)).toBe('https://cdn.test/a.png');
  });
  it('"/" = file của site', () => {
    expect(siteImageUrl('/icons/og.png', origin)).toBe('https://sv.test/icons/og.png');
  });
  it('còn lại = khu public R2', () => {
    expect(siteImageUrl('site/og image.png', origin)).toBe(
      `${DEFAULT_FILES_BASE}/public/site/og%20image.png`,
    );
  });
  it('từ chối scheme lạ và //', () => {
    expect(siteImageUrl('javascript:alert(1)', origin)).toBeNull();
    expect(siteImageUrl('http://x.test/a.png', origin)).toBeNull();
    expect(siteImageUrl('data:image/png;base64,AAA', origin)).toBeNull();
    expect(siteImageUrl('//evil.test/a.png', origin)).toBeNull();
  });
  it('DEFAULT_FILES_BASE khớp FILES_BASE_URL của app', () => {
    expect(DEFAULT_FILES_BASE).toBe(FILES_BASE_URL);
  });
});

const SITE: SiteInfo = { siteName: 'StudyVault', tagline: 'Ôn thi gọn nhẹ', ogImagePath: null };
const SPACE: SpaceInfo = {
  id: SPACE_ID,
  slug: 'triet-hoc',
  title: 'Triết học',
  descriptionMd: 'Ôn tập **giữa kỳ**.',
  coverPath: null,
};
const ORIGIN = 'https://studyvault.test';

describe('buildMeta', () => {
  it('meta chung', () => {
    const meta = buildMeta({
      resolution: { kind: 'generic' },
      site: SITE,
      origin: ORIGIN,
      pathname: '/s/ghi-chu-rieng',
    });
    expect(meta).toEqual<Meta>({
      title: 'StudyVault',
      ogTitle: 'StudyVault',
      description: 'Ôn thi gọn nhẹ',
      image: `${ORIGIN}/icons/og-default.png`,
      imageSize: { width: 1200, height: 630 },
      url: `${ORIGIN}/s/ghi-chu-rieng`,
      type: 'website',
      siteName: 'StudyVault',
    });
  });

  it('meta chung không có tagline → mô tả có sẵn của trang → tên site', () => {
    const site = { ...SITE, tagline: null };
    const base = { resolution: { kind: 'generic' } as const, site, origin: ORIGIN, pathname: '/' };
    expect(buildMeta({ ...base, fallbackDescription: 'Mô tả cũ' }).description).toBe('Mô tả cũ');
    expect(buildMeta(base).description).toBe('StudyVault');
  });

  it('ảnh site og_image_path thay ảnh mặc định, không kèm kích thước', () => {
    const meta = buildMeta({
      resolution: { kind: 'generic' },
      site: { ...SITE, ogImagePath: 'site/og.png' },
      origin: ORIGIN,
      pathname: '/',
    });
    expect(meta.image).toBe(`${DEFAULT_FILES_BASE}/public/site/og.png`);
    expect(meta.imageSize).toBeNull();
  });

  it('không gian: tiêu đề, mô tả bỏ Markdown, URL chuẩn', () => {
    const meta = buildMeta({
      resolution: { kind: 'space', space: SPACE },
      site: SITE,
      origin: ORIGIN,
      pathname: '/s/Triet-Hoc/',
    });
    expect(meta.title).toBe('Triết học · StudyVault');
    expect(meta.ogTitle).toBe('Triết học');
    expect(meta.description).toBe('Ôn tập giữa kỳ.');
    expect(meta.url).toBe(`${ORIGIN}/s/triet-hoc`);
    expect(meta.image).toBe(`${ORIGIN}/icons/og-default.png`);
  });

  it('bìa không gian thắng ảnh site', () => {
    const meta = buildMeta({
      resolution: { kind: 'space', space: { ...SPACE, coverPath: `covers/${SPACE_ID}/a b.webp` } },
      site: { ...SITE, ogImagePath: 'site/og.png' },
      origin: ORIGIN,
      pathname: '/s/triet-hoc',
    });
    expect(meta.image).toBe(`${DEFAULT_FILES_BASE}/public/covers/${SPACE_ID}/a%20b.webp`);
    expect(meta.imageSize).toBeNull();
  });

  it('không gian không mô tả → tagline', () => {
    const meta = buildMeta({
      resolution: { kind: 'space', space: { ...SPACE, descriptionMd: null } },
      site: SITE,
      origin: ORIGIN,
      pathname: '/s/triet-hoc',
    });
    expect(meta.description).toBe('Ôn thi gọn nhẹ');
  });

  it('mục: tiêu đề ghép, tóm tắt, kiểu article; thiếu tóm tắt → mô tả không gian', () => {
    const item = { slug: 'giao-trinh', title: 'Giáo trình', summary: 'Bản *PDF*.', type: 'link' };
    const meta = buildMeta({
      resolution: { kind: 'item', space: SPACE, item },
      site: SITE,
      origin: ORIGIN,
      pathname: '/s/triet-hoc/giao-trinh',
    });
    expect(meta.ogTitle).toBe('Giáo trình · Triết học');
    expect(meta.title).toBe('Giáo trình · Triết học · StudyVault');
    expect(meta.description).toBe('Bản PDF.');
    expect(meta.type).toBe('article');
    expect(meta.url).toBe(`${ORIGIN}/s/triet-hoc/giao-trinh`);
    expect(
      buildMeta({
        resolution: { kind: 'item', space: SPACE, item: { ...item, summary: null } },
        site: SITE,
        origin: ORIGIN,
        pathname: '/s/triet-hoc/giao-trinh',
      }).description,
    ).toBe('Ôn tập giữa kỳ.');
  });
});

const SAMPLE_META: Meta = {
  title: 'A <b> & "c"',
  ogTitle: `Tiêu đề "nháy" & 'đơn' <script>alert(1)</script>`,
  description: 'Mô tả > ngắn',
  image: 'https://x.test/a.png?x=1&y=2',
  imageSize: null,
  url: 'https://sv.test/s/abc',
  type: 'website',
  siteName: 'SV',
};

describe('injectHead / readExistingDescription', () => {
  it('index.html thật: thay title, thay description, thêm og/twitter, giữ phần còn lại', () => {
    const out = injectHead(indexHtml, SAMPLE_META);
    expect(out).toContain('<title>A &lt;b&gt; &amp; &quot;c&quot;</title>');
    expect(out.match(/<title>/g)).toHaveLength(1);
    expect(out).not.toContain('<title>StudyVault</title>');
    expect(out.match(/name="description"/g)).toHaveLength(1);
    expect(out).toContain('<meta name="description" content="Mô tả &gt; ngắn" />');
    expect(out).toContain(
      '<meta property="og:title" content="Tiêu đề &quot;nháy&quot; &amp; &#39;đơn&#39; &lt;script&gt;alert(1)&lt;/script&gt;" />',
    );
    expect(out).not.toContain('<script>alert(1)');
    expect(out).toContain(
      '<meta property="og:image" content="https://x.test/a.png?x=1&amp;y=2" />',
    );
    expect(out).toContain('<meta property="og:url" content="https://sv.test/s/abc" />');
    expect(out).toContain('<meta property="og:type" content="website" />');
    expect(out).toContain('<meta name="twitter:card" content="summary_large_image" />');
    expect(out).not.toContain('og:image:width');
    // Phần còn lại của trang không đổi.
    expect(out).toContain('<script src="/theme-init.js"></script>');
    expect(out).toContain('<div id="root"></div>');
    expect(out.indexOf('og:title')).toBeLessThan(out.indexOf('</head>'));
    expect(out.slice(out.indexOf('</head>'))).toBe(indexHtml.slice(indexHtml.indexOf('</head>')));
  });

  it('kèm kích thước ảnh mặc định', () => {
    const out = injectHead(indexHtml, { ...SAMPLE_META, imageSize: { width: 1200, height: 630 } });
    expect(out).toContain('<meta property="og:image:width" content="1200" />');
    expect(out).toContain('<meta property="og:image:height" content="630" />');
  });

  it('bỏ og:/twitter: cũ (không nhân đôi khi index.html có sẵn)', () => {
    const html =
      '<html><head><title>x</title><meta property="og:title" content="cũ"><meta name=\'twitter:card\' content="summary"><meta name="theme-color" content="#fff"></head><body></body></html>';
    const out = injectHead(html, SAMPLE_META);
    expect(out).not.toContain('cũ');
    expect(out).not.toContain('content="summary"');
    expect(out).toContain('theme-color');
    expect(out.match(/og:title/g)).toHaveLength(1);
  });

  it('không có <title> → chèn mới', () => {
    const out = injectHead('<html><head></head><body></body></html>', SAMPLE_META);
    expect(out).toContain('<title>A &lt;b&gt; &amp; &quot;c&quot;</title>');
  });

  it('không có </head> → trả nguyên', () => {
    const html = '<html><body>no head</body></html>';
    expect(injectHead(html, SAMPLE_META)).toBe(html);
  });

  it('không nhầm <header> với <head>', () => {
    const html = '<html><head><title>t</title></head><body><header>h</header></body></html>';
    const out = injectHead(html, SAMPLE_META);
    expect(out).toContain('<header>h</header>');
    expect(out.match(/og:title/g)).toHaveLength(1);
  });

  it('đọc mô tả có sẵn', () => {
    expect(readExistingDescription(indexHtml)).toBe(
      'StudyVault: quiz, bài học và tài liệu ôn thi.',
    );
    expect(readExistingDescription(`<head><meta content='x' name='description'></head>`)).toBe('x');
    expect(readExistingDescription(`<head><meta name="description"></head>`)).toBeNull();
    expect(
      readExistingDescription(`<head></head><body><meta name="description" content="b"></body>`),
    ).toBeNull();
    expect(
      readExistingDescription(`<head><meta name='description' content='A &amp; B'></head>`),
    ).toBe('A & B');
    expect(readExistingDescription('<head></head>')).toBeNull();
  });
});

describe('TtlCache', () => {
  it('hết hạn sau TTL', () => {
    let now = 0;
    const cache = new TtlCache<number>(100, 10, () => now);
    cache.set('a', 1);
    now = 99;
    expect(cache.get('a')).toBe(1);
    now = 100;
    expect(cache.get('a')).toBeUndefined();
    expect(cache.size).toBe(0);
  });

  it('đầy thì bỏ mục hết hạn trước, rồi mục cũ nhất', () => {
    let now = 0;
    const cache = new TtlCache<number>(100, 3, () => now);
    cache.set('a', 1);
    now = 50;
    cache.set('b', 2);
    cache.set('c', 3);
    now = 120; // a hết hạn
    cache.set('d', 4);
    expect(cache.size).toBe(3);
    expect(cache.get('a')).toBeUndefined();
    expect(cache.get('b')).toBe(2);
    cache.set('e', 5); // không có mục hết hạn → bỏ b (cũ nhất)
    expect(cache.get('b')).toBeUndefined();
    expect(cache.get('c')).toBe(3);
    expect(cache.get('e')).toBe(5);
    expect(cache.size).toBe(3);
  });

  it('ghi lại cùng khoá không tính thêm', () => {
    const cache = new TtlCache<number>(100, 2, () => 0);
    cache.set('a', 1);
    cache.set('a', 2);
    cache.set('b', 3);
    expect(cache.size).toBe(2);
    expect(cache.get('a')).toBe(2);
  });
});

// ---------------------------------------------------------------------------------------------
// Handler với fetch giả

const SUPA = 'https://api.test';
const KEY = 'sb_publishable_test';

interface Call {
  url: string;
  init: RequestInit;
}

type Route = (call: Call) => Response | Promise<Response>;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

function setup(
  routes: {
    access?: Route;
    items?: Route;
    site?: Route;
  } = {},
  opts: { now?: () => number; timeoutMs?: number } = {},
) {
  const calls: Call[] = [];
  const errors: unknown[] = [];
  const fetch = vi.fn<FetchLike>(async (url, init) => {
    const call = { url, init };
    calls.push(call);
    const path = new URL(url).pathname;
    if (path === '/rest/v1/rpc/space_access')
      return (routes.access ?? (() => json(accessJson({}))))(call);
    if (path === '/rest/v1/items') return (routes.items ?? (() => json([])))(call);
    if (path === '/rest/v1/site_settings')
      return (routes.site ?? (() => json([{ site_name: 'StudyVault', tagline: 'Ôn thi' }])))(call);
    throw new Error(`unexpected ${url}`);
  });
  const handler = createOgHandler({
    supabaseUrl: `${SUPA}/`,
    publishableKey: KEY,
    fetch,
    now: opts.now,
    timeoutMs: opts.timeoutMs,
    onError: (e) => errors.push(e),
  });
  return { handler, fetch, calls, errors };
}

function page(init: { status?: number; type?: string; body?: string } = {}) {
  return new Response(init.body ?? indexHtml, {
    status: init.status ?? 200,
    headers: {
      'content-type': init.type ?? 'text/html; charset=UTF-8',
      'cache-control': 'public, max-age=0, must-revalidate',
      'content-length': '999',
      etag: '"abc"',
    },
  });
}

function ctx(response: () => Response | Promise<Response> = () => page()) {
  const next = vi.fn<() => Promise<Response>>(async () => response());
  return { next };
}

function req(path: string, ua: string | null = UA.facebook, method = 'GET') {
  const headers = new Headers();
  if (ua !== null) headers.set('user-agent', ua);
  return new Request(`${ORIGIN}${path}`, { method, headers });
}

async function bodyOf(res: Response | undefined) {
  expect(res).toBeInstanceOf(Response);
  return res!.text();
}

function ogTitle(text: string) {
  return text.match(/<meta property="og:title" content="([^"]*)"/)?.[1];
}

describe('createOgHandler', () => {
  it('người dùng thật: không đụng tới, không gọi API, không gọi next', async () => {
    const { handler, fetch } = setup();
    const c = ctx();
    expect(await handler(req('/s/triet-hoc', UA.chrome), c)).toBeUndefined();
    expect(await handler(req('/s/triet-hoc', UA.iphone), c)).toBeUndefined();
    expect(await handler(req('/s/triet-hoc', UA.zaloInAppAndroid), c)).toBeUndefined();
    expect(await handler(req('/s/triet-hoc', UA.zaloInAppIos), c)).toBeUndefined();
    expect(await handler(req('/s/triet-hoc', null), c)).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
    expect(c.next).not.toHaveBeenCalled();
  });

  it('bot tìm kiếm: không đụng tới (Q-13)', async () => {
    const { handler, fetch } = setup();
    expect(await handler(req('/s/triet-hoc', UA.google), ctx())).toBeUndefined();
    expect(await handler(req('/s/triet-hoc', UA.bing), ctx())).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('HEAD / POST: không đụng tới', async () => {
    const { handler, fetch } = setup();
    expect(await handler(req('/s/triet-hoc', UA.facebook, 'HEAD'), ctx())).toBeUndefined();
    expect(await handler(req('/s/triet-hoc', UA.facebook, 'POST'), ctx())).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('thiếu biến môi trường: không làm gì', async () => {
    const fetch = vi.fn<FetchLike>();
    const c = ctx();
    for (const env of [
      { supabaseUrl: undefined, publishableKey: KEY },
      { supabaseUrl: SUPA, publishableKey: '' },
      { supabaseUrl: ' ', publishableKey: null },
    ]) {
      const handler = createOgHandler({ ...env, fetch });
      expect(await handler(req('/s/triet-hoc'), c)).toBeUndefined();
    }
    expect(fetch).not.toHaveBeenCalled();
    expect(c.next).not.toHaveBeenCalled();
  });

  it('public: meta giàu; gọi như khách (chỉ apikey, không Authorization)', async () => {
    const { handler, calls } = setup();
    const res = await handler(req('/s/Triet-Hoc'), ctx());
    const text = await bodyOf(res);
    expect(ogTitle(text)).toBe('Triết học Mác – Lênin');
    expect(text).toContain('<title>Triết học Mác – Lênin · StudyVault</title>');
    expect(text).toContain('<meta property="og:description" content="Ôn tập giữa kỳ." />');
    expect(text).toContain(`<meta property="og:url" content="${ORIGIN}/s/triet-hoc" />`);
    expect(text).toContain(`<meta property="og:image" content="${ORIGIN}/icons/og-default.png" />`);

    const access = calls.find((c) => c.url === `${SUPA}/rest/v1/rpc/space_access`);
    expect(access?.init.method).toBe('POST');
    expect(JSON.parse(String(access?.init.body))).toEqual({ p_slug: 'triet-hoc' });
    for (const call of calls) {
      const headers = new Headers(call.init.headers);
      expect(headers.get('apikey')).toBe(KEY);
      expect(headers.get('authorization')).toBeNull();
      expect(call.init.signal).toBeInstanceOf(AbortSignal);
    }
    expect(calls.some((c) => c.url.includes('/rest/v1/items'))).toBe(false);
  });

  it('public có bìa → og:image là bìa', async () => {
    const { handler } = setup({
      access: () => json(accessJson({ space: { cover_path: `covers/${SPACE_ID}/x.webp` } })),
    });
    const text = await bodyOf(await handler(req('/s/triet-hoc'), ctx()));
    expect(text).toContain(
      `<meta property="og:image" content="${DEFAULT_FILES_BASE}/public/covers/${SPACE_ID}/x.webp" />`,
    );
  });

  it('public không liệt kê vẫn giàu', async () => {
    const { handler } = setup({ access: () => json(accessJson({ space: { listed: false } })) });
    expect(ogTitle(await bodyOf(await handler(req('/s/triet-hoc'), ctx())))).toBe(
      'Triết học Mác – Lênin',
    );
  });

  it.each([
    ['password', accessJson({ reason: 'need_password', space: { visibility: 'password' } })],
    ['members', accessJson({ reason: 'need_login', space: { visibility: 'members' } })],
    ['restricted', accessJson({ reason: 'need_login', space: { visibility: 'restricted' } })],
    ['private', accessJson({ reason: 'not_found', space: null })],
    ['nháp', accessJson({ reason: 'not_found', space: null })],
  ])('%s → meta chung, không lộ tiêu đề / mô tả / bìa', async (_name, body) => {
    // Dữ liệu "lộ" giả định trong space (password/members/restricted vẫn trả space cho màn khoá).
    const leaky = body.space
      ? { ...body, space: { ...body.space, cover_path: 'covers/secret/cover.webp' } }
      : body;
    const { handler, calls } = setup({ access: () => json(leaky) });
    const text = await bodyOf(await handler(req('/s/triet-hoc/giao-trinh'), ctx()));
    expect(ogTitle(text)).toBe('StudyVault');
    expect(text).not.toContain('Triết học');
    expect(text).not.toContain('giữa kỳ');
    expect(text).not.toContain('secret');
    expect(text).toContain('<title>StudyVault</title>');
    expect(text).toContain('<meta property="og:description" content="Ôn thi" />');
    expect(text).toContain(`<meta property="og:url" content="${ORIGIN}/s/triet-hoc/giao-trinh" />`);
    // Không gian không giàu thì không tra mục.
    expect(calls.some((c) => c.url.includes('/rest/v1/items'))).toBe(false);
  });

  it('mục của không gian public: truy vấn đúng bộ lọc, meta của mục', async () => {
    const { handler, calls } = setup({
      items: () =>
        json([{ slug: 'giao-trinh', title: 'Giáo trình', summary: 'Bản PDF.', type: 'link' }]),
    });
    const text = await bodyOf(await handler(req('/s/triet-hoc/giao-trinh'), ctx()));
    expect(ogTitle(text)).toBe('Giáo trình · Triết học Mác – Lênin');
    expect(text).toContain('<meta property="og:type" content="article" />');
    expect(text).toContain('<meta property="og:description" content="Bản PDF." />');
    const call = calls.find((c) => c.url.includes('/rest/v1/items'));
    const params = new URL(call!.url).searchParams;
    expect(params.get('space_id')).toBe(`eq.${SPACE_ID}`);
    expect(params.get('slug')).toBe('eq.giao-trinh');
    expect(params.get('status')).toBe('eq.published');
    expect(params.get('deleted_at')).toBe('is.null');
    expect(params.get('select')).toBe('slug,title,summary,type');
    expect(call!.init.method).toBe('GET');
  });

  it('mục không có / nháp → meta của không gian', async () => {
    const { handler } = setup({ items: () => json([]) });
    const text = await bodyOf(await handler(req('/s/triet-hoc/khong-co'), ctx()));
    expect(ogTitle(text)).toBe('Triết học Mác – Lênin');
    expect(text).toContain(`<meta property="og:url" content="${ORIGIN}/s/triet-hoc" />`);
  });

  it('đoạn mục sai dạng → meta của không gian, không tra mục', async () => {
    const { handler, calls } = setup();
    const text = await bodyOf(await handler(req('/s/triet-hoc/Giao_Trinh'), ctx()));
    expect(ogTitle(text)).toBe('Triết học Mác – Lênin');
    expect(text).toContain(`<meta property="og:url" content="${ORIGIN}/s/triet-hoc" />`);
    expect(calls.some((c) => c.url.includes('/rest/v1/items'))).toBe(false);
  });

  it('đường dẫn sai dạng → meta chung, không gọi space_access', async () => {
    const { handler, calls } = setup();
    const text = await bodyOf(await handler(req('/s/Bad_Slug!'), ctx()));
    expect(ogTitle(text)).toBe('StudyVault');
    expect(calls.map((c) => new URL(c.url).pathname)).toEqual(['/rest/v1/site_settings']);
  });

  it('space_access lỗi HTTP → trả nguyên trang', async () => {
    const original = page();
    const { handler, errors } = setup({ access: () => json({ message: 'boom' }, 500) });
    const res = await handler(
      req('/s/triet-hoc'),
      ctx(() => original),
    );
    expect(res).toBe(original);
    expect(errors).toHaveLength(1);
  });

  it('space_access sai dạng → trả nguyên trang', async () => {
    const original = page();
    const { handler } = setup({ access: () => json({ nope: true }) });
    expect(
      await handler(
        req('/s/triet-hoc'),
        ctx(() => original),
      ),
    ).toBe(original);
  });

  it('fetch ném lỗi mạng → trả nguyên trang', async () => {
    const original = page();
    const { handler } = setup({
      access: () => {
        throw new TypeError('network');
      },
    });
    expect(
      await handler(
        req('/s/triet-hoc'),
        ctx(() => original),
      ),
    ).toBe(original);
  });

  it('items lỗi → trả nguyên trang', async () => {
    const original = page();
    const { handler } = setup({ items: () => json({}, 503) });
    expect(
      await handler(
        req('/s/triet-hoc/giao-trinh'),
        ctx(() => original),
      ),
    ).toBe(original);
  });

  describe('quá giờ', () => {
    beforeEach(() => vi.useFakeTimers());
    afterEach(() => vi.useRealTimers());

    it(`hủy sau ${LOOKUP_TIMEOUT_MS} ms → trả nguyên trang`, async () => {
      const original = page();
      const hang: Route = ({ init }) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () => reject(new Error('aborted')));
        });
      const { handler } = setup({ access: hang, site: hang });
      const promise = handler(
        req('/s/triet-hoc'),
        ctx(() => original),
      );
      await vi.advanceTimersByTimeAsync(LOOKUP_TIMEOUT_MS - 1);
      let settled = false;
      void promise.then(() => (settled = true));
      await Promise.resolve();
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(1);
      expect(await promise).toBe(original);
    });
  });

  it('site_settings lỗi → mặc định, không gian vẫn giàu, lần sau thử lại', async () => {
    const { handler, calls } = setup({ site: () => json({}, 500) });
    const text = await bodyOf(await handler(req('/s/triet-hoc'), ctx()));
    expect(ogTitle(text)).toBe('Triết học Mác – Lênin');
    expect(text).toContain('<title>Triết học Mác – Lênin · StudyVault</title>');
    await handler(req('/s/triet-hoc'), ctx());
    expect(calls.filter((c) => c.url.includes('site_settings'))).toHaveLength(2);
  });

  it('cache 5 phút cho kết quả tra cứu và cài đặt site', async () => {
    let now = 1_000;
    const { handler, calls } = setup({}, { now: () => now });
    await handler(req('/s/triet-hoc'), ctx());
    await handler(req('/s/TRIET-HOC/'), ctx());
    now += CACHE_TTL_MS - 1;
    await handler(req('/s/triet-hoc'), ctx());
    const count = (part: string) => calls.filter((c) => c.url.includes(part)).length;
    expect(count('space_access')).toBe(1);
    expect(count('site_settings')).toBe(1);
    now += 1;
    await handler(req('/s/triet-hoc'), ctx());
    expect(count('space_access')).toBe(2);
    expect(count('site_settings')).toBe(2);
  });

  it('cache tách theo mục; kết quả chung cũng được cache', async () => {
    const { handler, calls, fetch } = setup({
      access: ({ init }) =>
        JSON.parse(String(init.body)).p_slug === 'ghi-chu-rieng'
          ? json(accessJson({ reason: 'not_found', space: null }))
          : json(accessJson({})),
    });
    await handler(req('/s/triet-hoc'), ctx());
    await handler(req('/s/triet-hoc/a'), ctx());
    await handler(req('/s/triet-hoc/a'), ctx());
    await handler(req('/s/ghi-chu-rieng'), ctx());
    await handler(req('/s/ghi-chu-rieng'), ctx());
    expect(calls.filter((c) => c.url.includes('space_access'))).toHaveLength(3);
    expect(handler.cache.resolutions.size).toBe(3);
    expect(fetch).toHaveBeenCalledTimes(1 + 3 + 1); // site + 3 space_access + 1 items
  });

  it(`cache tối đa ${CACHE_MAX_ENTRIES} mục`, async () => {
    const { handler } = setup();
    for (let i = 0; i < CACHE_MAX_ENTRIES + 20; i++) {
      await handler(req(`/s/space-${i}`), ctx());
    }
    expect(handler.cache.resolutions.size).toBe(CACHE_MAX_ENTRIES);
  });

  it('giữ Cache-Control, bỏ Content-Length / ETag cũ', async () => {
    const { handler } = setup();
    const res = await handler(req('/s/triet-hoc'), ctx());
    expect(res?.status).toBe(200);
    expect(res?.headers.get('cache-control')).toBe('public, max-age=0, must-revalidate');
    expect(res?.headers.get('content-length')).toBeNull();
    expect(res?.headers.get('etag')).toBeNull();
    expect(res?.headers.get('content-type')).toBe('text/html; charset=utf-8');
  });

  it('trang không phải HTML hoặc không 200 → trả nguyên', async () => {
    const { handler } = setup();
    const notHtml = page({ type: 'application/json', body: '{}' });
    expect(
      await handler(
        req('/s/triet-hoc'),
        ctx(() => notHtml),
      ),
    ).toBe(notHtml);
    const notFound = page({ status: 404 });
    expect(
      await handler(
        req('/s/triet-hoc'),
        ctx(() => notFound),
      ),
    ).toBe(notFound);
    const noHead = page({ body: 'plain' });
    expect(
      await handler(
        req('/s/triet-hoc'),
        ctx(() => noHead),
      ),
    ).toBe(noHead);
  });

  it('next() lỗi → undefined (Netlify tự xử lý)', async () => {
    const { handler, errors } = setup();
    const res = await handler(
      req('/s/triet-hoc'),
      ctx(() => Promise.reject(new Error('origin down'))),
    );
    expect(res).toBeUndefined();
    expect(errors).toHaveLength(1);
  });

  it('gọi next() song song với tra cứu (đúng một lần)', async () => {
    // next() chỉ xong sau khi space_access đã bắt đầu; space_access ghi lại next() đã được gọi
    // chưa. Chạy tuần tự (chờ next rồi mới tra, hay tra xong mới gọi next) thì treo hoặc sai.
    let lookupStarted!: () => void;
    const started = new Promise<void>((resolve) => (lookupStarted = resolve));
    let nextCalledBeforeLookup = false;
    const c = {
      next: vi.fn<() => Promise<Response>>(async () => {
        await started;
        return page();
      }),
    };
    const { handler } = setup({
      access: () => {
        nextCalledBeforeLookup = c.next.mock.calls.length === 1;
        lookupStarted();
        return json(accessJson({}));
      },
    });
    const text = await bodyOf(await handler(req('/s/triet-hoc'), c));
    expect(nextCalledBeforeLookup).toBe(true);
    expect(c.next).toHaveBeenCalledTimes(1);
    expect(ogTitle(text)).toBe('Triết học Mác – Lênin');
  });

  it('meta giàu: tiêu đề có ký tự HTML vẫn escape trong toàn trang', async () => {
    const { handler } = setup({
      access: () => json(accessJson({ space: { title: '<img src=x onerror=alert(1)> & "q"' } })),
    });
    const text = await bodyOf(await handler(req('/s/triet-hoc'), ctx()));
    expect(text).not.toContain('<img src=x');
    expect(text).toContain('&lt;img src=x onerror=alert(1)&gt; &amp; &quot;q&quot;');
  });
});
