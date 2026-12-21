import { describe, expect, it } from 'vitest';
import * as formats from './index';
import {
  SVLF_LIMITS,
  collectSvlfWarnings,
  computeToc,
  createSlugger,
  extractAssetRefs,
  extractMarkdownBlocks,
  headingText,
  listHeadings,
  mermaidBlocks,
  parseFrontMatterYaml,
  parseLessonInput,
  parseSvlf,
  readingMinutes,
  replaceAssetRefs,
  serializeSvlf,
  svlfToLessonPayload,
  type SvlfIssue,
} from './svlf';

const FENCE = '```';

// Ví dụ chép nguyên từ 07-content-formats.md §2.1 (prompt mẫu cũng chép đoạn này).
const SPEC_EXAMPLE = `---
format: studyvault.lesson
version: 2
title: Giải đề thi mẫu số 1 · Nhập môn tin học
summary: Lời giải chi tiết 5 câu, có lưu đồ và code C.
tags: [đề thi mẫu, lưu đồ]
---

## Câu 1. Đổi hệ cơ số

Đổi $45_{10}$ sang hệ nhị phân:

$$45 = 32 + 8 + 4 + 1 = 101101_2$$

> [!TIP]
> Chia liên tiếp cho 2, đọc số dư từ dưới lên.

## Câu 2. Lưu đồ tính tổng

${FENCE}mermaid
flowchart TD
  A([Bắt đầu]) --> B[/Nhập n/]
  B --> C[S = 0, i = 1]
  C --> D{i <= n?}
  D -- Đúng --> E[S = S + i; i = i + 1] --> D
  D -- Sai --> F[/In S/] --> G([Kết thúc])
${FENCE}

${FENCE}c
int sum(int n) {
    int s = 0;
    for (int i = 1; i <= n; i++) s += i;
    return s;
}
${FENCE}

![Hình 1: Sơ đồ khối máy tính](asset:so-do-khoi.png)

<details>
<summary>Xem đáp án gợi ý</summary>

Đáp án là **15** khi n = 5.

</details>

<!-- pagebreak -->

## Câu 3. …
`;

const doc = (frontMatter: string, body = '## Mục\n\nNội dung.') =>
  `---\n${frontMatter}\n---\n\n${body}`;
const BASE_FM = 'format: studyvault.lesson\nversion: 1\ntitle: Bài 1';

const codes = (issues: SvlfIssue[]) => issues.map((i) => i.code);

describe('parseSvlf: ví dụ trong 07 §2.1', () => {
  const r = parseSvlf(SPEC_EXAMPLE, { assets: ['so-do-khoi.png'] });

  it('hợp lệ, không cảnh báo', () => {
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });

  it('tách front matter', () => {
    expect(r.data?.frontMatter).toEqual({
      format: 'studyvault.lesson',
      version: 2,
      title: 'Giải đề thi mẫu số 1 · Nhập môn tin học',
      summary: 'Lời giải chi tiết 5 câu, có lưu đồ và code C.',
      tags: ['đề thi mẫu', 'lưu đồ'],
      layout: 'flow',
    });
  });

  it('thân bài bắt đầu từ heading đầu tiên, giữ nguyên nội dung', () => {
    expect(r.data?.body.startsWith('## Câu 1. Đổi hệ cơ số')).toBe(true);
    expect(r.data?.body.endsWith('## Câu 3. …')).toBe(true);
    expect(r.data?.body).toContain('<!-- pagebreak -->');
  });

  it('mục lục, thời gian đọc, asset', () => {
    expect(r.toc).toEqual([
      { depth: 2, text: 'Câu 1. Đổi hệ cơ số', slug: 'cau-1-doi-he-co-so' },
      { depth: 2, text: 'Câu 2. Lưu đồ tính tổng', slug: 'cau-2-luu-do-tinh-tong' },
      { depth: 2, text: 'Câu 3. …', slug: 'cau-3' },
    ]);
    expect(r.readingMinutes).toBe(1);
    expect(r.assetRefs).toEqual(['so-do-khoi.png']);
  });

  it('được export từ formats/index', () => {
    expect(formats.parseSvlf).toBe(parseSvlf);
    expect(formats.computeToc).toBe(computeToc);
  });
});

describe('parseSvlf: lỗi', () => {
  it('thiếu front matter', () => {
    const r = parseSvlf('## Mục\n\nNội dung');
    expect(r.data).toBeNull();
    expect(r.errors).toEqual([{ code: 'E_FRONT_MATTER', path: 'frontMatter', line: 1 }]);
  });

  it('front matter không đóng', () => {
    const r = parseSvlf('---\nformat: studyvault.lesson\ntitle: A\n\n## Mục');
    expect(codes(r.errors)).toEqual(['E_YAML']);
    expect(r.errors[0]?.detail).toBe('unterminated front matter');
  });

  it('YAML hỏng báo đúng dòng', () => {
    const r = parseSvlf(doc(`${BASE_FM}\n  thut: le`));
    expect(r.errors).toMatchObject([{ code: 'E_YAML', path: 'frontMatter', line: 5 }]);
    expect(parseSvlf(doc(`${BASE_FM}\nkhong co hai cham`)).errors[0]).toMatchObject({
      code: 'E_YAML',
      line: 5,
    });
    expect(parseSvlf(doc(`${BASE_FM}\ntitle: B`)).errors[0]?.detail).toContain('duplicate');
  });

  it('thiếu / sai format, version', () => {
    expect(parseSvlf(doc('version: 1\ntitle: A')).errors).toMatchObject([
      { code: 'E_FORMAT', path: 'frontMatter.format' },
    ]);
    expect(parseSvlf(doc('format: studyvault.quiz\nversion: 1\ntitle: A')).errors).toMatchObject([
      { code: 'E_FORMAT', path: 'frontMatter.format', line: 2 },
    ]);
    // v2 (:::quiz, P6-16) hợp lệ; version chưa có thì sai.
    expect(parseSvlf(doc('format: studyvault.lesson\nversion: 3\ntitle: A')).errors).toMatchObject([
      { code: 'E_FORMAT', path: 'frontMatter.version', line: 3 },
    ]);
    expect(parseSvlf(doc('format: studyvault.lesson\ntitle: A')).errors).toMatchObject([
      { code: 'E_FORMAT', path: 'frontMatter.version' },
    ]);
  });

  it('version dạng chuỗi số vẫn nhận', () => {
    expect(parseSvlf(doc('format: studyvault.lesson\nversion: "1"\ntitle: A')).errors).toEqual([]);
  });

  it('thiếu / rỗng title', () => {
    expect(parseSvlf(doc('format: studyvault.lesson\nversion: 1')).errors).toMatchObject([
      { code: 'E_REQUIRED', path: 'frontMatter.title' },
    ]);
    expect(
      parseSvlf(doc('format: studyvault.lesson\nversion: 1\ntitle: "  "')).errors,
    ).toMatchObject([{ code: 'E_REQUIRED', path: 'frontMatter.title', line: 4 }]);
  });

  it('vượt giới hạn', () => {
    const long = parseSvlf(doc(`format: studyvault.lesson\nversion: 1\ntitle: ${'x'.repeat(201)}`));
    expect(long.errors).toMatchObject([
      { code: 'E_LIMIT', path: 'frontMatter.title', params: { max: 200 } },
    ]);
    const summary = parseSvlf(doc(`${BASE_FM}\nsummary: ${'x'.repeat(501)}`));
    expect(summary.errors).toMatchObject([{ code: 'E_LIMIT', path: 'frontMatter.summary' }]);
    const tags = parseSvlf(
      doc(`${BASE_FM}\ntags: [${Array.from({ length: 21 }, (_, i) => `t${i}`).join(', ')}]`),
    );
    expect(tags.errors).toMatchObject([{ code: 'E_LIMIT', path: 'frontMatter.tags' }]);
    const tag = parseSvlf(doc(`${BASE_FM}\ntags:\n  - ok\n  - ${'x'.repeat(51)}`));
    expect(tag.errors).toMatchObject([{ code: 'E_LIMIT', path: 'frontMatter.tags[1]' }]);
    const body = parseSvlf(doc(BASE_FM, 'a'.repeat(SVLF_LIMITS.body + 1)));
    expect(body.errors).toMatchObject([{ code: 'E_LIMIT', path: 'body' }]);
    expect(body.data).toBeNull();
  });

  it('layout lạ', () => {
    expect(parseSvlf(doc(`${BASE_FM}\nlayout: grid`)).errors).toMatchObject([
      { code: 'E_INVALID', path: 'frontMatter.layout' },
    ]);
  });
});

describe('parseSvlf: front matter mềm dẻo', () => {
  it('layout paged, tags dạng khối, chuỗi đơn, bỏ trùng', () => {
    const r = parseSvlf(
      doc(`${BASE_FM}\nlayout: paged\ntags:\n  - " a "\n  - b # chú thích\n  - a\nsummary: ''`),
    );
    expect(r.errors).toEqual([]);
    expect(r.data?.frontMatter).toMatchObject({ layout: 'paged', tags: ['a', 'b'], summary: null });
    expect(parseSvlf(doc(`${BASE_FM}\ntags: một thẻ`)).data?.frontMatter.tags).toEqual(['một thẻ']);
  });

  it('tiêu đề có dấu hai chấm, số, nháy', () => {
    expect(
      parseSvlf(doc('format: studyvault.lesson\nversion: 1\ntitle: Câu 1: Đổi hệ')).data
        ?.frontMatter.title,
    ).toBe('Câu 1: Đổi hệ');
    expect(
      parseSvlf(doc('format: studyvault.lesson\nversion: 1\ntitle: 2024')).data?.frontMatter.title,
    ).toBe('2024');
    expect(
      parseSvlf(doc(`format: studyvault.lesson\nversion: 1\ntitle: 'It''s "ok"'`)).data?.frontMatter
        .title,
    ).toBe(`It's "ok"`);
  });

  it('khoá lạ chỉ cảnh báo', () => {
    const r = parseSvlf(doc(`${BASE_FM}\nauthor: Claude`));
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([
      { code: 'W_UNKNOWN_KEY', path: 'frontMatter.author', line: 5, params: { key: 'author' } },
    ]);
  });

  it('chuẩn hoá NFC, CRLF, BOM, khoảng trắng đầu', () => {
    const nfd = 'Bài học'.normalize('NFD');
    const r = parseSvlf(
      `\uFEFF\n${doc(`format: studyvault.lesson\nversion: 1\ntitle: ${nfd}`)}`.replace(
        /\n/g,
        '\r\n',
      ),
    );
    expect(r.errors).toEqual([]);
    expect(r.data?.frontMatter.title).toBe('Bài học'.normalize('NFC'));
    expect(r.data?.body).toBe('## Mục\n\nNội dung.');
  });

  it('chấp nhận dòng đóng "..."', () => {
    expect(parseSvlf(`---\n${BASE_FM}\n...\nThân`).data?.body).toBe('Thân');
  });

  it('thân bài rỗng', () => {
    const r = parseSvlf(`---\n${BASE_FM}\n---\n`);
    expect(r.data?.body).toBe('');
    expect(r.toc).toEqual([]);
    expect(r.readingMinutes).toBe(0);
  });
});

describe('parseFrontMatterYaml', () => {
  const ok = (src: string) => {
    const r = parseFrontMatterYaml(src);
    if (!r.ok) throw new Error(r.message);
    return Object.fromEntries(r.value);
  };

  it('scalar', () => {
    expect(
      ok('a: 1\nb: -2.5\nc: true\nd: False\ne: ~\nf: null\ng:\nh: chữ # chú thích\ni: a#b'),
    ).toEqual({
      a: 1,
      b: -2.5,
      c: true,
      d: false,
      e: null,
      f: null,
      g: null,
      h: 'chữ',
      i: 'a#b',
    });
  });

  it('chuỗi nháy kép có escape', () => {
    expect(ok('a: "x\\ny \\"z\\""\nb: "# không phải chú thích"')).toEqual({
      a: 'x\ny "z"',
      b: '# không phải chú thích',
    });
  });

  it('danh sách flow và khối', () => {
    expect(ok('a: [x, "y, z", 3, \'w\']\nb: []\nc:\n- p\n-   q\n\n  - r')).toEqual({
      a: ['x', 'y, z', 3, 'w'],
      b: [],
      c: ['p', 'q', 'r'],
    });
  });

  it('khối | và >', () => {
    expect(ok('a: |\n  dòng 1\n  dòng 2\n\nb: >-\n  gập\n  lại\n\n  đoạn 2\nc: 1')).toEqual({
      a: 'dòng 1\ndòng 2',
      b: 'gập lại\nđoạn 2',
      c: 1,
    });
  });

  it.each([
    ['a: {x: 1}', 'nested mappings'],
    ['a: [x, [y]]', 'nested collections'],
    ['a: [x, y', 'unterminated'],
    ['a: "x', 'unterminated'],
    ["a: 'x", 'unterminated'],
    ['a: "x" y', 'unexpected text'],
    ['- a', 'mapping'],
    ['a:b', 'key: value'],
    ['a: 1\na: 2', 'duplicate'],
    ['a: x\n  b: y', 'indentation'],
  ])('báo lỗi: %s', (src, message) => {
    const r = parseFrontMatterYaml(src, 2);
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining(message) });
    expect(r.ok ? 0 : r.line).toBeGreaterThanOrEqual(2);
  });
});

describe('heading, slug, mục lục', () => {
  it('slug bỏ dấu, đ → d, trùng thì đánh số', () => {
    const slug = createSlugger();
    expect(slug('Đổi hệ cơ số')).toBe('doi-he-co-so');
    expect(slug('Đổi hệ cơ số')).toBe('doi-he-co-so-1');
    expect(slug('doi-he-co-so-1')).toBe('doi-he-co-so-1-1');
    expect(slug('Đổi hệ cơ số')).toBe('doi-he-co-so-2');
    expect(slug('!!!')).toBe('muc');
    expect(slug('')).toBe('muc-1');
    expect(slug('x'.repeat(200))).toHaveLength(SVLF_LIMITS.slug);
  });

  it('headingText bỏ cú pháp inline', () => {
    expect(
      headingText(
        '**Đậm** và _nghiêng_ `code` [link](http://x) ![ảnh](asset:a.png) <kbd>A</kbd> \\*',
      ),
    ).toBe('Đậm và nghiêng code link ảnh A *');
    expect(headingText('snake_case_name')).toBe('snake_case_name');
  });

  it('ATX, setext, bỏ qua code fence, đóng bằng #', () => {
    const body = [
      '# Tiêu đề phụ',
      '## Hai ##',
      'Đoạn văn',
      'hai dòng',
      '---',
      '```md',
      '## Không phải heading',
      '```',
      '### Ba',
      '#### Bốn',
      '##không phải',
      '',
      '---',
      '- mục',
      '---',
      'Bằng',
      '===',
      '    ## thụt bốn',
    ].join('\n');
    expect(listHeadings(body).map((h) => [h.depth, h.text, h.slug, h.index])).toEqual([
      [1, 'Tiêu đề phụ', 'tieu-de-phu', 0],
      [2, 'Hai', 'hai', 1],
      [2, 'Đoạn văn hai dòng', 'doan-van-hai-dong', 2],
      [3, 'Ba', 'ba', 8],
      [4, 'Bốn', 'bon', 9],
      [1, 'Bằng', 'bang', 15],
    ]);
    expect(computeToc(body)).toEqual([
      { depth: 2, text: 'Hai', slug: 'hai' },
      { depth: 2, text: 'Đoạn văn hai dòng', slug: 'doan-van-hai-dong' },
      { depth: 3, text: 'Ba', slug: 'ba' },
    ]);
  });

  it('slug trùng tính cả heading không vào mục lục (khớp trình hiển thị)', () => {
    const toc = computeToc('#### Ví dụ\n\n## Ví dụ\n\n### Ví dụ');
    expect(toc.map((e) => e.slug)).toEqual(['vi-du-1', 'vi-du-2']);
  });

  it('bỏ heading rỗng, cắt chữ dài, tối đa 1000 mục', () => {
    expect(computeToc('## \n## A')).toEqual([{ depth: 2, text: 'A', slug: 'a' }]);
    expect(computeToc(`## ${'x'.repeat(400)}`)[0]?.text).toHaveLength(SVLF_LIMITS.tocText);
    const many = Array.from({ length: 1005 }, (_, i) => `## M ${i}`).join('\n');
    expect(computeToc(many)).toHaveLength(1000);
  });

  it('cắt chữ mục lục theo code point: không để lại nửa emoji (Postgres từ chối JSON)', () => {
    const text = computeToc(`## ${'a'.repeat(299)}😀b`)[0]?.text ?? '';
    expect(text).toBe(`${'a'.repeat(299)}😀`);
    expect(Array.from(text)).toHaveLength(SVLF_LIMITS.tocText);
    expect(JSON.stringify(text)).not.toMatch(/\\ud[89ab]/i);
  });

  it('ATX: # đóng chỉ khi đứng sau khoảng trắng, nhiều khoảng trắng / tab', () => {
    const heads = listHeadings(
      ['## A ##   ', '## B#', '##\t C \t#\t', '## #', '#   ', '## x \\#', '####### bảy'].join('\n'),
    );
    expect(heads.map((h) => [h.depth, h.text])).toEqual([
      [2, 'A'],
      [2, 'B#'],
      [2, 'C'],
      [2, ''],
      [1, ''],
      [2, 'x #'],
    ]);
  });

  it('headingText: nhấn mạnh * và _ riêng, code inline nhiều dấu `', () => {
    expect(headingText('*nghiêng_có_gạch* và _x*y_')).toBe('nghiêng_có_gạch và x*y');
    expect(headingText('[a [b](u) c]')).toBe('[a b c]');
  });

  it('heading trong khối HTML (CommonMark §4.6) là HTML thô, không vào mục lục', () => {
    const body = [
      '<details>',
      '<summary>Gợi ý</summary>',
      '## Trong details không dòng trống',
      '</details>',
      '',
      '<div class="x">',
      '## Trong div',
      '',
      '## Sau div',
      '<!--',
      '## Trong chú thích',
      '-->',
      '## Sau chú thích',
      '<pre>',
      '',
      '## Trong pre',
      '</pre>',
      '<span>chữ</span> thường',
      '## Sau span',
    ].join('\n');
    expect(listHeadings(body).map((h) => h.text)).toEqual(['Sau div', 'Sau chú thích', 'Sau span']);
  });

  it('thẻ đứng riêng một dòng (kiểu 7) mở khối HTML tới dòng trống', () => {
    expect(listHeadings('<b>\n## Không phải heading\n\n## Có').map((h) => h.text)).toEqual(['Có']);
  });

  it('giải mã thực thể HTML trong chữ heading (như trình hiển thị)', () => {
    expect(headingText('A &amp; B &lt;3 &#39;x&#x27; &copy; &khongbiet;')).toBe(
      "A & B <3 'x' © &khongbiet;",
    );
    expect(computeToc('## A &amp; B')).toEqual([{ depth: 2, text: 'A & B', slug: 'a-b' }]);
  });

  it('toc thoả ràng buộc của SQL (slug ^[a-z0-9]+(-[a-z0-9]+)*$, duy nhất)', () => {
    const toc = computeToc(SPEC_EXAMPLE + '\n## Câu 1. Đổi hệ cơ số\n### C++ & C#\n## ???');
    for (const e of toc) expect(e.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    expect(new Set(toc.map((e) => e.slug)).size).toBe(toc.length);
  });
});

describe('readingMinutes', () => {
  it('200 chữ một phút, làm tròn lên, rỗng = 0', () => {
    expect(readingMinutes('')).toBe(0);
    expect(readingMinutes('## \n\n---')).toBe(0);
    expect(readingMinutes('một')).toBe(1);
    const json = `{"type":"single","stem":"${'chữ '.repeat(600)}","options":["a","b"],"answer":0}`;
    expect(readingMinutes(`một\n\n:::quiz\n${json}\n:::\n`)).toBe(1);
    expect(readingMinutes(Array(200).fill('chữ').join(' '))).toBe(1);
    expect(readingMinutes(Array(201).fill('chữ').join(' '))).toBe(2);
  });

  it('không đếm URL và thẻ HTML', () => {
    expect(
      readingMinutes(
        `${Array(200).fill('a').join(' ')} [x](https://example.com/a/b/c/d) <details>`,
      ),
    ).toBe(2);
    expect(
      readingMinutes(`${Array(199).fill('a').join(' ')} https://example.com/a/b/c/d/e/f`),
    ).toBe(1);
  });

  it('chặn trên 10000', () => {
    expect(readingMinutes('a '.repeat(2_100_000))).toBe(SVLF_LIMITS.readingMinutes);
  });
});

describe('asset:', () => {
  const body = [
    '![a](asset:hinh-1.png) và asset:hinh-2.webp. Lại asset:hinh-1.png,',
    '`asset:trong-code.png`',
    '```',
    '![x](asset:trong-fence.png)',
    '```',
    'xasset:khong.png [l](asset:Hinh 3.png)',
  ].join('\n');

  it('extractAssetRefs: không trùng, theo thứ tự, bỏ dấu câu cuối, bỏ code', () => {
    expect(extractAssetRefs(body)).toEqual(['hinh-1.png', 'hinh-2.webp', 'Hinh']);
  });

  it('replaceAssetRefs đổi tên, giữ dấu câu, không đụng code', () => {
    const out = replaceAssetRefs(body, {
      'hinh-1.png': 'anh-1.png',
      'trong-code.png': 'x',
      'trong-fence.png': 'x',
    });
    expect(out.split('\n')[0]).toBe(
      '![a](asset:anh-1.png) và asset:hinh-2.webp. Lại asset:anh-1.png,',
    );
    expect(out.split('\n').slice(1)).toEqual(body.split('\n').slice(1));
  });

  it('replaceAssetRefs với Map và keepPrefix: false (URL xem trước)', () => {
    const out = replaceAssetRefs(
      '![a](asset:hinh-2.webp) asset:hinh-2.webp.',
      new Map([['hinh-2.webp', 'https://f/x?sig=1']]),
      {
        keepPrefix: false,
      },
    );
    expect(out).toBe('![a](https://f/x?sig=1) https://f/x?sig=1.');
  });

  it('replaceAssetRefs không nhận khoá của prototype', () => {
    expect(replaceAssetRefs('asset:constructor', {})).toBe('asset:constructor');
  });

  it('ký tự trước asset: so theo ASCII, khớp markdown_asset_refs của 009 (pgTAP)', () => {
    expect(
      extractAssetRefs('ảasset:x (asset:y) a-asset:z _asset:w xasset:v asset:u. asset:y'),
    ).toEqual(['x', 'y', 'u']);
  });

  it('code inline theo CommonMark: đóng bằng chuỗi ` cùng độ dài', () => {
    expect(
      extractAssetRefs('``a ` asset:trong.png`` asset:ngoai.png ` asset:le.png ``` x'),
    ).toEqual(['ngoai.png', 'le.png']);
    expect(extractAssetRefs('`a` asset:giua.png `b`')).toEqual(['giua.png']);
  });
});

describe('thân bài đối nghịch: chạy tuyến tính (không treo tab)', () => {
  const N = 100_000;
  const inputs: Record<string, string> = {
    bracket: '['.repeat(N),
    bracketParen: '[]('.repeat(N / 3),
    imageOpen: '![a]('.repeat(N / 5),
    refLink: '[a]['.repeat(N / 4),
    tagOpen: '<a'.repeat(N / 2),
    tagSpace: '<a '.repeat(N / 3),
    htmlAttrs: `<a${' b=c'.repeat(N / 4)}`,
    htmlAttrsQuoted: `<a${' b="c"  '.repeat(N / 8)}<`,
    entities: '&amp'.repeat(N / 4),
    backticks: '`a'.repeat(N / 2),
    backtickRuns: Array.from({ length: 400 }, (_, i) => '`'.repeat(i + 1) + 'a').join(''),
    emphasis: '*a '.repeat(N / 3),
    underscore: '_a '.repeat(N / 3),
    spaces: `a${' '.repeat(N)}b`,
  };
  it.each(Object.entries(inputs))('%s', (_name, s) => {
    const t = performance.now();
    for (const body of [s, `## ${s}`, `x\n${s}\n---`]) {
      readingMinutes(body);
      collectSvlfWarnings(body, { assets: ['x'] });
      computeToc(body);
      replaceAssetRefs(body, { a: 'b' });
    }
    // Bản regex cũ: vài giây tới vài chục giây với N = 100k (bậc hai); bản tuyến tính: vài ms.
    expect(performance.now() - t).toBeLessThan(1000);
  });
});

describe('cảnh báo thân bài (07 §2.4)', () => {
  it('# trong thân bài, nhảy cấp heading', () => {
    const w = collectSvlfWarnings('# Tiêu đề\n\n### Nhảy\n\n## Ổn\n\n#### Nhảy nữa');
    expect(w.map((i) => [i.code, i.line])).toEqual([
      ['W_H1', 1],
      ['W_HEADING_SKIP', 3],
      ['W_HEADING_SKIP', 7],
    ]);
    expect(collectSvlfWarnings('### Bắt đầu cấp 3')).toMatchObject([
      { code: 'W_HEADING_SKIP', params: { depth: 3, previous: 1 } },
    ]);
  });

  it('code fence không có ngôn ngữ', () => {
    expect(collectSvlfWarnings('```\nx\n```\n\n```js\ny\n```\n~~~\nz\n~~~')).toMatchObject([
      { code: 'W_CODE_LANG', line: 1 },
      { code: 'W_CODE_LANG', line: 8 },
    ]);
  });

  it('HTML sẽ bị lọc (mỗi thẻ một lần), trừ thẻ được phép, code, công thức, autolink', () => {
    const w = collectSvlfWarnings(
      [
        '<details><summary>Ẩn</summary> <kbd>A</kbd> H<sub>2</sub>O <mark>x</mark><br/>',
        '<div class="x">a</div> <div>b</div> <script>alert(1)</script>',
        '`<span>` $a<b>c$ <https://example.com> <a@b.vn> <!-- pagebreak -->',
        '$$',
        '<iframe>',
        '$$',
        '```html',
        '<img src=x onerror=alert(1)>',
        '```',
        '<img src="x">',
      ].join('\n'),
    );
    expect(w.map((i) => [i.code, i.params?.tag, i.line])).toEqual([
      ['W_HTML', 'div', 2],
      ['W_HTML', 'script', 2],
      ['W_HTML', 'img', 10],
    ]);
  });

  it('asset chưa có, tên sai dạng', () => {
    const w = collectSvlfWarnings('asset:co.png asset:thieu.png asset:Hoa.PNG asset:co.png', {
      assets: ['co.png', 'Hoa.PNG'],
    });
    expect(w.map((i) => [i.code, i.params?.name])).toEqual([
      ['W_MISSING_ASSET', 'thieu.png'],
      ['W_ASSET_NAME', 'Hoa.PNG'],
    ]);
    expect(codes(collectSvlfWarnings('asset:thieu.png'))).toEqual([]);
  });

  it('bài quá dài, quá nhiều mục', () => {
    expect(codes(collectSvlfWarnings('a'.repeat(SVLF_LIMITS.largeBody + 1)))).toEqual(['W_LARGE']);
    const many = Array.from({ length: 1001 }, (_, i) => `## M ${i}`).join('\n');
    expect(codes(collectSvlfWarnings(many))).toEqual(['W_TOC_LIMIT']);
  });

  it('parseSvlf báo dòng theo văn bản gốc', () => {
    const r = parseSvlf(doc(BASE_FM, '# H1\n\n```\nx\n```'), { assets: [] });
    expect(r.warnings.map((i) => [i.code, i.line])).toEqual([
      ['W_H1', 7],
      ['W_CODE_LANG', 9],
    ]);
    expect(r.errors).toEqual([]);
  });

  it('mermaidBlocks', () => {
    expect(mermaidBlocks(SPEC_EXAMPLE.split('---\n\n')[1] ?? '')).toHaveLength(1);
    expect(mermaidBlocks('```mermaid\ngraph TD\nA-->B\n```\n```Mermaid\nx')).toEqual([
      { code: 'graph TD\nA-->B', index: 0 },
      { code: 'x', index: 4 },
    ]);
  });
});

describe('bóc SVLF từ câu trả lời chat', () => {
  const svlf = doc(BASE_FM, '## Mục\n\n```c\nint x;\n```\n\nHết.');

  it('khối ````markdown (4 backtick): khối code bên trong không làm đứt', () => {
    const reply = `Đây là bài học:\n\n\`\`\`\`markdown\n${svlf}\n\`\`\`\`\n\nGhi chú: xong.`;
    const r = extractMarkdownBlocks(reply);
    expect(r.fenced).toBe(true);
    expect(r.blocks).toEqual([svlf]);
  });

  it('nhiều khối 4 backtick hoặc ~~~', () => {
    const reply = `\`\`\`\`markdown\nA\n\`\`\`\`\ngiữa\n~~~md\nB\n\`\`\`\nvẫn B\n~~~`;
    expect(extractMarkdownBlocks(reply).blocks).toEqual(['A', 'B\n```\nvẫn B']);
  });

  it('khối ```markdown (3 backtick): lấy tới fence trơn cuối cùng', () => {
    const reply = `Bài:\n\`\`\`markdown\n${svlf}\n\`\`\`\nHết rồi.`;
    expect(extractMarkdownBlocks(reply).blocks).toEqual([svlf]);
  });

  it('khối chưa đóng lấy tới hết', () => {
    expect(extractMarkdownBlocks('````markdown\n---\nx').blocks).toEqual(['---\nx']);
  });

  it('không có khối: từ dòng --- của front matter', () => {
    const r = extractMarkdownBlocks(`Chào bạn, đây là bài:\n\n${svlf}`);
    expect(r.fenced).toBe(false);
    expect(r.blocks).toEqual([svlf]);
    expect(extractMarkdownBlocks('chỉ có chữ').blocks).toEqual(['chỉ có chữ']);
  });

  it('parseLessonInput = bóc + kiểm', () => {
    const r = parseLessonInput(`\`\`\`\`markdown\n${svlf}\n\`\`\`\``);
    expect(r.fenced).toBe(true);
    expect(r.errors).toEqual([]);
    expect(r.data?.frontMatter.title).toBe('Bài 1');
    expect(r.toc).toEqual([{ depth: 2, text: 'Mục', slug: 'muc' }]);
  });
});

describe('xuất và payload lưu', () => {
  it('serializeSvlf rồi parse lại ra đúng tài liệu', () => {
    const original = parseSvlf(SPEC_EXAMPLE).data;
    expect(original).not.toBeNull();
    if (!original) return;
    const again = parseSvlf(serializeSvlf(original));
    expect(again.errors).toEqual([]);
    expect(again.data).toEqual(original);
  });

  it('serializeSvlf nháy chuỗi đặc biệt', () => {
    const d = {
      frontMatter: {
        format: 'studyvault.lesson' as const,
        version: 2 as const,
        title: 'Câu 1: "Đổi hệ" # 2',
        summary: 'true',
        tags: ['a, b', '123', 'thường'],
        layout: 'paged' as const,
      },
      body: '## A',
    };
    const text = serializeSvlf(d);
    expect(text).toContain('layout: paged');
    expect(text).toContain('tags: ["a, b", "123", thường]');
    expect(parseSvlf(text).data).toEqual(d);
  });

  it('svlfToLessonPayload khớp hình dạng save_lesson', () => {
    const d = parseSvlf(SPEC_EXAMPLE).data;
    expect(d).not.toBeNull();
    if (!d) return;
    const p = svlfToLessonPayload(d);
    expect(Object.keys(p).sort()).toEqual(
      ['body_md', 'layout', 'reading_minutes', 'summary', 'tags', 'title', 'toc'].sort(),
    );
    expect(p.toc).toHaveLength(3);
    expect(p.reading_minutes).toBe(1);
    expect(p.title).toBe('Giải đề thi mẫu số 1 · Nhập môn tin học');
  });
});
