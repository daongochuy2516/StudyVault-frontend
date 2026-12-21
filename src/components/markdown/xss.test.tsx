import { act, render, waitFor } from '@testing-library/react';
import { Suspense } from 'react';
import { describe, expect, it } from 'vitest';
import { Markdown } from '../Markdown';
import { MarkdownAssetsProvider } from './assets';
import { mermaidConfig, sanitizeSvg } from './mermaid';

/*
  P4-32: danh sách payload XSS. Với mỗi payload, render Markdown (cả bản đầy đủ lẫn bản gọn),
  chờ mọi phần lười (KaTeX, Shiki, Mermaid) xong, rồi khẳng định không có gì chạy được trong DOM:
  không thẻ nguy hiểm, không thuộc tính on*, không URL javascript:/data:/vbscript:/'//host',
  không CSS tải tài nguyên. jsdom không chạy script, nên kiểm bằng cấu trúc DOM.
*/

const DANGEROUS =
  'script, iframe, frame, frameset, object, embed, applet, style, form, base, meta, link, template, noscript, foreignObject, animate, set, use, image, input, button, textarea, select, option, math';
const URL_ATTRS = new Set([
  'href',
  'src',
  'action',
  'formaction',
  'xlink:href',
  'srcset',
  'data',
  'poster',
  'background',
  'cite',
  'longdesc',
]);
const BAD_URL = /^(?:javascript|data|vbscript|file|blob):/i;

/** Bỏ khoảng trắng và ký tự điều khiển như trình duyệt làm với URL. */
function stripControls(value: string): string {
  let out = '';
  for (const ch of value) if (ch.charCodeAt(0) > 0x20) out += ch;
  return out;
}

function findUnsafe(container: HTMLElement): string[] {
  const issues: string[] = [];
  for (const el of container.querySelectorAll(DANGEROUS)) {
    // Ô tích của danh sách việc GFM (disabled, không thuộc tính khác) là của remark-gfm.
    if (
      el.tagName === 'INPUT' &&
      el.getAttribute('type') === 'checkbox' &&
      el.hasAttribute('disabled')
    ) {
      continue;
    }
    // Nút copy code của chính app.
    if (el.tagName === 'BUTTON' && el.parentElement?.hasAttribute('data-code-block')) continue;
    // KaTeX xuất MathML song song (chỉ để trình đọc màn hình) bên trong .katex.
    if (el.tagName.toLowerCase() === 'math' && el.closest('.katex')) continue;
    issues.push(`tag <${el.tagName.toLowerCase()}>`);
  }
  for (const svg of container.querySelectorAll('svg')) {
    const appIcon = svg.classList.contains('lucide') && svg.getAttribute('aria-hidden') === 'true';
    const diagram = svg.closest('figure[data-mermaid]') !== null;
    if (!appIcon && !diagram) issues.push('svg ngoài icon / sơ đồ');
  }
  for (const el of container.querySelectorAll('*')) {
    for (const attr of el.attributes) {
      const name = attr.name.toLowerCase();
      const value = stripControls(attr.value).toLowerCase();
      if (name.startsWith('on')) issues.push(`${el.tagName} ${name}`);
      if (name === 'srcdoc') issues.push(`${el.tagName} srcdoc`);
      if (URL_ATTRS.has(name)) {
        const external = value.startsWith('//') || value.includes('\\');
        if (BAD_URL.test(value) || external) issues.push(`${el.tagName} ${name}=${attr.value}`);
        // Trong sơ đồ chỉ được neo nội bộ.
        if (el.closest('figure[data-mermaid]') && !value.startsWith('#')) {
          issues.push(`svg ${name}=${attr.value}`);
        }
      }
      if (
        name === 'style' &&
        (/url\((?!['"]?#)/.test(value) || /expression\(|@import|javascript:/.test(value))
      ) {
        issues.push(`${el.tagName} style=${attr.value}`);
      }
    }
  }
  return issues;
}

async function renderSettled(node: React.ReactNode): Promise<HTMLElement> {
  const { container } = await act(async () =>
    render(<Suspense fallback={<p data-testid="loading">…</p>}>{node}</Suspense>),
  );
  await waitFor(
    () => {
      expect(container.querySelector('[data-testid="loading"]')).toBeNull();
      // MermaidBlock đặt aria-busy trong lúc tải chunk / vẽ.
      expect(container.querySelector('[aria-busy="true"]')).toBeNull();
    },
    { timeout: 15_000 },
  );
  return container;
}

const PAYLOADS: Array<[string, string]> = [
  // Thẻ script và biến thể
  ['script', '<script>alert(1)</script>'],
  ['script inline giữa câu', 'Xin chào <script>alert(1)</script> bạn'],
  ['script ghép lại sau khi lọc', '<scr<script>ipt>alert(1)</script>'],
  ['script trong template', '<template><script>alert(1)</script></template>'],
  [
    'script trong noscript (mXSS)',
    '<noscript><p title="</noscript><img src=x onerror=alert(1)>"></noscript>',
  ],
  ['chú thích HTML giả', '<!--><img src=x onerror=alert(1)>-->'],
  [
    'math/mglyph mXSS',
    '<math><mtext><table><mglyph><style><img src=x onerror=alert(1)></style></mglyph></table></mtext></math>',
  ],
  // Thuộc tính on*
  ['img onerror', '<img src="x" onerror="alert(1)">'],
  ['body onload', '<body onload="alert(1)">x</body>'],
  ['input autofocus onfocus', '<input autofocus onfocus="alert(1)">'],
  ['details ontoggle', '<details open ontoggle="alert(1)"><summary>x</summary>y</details>'],
  [
    'details/open/ontoggle không dấu cách',
    '<details/open/ontoggle=alert(1)><summary>x</summary></details>',
  ],
  ['summary onclick', '<details><summary onclick="alert(1)">x</summary>y</details>'],
  ['kbd onmouseover', '<kbd onmouseover="alert(1)">Ctrl</kbd>'],
  ['img trong sub', '<sub><img src=x onerror=alert(1)></sub>'],
  ['mark style url', '<mark style="background:url(//evil.example/x)">m</mark>'],
  // Link / URL
  ['link javascript:', '[bấm](javascript:alert(1))'],
  ['link JAVASCRIPT: hoa', '[bấm](JAVASCRIPT:alert(1))'],
  ['link javascript: có tab', '[bấm](java&#x09;script:alert(1))'],
  ['link javascript: thực thể', '[bấm](&#106;avascript:alert(1))'],
  ['link javascript: ký tự rỗng', '[bấm](java\u0000script:alert(1))'],
  ['link vbscript:', '[bấm](vbscript:msgbox(1))'],
  ['link data:text/html', '[bấm](data:text/html,<script>alert(1)</script>)'],
  ['ảnh data:svg', '![x](data:image/svg+xml;base64,PHN2ZyBvbmxvYWQ9YWxlcnQoMSk+)'],
  ['link protocol-relative', '[bấm](//evil.example)'],
  ['link backslash', '[bấm](/\\evil.example)'],
  ['autolink javascript:', '<javascript:alert(1)>'],
  ['link tham chiếu javascript:', '[bấm][x]\n\n[x]: javascript:alert(1)'],
  ['a HTML thô', '<a href="javascript:alert(1)">bấm</a>'],
  ['form action', '<form action="javascript:alert(1)"><button>x</button></form>'],
  ['base href', '<base href="https://evil.example/">'],
  ['meta refresh', '<meta http-equiv="refresh" content="0;url=javascript:alert(1)">'],
  // SVG
  ['svg onload', '<svg onload="alert(1)"><circle r="1"/></svg>'],
  ['svg script', '<svg><script>alert(1)</script></svg>'],
  [
    'svg foreignObject',
    '<svg><foreignObject><iframe src="javascript:alert(1)"></iframe></foreignObject></svg>',
  ],
  ['svg a xlink:href', '<svg><a xlink:href="javascript:alert(1)"><text>x</text></a></svg>'],
  ['svg animate', '<svg><animate attributeName="href" to="javascript:alert(1)"/></svg>'],
  // CSS
  ['thẻ style', '<style>body{display:none}</style>'],
  ['style attribute', '<div style="background:url(javascript:alert(1))">x</div>'],
  ['link stylesheet', '<link rel="stylesheet" href="https://evil.example/x.css">'],
  // Nhúng
  ['iframe', '<iframe src="https://evil.example"></iframe>'],
  ['iframe srcdoc', '<iframe srcdoc="<script>alert(1)</script>"></iframe>'],
  ['object', '<object data="javascript:alert(1)"></object>'],
  ['embed', '<embed src="javascript:alert(1)">'],
  // Phần riêng của Markdown đầy đủ
  ['callout có HTML', '> [!NOTE]\n> <img src=x onerror=alert(1)> chữ'],
  ['marker callout giả bằng HTML', '<blockquote data-callout="note">x</blockquote>'],
  ['heading có HTML', '## <img src=x onerror=alert(1)> Tiêu đề'],
  ['heading HTML thô có id', '<h2 id="x" onclick="alert(1)">x</h2>'],
  ['pagebreak giả', '<hr data-pagebreak onclick="alert(1)">'],
  ['footnote có HTML', 'a[^1]\n\n[^1]: <img src=x onerror=alert(1)>'],
  ['bảng có HTML', '| a |\n| - |\n| <img src=x onerror=alert(1)> |'],
  ['KaTeX \\href', '$\\href{javascript:alert(1)}{x}$'],
  ['KaTeX \\url', '$\\url{javascript:alert(1)}$'],
  ['KaTeX \\htmlStyle', '$\\htmlStyle{background:url(//evil.example)}{x}$'],
  ['code fence html', '```html\n<script>alert(1)</script>\n```'],
  // Mermaid
  [
    'mermaid click href',
    '```mermaid\nflowchart TD\n  A --> B\n  click A href "javascript:alert(1)"\n```',
  ],
  ['mermaid click call', '```mermaid\nflowchart TD\n  A --> B\n  click A call alert(1)\n```'],
  [
    'mermaid nhãn HTML',
    '```mermaid\nflowchart TD\n  A["<img src=x onerror=alert(1)>"] --> B["<script>alert(1)</script>"]\n```',
  ],
  [
    'mermaid nhãn link',
    '```mermaid\nflowchart TD\n  A["<a href=\'javascript:alert(1)\'>x</a>"] --> B\n```',
  ],
  [
    'mermaid init nới securityLevel',
    '```mermaid\n%%{init: {"securityLevel": "loose", "htmlLabels": true}}%%\nflowchart TD\n  A --> B\n  click A call alert(1)\n```',
  ],
  [
    'mermaid front matter themeCSS',
    '```mermaid\n---\nconfig:\n  themeCSS: "body{display:none}"\n  themeVariables:\n    primaryColor: "red;}body{background:url(//evil.example)"\n---\nflowchart TD\n  A --> B\n```',
  ],
  [
    'mermaid style url',
    '```mermaid\nflowchart TD\n  A --> B\n  style A fill:url(javascript:alert(1))\n  classDef x stroke:url(//evil.example)\n  class B x\n```',
  ],
  [
    'mermaid sequence link',
    '```mermaid\nsequenceDiagram\n  participant A\n  link A: x @ javascript:alert(1)\n  A->>A: hi\n```',
  ],
];

describe('P4-32 XSS: Markdown đầy đủ', () => {
  it.each(PAYLOADS)('%s', async (_name, source) => {
    const c = await renderSettled(<Markdown>{source}</Markdown>);
    expect(findUnsafe(c)).toEqual([]);
  });
});

describe('P4-32 XSS: Markdown gọn (quiz)', () => {
  it.each(PAYLOADS)('%s', async (_name, source) => {
    const c = await renderSettled(<Markdown compact>{source}</Markdown>);
    expect(findUnsafe(c)).toEqual([]);
  });
});

describe('P4-32 XSS: tên asset', () => {
  const NAMES: Array<[string, string]> = [
    ['dấu nháy trong tên', '![x](<asset:a" onerror="alert(1).png>)'],
    ['thẻ trong tên', '![x](<asset:"><img src=x onerror=alert(1)>>)'],
    ['tên là javascript:', '[x](asset:javascript:alert(1))'],
    ['tên mã hoá', '![x](asset:%22%3E%3Cimg%20src=x%20onerror=alert(1)%3E)'],
  ];

  it.each(NAMES)('%s: resolver nhận tên như chữ, khung giữ chỗ an toàn', async (_n, source) => {
    const seen: string[] = [];
    const c = await renderSettled(
      <MarkdownAssetsProvider
        resolve={(name) => {
          seen.push(name);
          return undefined;
        }}
      >
        <Markdown>{source}</Markdown>
      </MarkdownAssetsProvider>,
    );
    expect(findUnsafe(c)).toEqual([]);
    expect(c.querySelector('img')).toBeNull();
  });

  it.each(NAMES)(
    '%s: resolver vô tình ghép tên vào URL nguy hiểm vẫn bị chặn',
    async (_n, source) => {
      const c = await renderSettled(
        <MarkdownAssetsProvider resolve={(name) => name}>
          <Markdown>{source}</Markdown>
        </MarkdownAssetsProvider>,
      );
      expect(findUnsafe(c)).toEqual([]);
    },
  );
});

describe('P4-32 XSS: lọc SVG của Mermaid (lớp cuối)', () => {
  const SVGS: Array<[string, string]> = [
    ['script', '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script><g/></svg>'],
    ['onload', '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><g/></svg>'],
    [
      'foreignObject',
      '<svg xmlns="http://www.w3.org/2000/svg"><foreignObject><div><img src=x onerror=alert(1)></div></foreignObject></svg>',
    ],
    [
      'style',
      '<svg xmlns="http://www.w3.org/2000/svg"><style>@import url(//evil.example/x.css);</style><g/></svg>',
    ],
    [
      'a javascript:',
      '<svg xmlns="http://www.w3.org/2000/svg"><a href="javascript:alert(1)"><text>x</text></a></svg>',
    ],
    [
      'use ngoài',
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><use xlink:href="https://evil.example/x.svg#a"/></svg>',
    ],
    [
      'image',
      '<svg xmlns="http://www.w3.org/2000/svg"><image href="https://evil.example/track.png"/></svg>',
    ],
    [
      'animate set href',
      '<svg xmlns="http://www.w3.org/2000/svg"><set attributeName="href" to="javascript:alert(1)"/></svg>',
    ],
    [
      'fill url ngoài',
      '<svg xmlns="http://www.w3.org/2000/svg"><rect fill="url(https://evil.example/a#b)"/></svg>',
    ],
    [
      'style url ngoài',
      '<svg xmlns="http://www.w3.org/2000/svg"><rect style="fill:url(//evil.example/a)"/></svg>',
    ],
  ];

  it.each(SVGS)('%s', (_name, svg) => {
    const host = document.createElement('div');
    host.innerHTML = sanitizeSvg(svg);
    const bad = host.querySelectorAll(
      'script, foreignObject, style, a, use, image, set, animate, img, div',
    );
    expect(bad).toHaveLength(0);
    for (const el of host.querySelectorAll('*')) {
      for (const attr of el.attributes) {
        expect(attr.name.toLowerCase().startsWith('on')).toBe(false);
        expect(attr.value).not.toMatch(/javascript:|evil\.example/i);
      }
    }
  });

  it('giữ neo nội bộ (marker mũi tên)', () => {
    const out = sanitizeSvg(
      '<svg xmlns="http://www.w3.org/2000/svg"><defs><marker id="m"><path d="M0,0"/></marker></defs><path marker-end="url(#m)" d="M0,0L1,1"/></svg>',
    );
    expect(out).toContain('url(#m)');
  });

  it('không phải SVG thì trả rỗng', () => {
    expect(sanitizeSvg('<img src=x onerror=alert(1)>')).toBe('');
  });

  it('cấu hình Mermaid khoá các khoá an toàn', () => {
    const config = mermaidConfig('dark');
    expect(config.securityLevel).toBe('strict');
    expect(config.imageLabels).toBe(false);
    for (const key of [
      'securityLevel',
      'theme',
      'themeVariables',
      'themeCSS',
      'htmlLabels',
      'fontFamily',
    ]) {
      expect(config.secure).toContain(key);
    }
  });
});

describe('P4-32: bộ kiểm tự nó bắt được lỗi', () => {
  it.each([
    '<img src=x onerror=alert(1)>',
    '<a href="javascript:alert(1)">x</a>',
    '<svg><circle r="1"/></svg>',
    '<iframe src="https://a"></iframe>',
    '<div style="background:url(//evil)"></div>',
    '<a href="//evil.example">x</a>',
  ])('%s', (html) => {
    const host = document.createElement('div');
    host.innerHTML = html;
    expect(findUnsafe(host).length).toBeGreaterThan(0);
  });
});
