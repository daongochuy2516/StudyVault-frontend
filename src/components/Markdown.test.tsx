import { act, render, waitFor } from '@testing-library/react';
import { Suspense } from 'react';
import { beforeAll, describe, expect, it } from 'vitest';
import { Markdown, preloadMarkdownChunks } from './Markdown';
import { MarkdownAssetsProvider } from './markdown/assets';
import { mayContainMath } from './markdown/detectMath';
import { FILES_IMAGE_ORIGIN } from './markdown/imageOrigin';

// rehype-raw là chunk riêng (chỉ tải khi nguồn có thẻ HTML): tải trước để render đồng bộ.
beforeAll(async () => {
  await preloadMarkdownChunks();
});

function renderMd(md: string, resolveAsset?: (name: string) => string | undefined) {
  return render(<Markdown resolveAsset={resolveAsset}>{md}</Markdown>).container;
}

const DANGEROUS_TAGS = 'script, iframe, svg, object, embed, style, form, base, meta, link';
const URL_ATTRS = ['href', 'src', 'action', 'formaction', 'xlink:href', 'srcset'];

// Liệt kê mọi dấu hiệu có thể chạy mã hoặc dẫn ra host lạ: thẻ nguy hiểm, thuộc tính on*,
// URL javascript:/data:/vbscript:, '//host', '\'. Rỗng nghĩa là an toàn.
function findUnsafe(container: HTMLElement): string[] {
  const issues: string[] = [];
  for (const el of container.querySelectorAll(DANGEROUS_TAGS)) {
    // Icon lucide của chính app (nút copy, neo heading) là SVG tĩnh, không đến từ nội dung.
    if (el.tagName.toLowerCase() === 'svg' && el.classList.contains('lucide')) continue;
    issues.push(`tag ${el.tagName}`);
  }
  for (const el of container.querySelectorAll('*')) {
    for (const attr of el.attributes) {
      const name = attr.name.toLowerCase();
      const value = attr.value.trim().toLowerCase();
      if (name.startsWith('on')) issues.push(`${el.tagName} ${name}`);
      if (
        URL_ATTRS.includes(name) &&
        (/^(javascript|data|vbscript):/.test(value) ||
          value.startsWith('//') ||
          value.includes('\\'))
      ) {
        issues.push(`${el.tagName} ${name}=${value}`);
      }
    }
  }
  return issues;
}

describe('Markdown: chặn XSS', () => {
  const payloads: Array<[string, string]> = [
    ['thẻ script', 'Xin chào <script>alert(1)</script>'],
    ['img onerror', '<img src="x" onerror="alert(1)">'],
    ['link javascript:', '[bấm](javascript:alert(1))'],
    ['link javascript: viết hoa, có khoảng trắng', '[bấm]( JaVaScRiPt:alert(1) )'],
    ['link javascript: mã hoá', '[bấm](javascript&#58;alert(1))'],
    ['link data:', '[bấm](data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==)'],
    ['ảnh data:', '![x](data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+)'],
    ['iframe HTML thô', '<iframe src="https://evil.example"></iframe>'],
    ['svg onload', '<svg onload="alert(1)"><circle r="1"/></svg>'],
    ['autolink javascript:', '<javascript:alert(1)>'],
    ['link tham chiếu javascript:', '[bấm][x]\n\n[x]: javascript:alert(1)'],
    ['protocol-relative', '[bấm](//evil.example)'],
    ['đường chéo ngược', '[bấm](/\\evil.example)'],
    ['a HTML thô', '<a href="javascript:alert(1)">bấm</a>'],
    ['details/ontoggle', '<details open ontoggle="alert(1)">x</details>'],
  ];

  it.each(payloads)('%s', (_name, md) => {
    expect(findUnsafe(renderMd(md))).toEqual([]);
  });

  it('thẻ HTML thô bị bỏ, chữ xung quanh vẫn hiện như chữ thường', () => {
    // Thẻ mở/đóng inline là hai nút HTML riêng; phần giữa là chữ, hiện ra vô hại.
    const c = renderMd('Xin chào <b onclick="x()">đậm</b> bạn');
    expect(c.querySelector('b')).toBeNull();
    expect(c.textContent).toBe('Xin chào đậm bạn');
  });

  it('khối HTML thô bị bỏ cả khối', () => {
    const c = renderMd('Trên\n\n<div onclick="x()">\n<script>alert(1)</script>\n</div>\n\nDưới');
    expect(c.textContent).not.toContain('alert');
    expect(c.textContent).toContain('Trên');
    expect(c.textContent).toContain('Dưới');
  });

  it('link bị lọc vẫn giữ chữ nhưng không bấm được', () => {
    const c = renderMd('[bấm](javascript:alert(1))');
    expect(c.querySelector('a')).toBeNull();
    expect(c.textContent).toBe('bấm');
  });
});

describe('Markdown: link', () => {
  it('link ngoài mở tab mới, có rel an toàn', () => {
    const a = renderMd('[Wiki](https://vi.wikipedia.org)').querySelector('a');
    expect(a).not.toBeNull();
    expect(a?.getAttribute('href')).toBe('https://vi.wikipedia.org');
    expect(a?.getAttribute('target')).toBe('_blank');
    expect(a?.getAttribute('rel')).toBe('noopener noreferrer nofollow');
  });

  it('link nội bộ và neo không mở tab mới', () => {
    const c = renderMd('[a](/s/triet) [b](#muc-1)');
    const links = c.querySelectorAll('a');
    expect(links[0]?.getAttribute('href')).toBe('/s/triet');
    expect(links[1]?.getAttribute('href')).toBe('#muc-1');
    for (const a of links) expect(a.hasAttribute('target')).toBe(false);
  });

  it('mailto giữ nguyên', () => {
    const a = renderMd('[thư](mailto:a@b.vn)').querySelector('a');
    expect(a?.getAttribute('href')).toBe('mailto:a@b.vn');
  });

  it('title thành data-tooltip, không dùng thuộc tính title', () => {
    const a = renderMd('[x](https://a.vn "Gợi ý")').querySelector('a');
    expect(a?.getAttribute('data-tooltip')).toBe('Gợi ý');
    expect(a?.hasAttribute('title')).toBe(false);
  });

  it('autolink literal của GFM', () => {
    const a = renderMd('Xem www.example.com nhé').querySelector('a');
    expect(a?.getAttribute('href')).toBe('http://www.example.com');
  });
});

describe('Markdown: ảnh', () => {
  it('asset: đổi qua resolveAsset, có lazy và max-w-full', () => {
    const c = renderMd('![Hình 1](asset:so-do-khoi.png)', (name) =>
      name === 'so-do-khoi.png' ? 'https://cdn.example/signed/so-do-khoi.png' : undefined,
    );
    const img = c.querySelector('img');
    expect(img?.getAttribute('src')).toBe('https://cdn.example/signed/so-do-khoi.png');
    expect(img?.getAttribute('alt')).toBe('Hình 1');
    expect(img?.getAttribute('loading')).toBe('lazy');
    expect(img?.className).toContain('max-w-full');
  });

  it('tên asset có dấu được giải mã', () => {
    const seen: string[] = [];
    renderMd('![x](<asset:sơ đồ.png>)', (name) => {
      seen.push(name);
      return undefined;
    });
    expect(seen).toEqual(['sơ đồ.png']);
  });

  it('asset chưa có thì không render gì', () => {
    const c = renderMd('![x](asset:thieu.png)', () => undefined);
    expect(c.querySelector('img')).toBeNull();
  });

  it('asset khi không truyền resolveAsset thì không render', () => {
    expect(renderMd('![x](asset:a.png)').querySelector('img')).toBeNull();
  });

  it('ảnh https ở máy chủ ngoài thành liên kết mở tab mới (CSP img-src chặn ảnh ngoài)', () => {
    const c = renderMd('![x](https://a.vn/b.png)');
    expect(c.querySelector('img')).toBeNull();
    const a = c.querySelector('a[data-external-image]');
    expect(a?.getAttribute('href')).toBe('https://a.vn/b.png');
    expect(a?.getAttribute('target')).toBe('_blank');
    expect(a?.getAttribute('rel')).toContain('noopener');
    expect(a?.textContent).toContain('Ảnh ngoài: x');
  });

  it('ảnh từ Worker file (nguồn CSP cho phép) vẫn là <img>', () => {
    const img = renderMd(`![x](${FILES_IMAGE_ORIGIN}/public/covers/a.png)`).querySelector('img');
    expect(img?.getAttribute('src')).toBe(`${FILES_IMAGE_ORIGIN}/public/covers/a.png`);
  });

  it('ảnh đường dẫn tương đối không bắt đầu bằng / bị bỏ', () => {
    expect(renderMd('![x](b.png)').querySelector('img')).toBeNull();
  });
});

describe('Markdown gọn (quiz, batch E): ảnh asset: và Mermaid', () => {
  function compact(md: string, opts: { diagrams?: boolean; provider?: boolean } = {}) {
    const el = (
      <Markdown compact diagrams={opts.diagrams}>
        {md}
      </Markdown>
    );
    return render(
      opts.provider ? (
        <MarkdownAssetsProvider
          resolve={(name) => (name === 'co.png' ? 'https://cdn.example/co.png' : undefined)}
        >
          {el}
        </MarkdownAssetsProvider>
      ) : (
        el
      ),
    ).container;
  }

  it('có provider: ảnh có URL thành <img>, ảnh thiếu thành khung giữ chỗ', () => {
    const c = compact('![Hình](asset:co.png) và ![Sơ đồ](asset:thieu.png)', { provider: true });
    expect(c.querySelector('img')?.getAttribute('src')).toBe('https://cdn.example/co.png');
    const ph = c.querySelector('[data-asset-missing]');
    expect(ph?.getAttribute('role')).toBe('img');
    expect(ph?.getAttribute('aria-label')).toBe('Thiếu ảnh “thieu.png”');
    expect(ph?.textContent).toContain('Sơ đồ');
  });

  it('provider đang tải: khung giữ chỗ báo "đang tải"', () => {
    const c = render(
      <MarkdownAssetsProvider resolve={() => undefined} pending>
        <Markdown compact>{'![x](asset:a.png)'}</Markdown>
      </MarkdownAssetsProvider>,
    ).container;
    const ph = c.querySelector('[data-asset-missing]');
    expect(ph?.getAttribute('aria-label')).toBe('Đang tải ảnh “a.png”');
  });

  it('không provider, không resolveAsset: ảnh asset: bị bỏ, không khung giữ chỗ', () => {
    const c = compact('Trước ![x](asset:a.png) sau');
    expect(c.querySelector('img')).toBeNull();
    expect(c.querySelector('[data-asset-missing]')).toBeNull();
    expect(c.textContent).toContain('Trước');
  });

  it('compact + resolveAsset (prop) cũng tính là có nguồn URL', () => {
    const c = render(
      <Markdown compact resolveAsset={() => undefined}>
        {'![x](asset:a.png)'}
      </Markdown>,
    ).container;
    expect(c.querySelector('[data-asset-missing]')).not.toBeNull();
  });

  it('compact không diagrams: ```mermaid vẫn là khối code', () => {
    const c = compact('```mermaid\nflowchart TD\nA-->B\n```');
    expect(c.querySelector('pre code')?.className).toBe('language-mermaid');
    expect(c.querySelector('figure[data-mermaid]')).toBeNull();
  });

  it('compact + diagrams: ```mermaid vẽ thành SVG đã lọc', async () => {
    const c = compact('```mermaid\nflowchart TD\n  A[Đầu vào] --> B[Kết quả]\n```', {
      diagrams: true,
    });
    await waitFor(() => expect(c.querySelector('figure[data-mermaid] svg')).not.toBeNull(), {
      timeout: 15_000,
    });
    expect(c.querySelector('figure[data-mermaid] svg')?.textContent).toContain('Đầu vào');
    expect(c.querySelector('pre')).toBeNull();
  });
});

describe('Markdown: GFM', () => {
  it('bảng nằm trong khung cuộn ngang', () => {
    const c = renderMd('| A | B |\n| --- | --- |\n| 1 | 2 |');
    const table = c.querySelector('table');
    expect(table).not.toBeNull();
    expect(table?.parentElement?.className).toContain('overflow-x-auto');
    expect(c.querySelectorAll('th')).toHaveLength(2);
    expect(c.querySelectorAll('td')).toHaveLength(2);
  });

  it('danh sách việc có ô tích', () => {
    const c = renderMd('- [x] Xong\n- [ ] Chưa');
    const boxes = c.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    expect(boxes).toHaveLength(2);
    expect(boxes[0]?.checked).toBe(true);
    expect(boxes[1]?.checked).toBe(false);
    expect(boxes[0]?.disabled).toBe(true);
  });

  it('gạch ngang và code fence', () => {
    const c = renderMd('~~cũ~~\n\n```ts\nconst a = 1;\n```');
    expect(c.querySelector('del')?.textContent).toBe('cũ');
    expect(c.querySelector('pre code')?.className).toBe('language-ts');
  });

  it('compact đổi bộ class khoảng cách, giữ className truyền vào', () => {
    const { container } = render(
      <Markdown compact className="extra">
        a
      </Markdown>,
    );
    const root = container.firstElementChild;
    expect(root?.className).toContain('[&>*+*]:mt-2');
    expect(root?.className).not.toContain('[&>*+*]:mt-4');
    expect(root?.className).toContain('extra');
  });
});

// KaTeX và Shiki là chunk lười: Markdown suspend tới khi KaTeX tải xong, Shiki tô sau khi mount.
async function renderLazy(md: string): Promise<HTMLElement> {
  const { container } = await act(async () =>
    render(
      <Suspense fallback={<p data-testid="loading">…</p>}>
        <Markdown>{md}</Markdown>
      </Suspense>,
    ),
  );
  await waitFor(() => expect(container.querySelector('[data-testid="loading"]')).toBeNull(), {
    timeout: 10_000,
  });
  return container;
}

// Lần import đầu của KaTeX/Shiki trong Vitest mất vài giây (biến đổi module), làm nóng trước để
// từng test không vượt timeout mặc định.
beforeAll(async () => {
  await Promise.all([
    import('./markdown/math'),
    import('./markdown/highlighter').then((m) => m.loadLanguage('typescript')),
  ]);
}, 60_000);

describe('Markdown: công thức (KaTeX)', () => {
  it('$x^2$ thành markup KaTeX inline, giữ chữ xung quanh', async () => {
    const c = await renderLazy('Diện tích $x^2$ mét vuông');
    const katex = c.querySelector('p .katex');
    expect(katex).not.toBeNull();
    expect(katex?.querySelector('annotation')?.textContent).toBe('x^2');
    expect(c.querySelector('code')).toBeNull();
    expect(c.textContent).toContain('Diện tích');
  });

  it('$$…$$ và ```math thành công thức khối', async () => {
    const c = await renderLazy('$$\n\\frac{a}{b}\n$$\n\n```math\nE = mc^2\n```');
    expect(c.querySelectorAll('.katex-display')).toHaveLength(2);
    expect(c.querySelector('pre')).toBeNull();
  });

  it('$$…$$ một dòng đứng riêng thành đoạn là công thức khối; lẫn trong câu thì vẫn trong dòng', async () => {
    // Dạng ví dụ SVLF (07 §2) và prompt mẫu bài học dùng (bắt được ở e2e P4-33).
    const c = await renderLazy('$$N = \\sum_{i=0}^{n} i$$\n\nCâu có $$a+b$$ ở giữa và $c$.');
    const display = c.querySelectorAll('.katex-display');
    expect(display).toHaveLength(1);
    expect(display[0]?.querySelector('annotation')?.textContent).toBe('N = \\sum_{i=0}^{n} i');
    expect(c.querySelectorAll('.katex')).toHaveLength(3);
  });

  it('TeX sai không làm vỡ trang, hiện lỗi bằng token danger và data-tooltip', async () => {
    const c = await renderLazy('Trước $\\frac{1}{$ sau');
    const error = c.querySelector('.katex-error');
    expect(error).not.toBeNull();
    expect(error?.getAttribute('style')).toContain('var(--danger)');
    expect(error?.hasAttribute('title')).toBe(false);
    expect(error?.getAttribute('data-tooltip')).toBeTruthy();
    expect(c.textContent).toContain('sau');
  });

  it('HTML và lệnh nguy hiểm trong công thức bị vô hiệu', async () => {
    const c = await renderLazy(
      '$<script>alert(1)</script>$ và $\\href{javascript:alert(1)}{x}$ và ' +
        '$\\url{javascript:alert(2)}$ và $<img src=x onerror=alert(3)>$\n\n' +
        '$$\n</div><script>alert(4)</script>\n$$',
    );
    expect(findUnsafe(c)).toEqual([]);
    expect(c.querySelector('a, img')).toBeNull();
    expect(c.querySelector('.katex')).not.toBeNull();
  });

  it('công thức dài hợp lệ (nhiều lệnh dựng sẵn) không bị chặn vì quá nhiều lần mở macro', async () => {
    const long = Array.from({ length: 30 }, () => 'a_i \\le b_i \\dots \\iff \\neq').join(' + ');
    const c = await renderLazy(`$$\n${long}\n$$`);
    expect(c.querySelector('.katex-display')).not.toBeNull();
    expect(c.querySelector('.katex-error')).toBeNull();
  });

  it('$ trong khối code rào kín không kéo KaTeX, render đồng bộ không suspend', () => {
    const c = renderMd('```bash\necho $HOME $PATH\n```\n\n~~~\nlet s = `${a}${b}`;\n~~~');
    expect(c.querySelectorAll('pre')).toHaveLength(2);
    expect(c.textContent).toContain('echo $HOME $PATH');
  });

  it('một dấu $ đơn lẻ không bị coi là công thức', () => {
    const c = renderMd('Giá 50$ một cuốn');
    expect(c.querySelector('.katex, code')).toBeNull();
    expect(c.textContent).toBe('Giá 50$ một cuốn');
  });
});

describe('Markdown: tô màu code (Shiki)', () => {
  it('khối có ngôn ngữ được tô bằng biến --shiki-light/--shiki-dark, chữ giữ nguyên', async () => {
    const source = 'const a: number = 1;\nconsole.log(a);';
    const c = await renderLazy('```ts\n' + source + '\n```');
    await waitFor(() => expect(c.querySelector('pre.sv-shiki')).not.toBeNull(), {
      timeout: 10_000,
    });
    const code = c.querySelector('pre.sv-shiki code');
    expect(code?.className).toBe('language-ts');
    expect(code?.textContent).toBe(source);
    const styled = code?.querySelector('span[style]');
    expect(styled?.getAttribute('style')).toContain('--shiki-light');
    expect(styled?.getAttribute('style')).toContain('--shiki-dark');
  });

  it('script trong khối code chỉ là chữ', async () => {
    const c = await renderLazy(
      '```html\n<script>alert(1)</script>\n<img src=x onerror="alert(2)">\n```',
    );
    await waitFor(() => expect(c.querySelector('pre.sv-shiki')).not.toBeNull(), {
      timeout: 10_000,
    });
    expect(findUnsafe(c)).toEqual([]);
    expect(c.querySelector('img')).toBeNull();
    expect(c.querySelector('pre code')?.textContent).toContain('<script>alert(1)</script>');
  });

  it('ngôn ngữ lạ giữ <pre><code> gốc, không tô', async () => {
    const c = await renderLazy('```brainfuck\n++[>+<-]\n```');
    // Cho Shiki (nếu có gì kích hoạt) thời gian chạy rồi mới kiểm.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(c.querySelector('pre.sv-shiki')).toBeNull();
    const code = c.querySelector('pre code');
    expect(code?.className).toBe('language-brainfuck');
    expect(code?.textContent).toBe('++[>+<-]\n');
  });

  it('code inline và khối không ngôn ngữ không đổi', () => {
    const c = renderMd('Dùng `npm ci`\n\n```\nplain\n```');
    expect(c.querySelector('p code')?.textContent).toBe('npm ci');
    expect(c.querySelector('pre code')?.hasAttribute('class')).toBe(false);
    expect(c.querySelector('.sv-shiki')).toBeNull();
  });
});

describe('mayContainMath', () => {
  it.each<[string, string, boolean]>([
    ['không có $', 'chữ thường', false],
    ['một $', 'giá 5$', false],
    ['inline', 'a $x$ b', true],
    ['báo thừa với giá tiền', 'giá $5 và $10', true],
    ['fence math không có $', '```math\nE = mc^2\n```', true],
    ['fence ~~~ math', '~~~math\nE\n~~~', true],
    ['$ chỉ trong fence kín', '```sh\necho $A $B\n```', false],
    ['$ trong fence ~~~ kín', '~~~\n$A $B\n~~~', false],
    ['fence CRLF', '```sh\r\necho $A $B\r\n```\r\n', false],
    ['công thức sau fence', '```sh\necho $A\n```\n\n$x$', true],
    ['một $ trong fence, một ngoài', '```sh\necho $A\n```\n\ngiá 5$', false],
    ['fence chưa đóng vẫn đếm', '```sh\necho $A $B', true],
    ['fence đóng ngắn hơn không đóng', '````\n$A\n```\n$B', true],
    ['fence thụt 4 dấu cách không phải fence', '    ```\n    $A $B\n    ```', true],
    ['``` có backtick trong info là code inline', '```a`$x$`', true],
    ['``` bị escape không phải fence', '\\```\n$x$\n```', true],
  ])('%s', (_name, md, expected) => {
    expect(mayContainMath(md)).toBe(expected);
  });
});
