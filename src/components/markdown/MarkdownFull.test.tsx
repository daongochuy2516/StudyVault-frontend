import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { Suspense } from 'react';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { listHeadings } from '../../formats/svlf';
import { Markdown, markdownIdPrefix, preloadMarkdownChunks } from '../Markdown';
import { extractAssetRefs, MarkdownAssetsProvider } from './assets';
import { filterRawHtml } from './rehype';

function md(source: string, compact = false, headingIds = false) {
  return render(
    <Markdown compact={compact} headingIds={headingIds}>
      {source}
    </Markdown>,
  ).container;
}

// rehype-raw và KaTeX là chunk riêng: tải trước để render đầu không suspend.
beforeAll(async () => {
  await preloadMarkdownChunks();
});

describe('Markdown đầy đủ: callout GFM', () => {
  it.each([
    ['NOTE', 'note', 'Ghi chú'],
    ['TIP', 'tip', 'Mẹo'],
    ['IMPORTANT', 'important', 'Quan trọng'],
    ['WARNING', 'warning', 'Cảnh báo'],
    ['CAUTION', 'caution', 'Thận trọng'],
  ])('[!%s] thành callout', (marker, type, title) => {
    const c = md(`> [!${marker}]\n> Chia liên tiếp cho 2.`);
    const aside = c.querySelector(`aside[data-callout="${type}"]`);
    expect(aside).not.toBeNull();
    expect(aside?.getAttribute('aria-label')).toBe(title);
    expect(aside?.textContent).toContain(title);
    expect(aside?.textContent).toContain('Chia liên tiếp cho 2.');
    expect(aside?.textContent).not.toContain('[!');
    expect(aside?.querySelector('svg.lucide')).not.toBeNull();
    expect(c.querySelector('blockquote')).toBeNull();
  });

  it('marker chữ thường, có đoạn thứ hai', () => {
    const c = md('> [!tip]\n>\n> Đoạn một.\n>\n> Đoạn hai.');
    const aside = c.querySelector('aside[data-callout="tip"]');
    expect(aside?.querySelectorAll('p')).toHaveLength(3);
  });

  it('marker không ở dòng đầu thì vẫn là trích dẫn', () => {
    const c = md('> Xem [!NOTE] ở giữa câu');
    expect(c.querySelector('aside')).toBeNull();
    expect(c.querySelector('blockquote')?.textContent).toContain('[!NOTE]');
  });

  it('loại lạ không thành callout', () => {
    expect(md('> [!DANGER]\n> x').querySelector('aside')).toBeNull();
  });

  it('compact giữ nguyên trích dẫn như Phase 2', () => {
    const c = md('> [!NOTE]\n> x', true);
    expect(c.querySelector('aside')).toBeNull();
    expect(c.querySelector('blockquote')).not.toBeNull();
  });
});

describe('Markdown đầy đủ: HTML trong danh sách cho phép', () => {
  it('details/summary gập được, nội dung Markdown bên trong vẫn render', () => {
    const c = md(
      '<details>\n<summary>Xem đáp án gợi ý</summary>\n\nĐáp án là **15** khi n = 5.\n\n</details>',
    );
    const details = c.querySelector('details');
    expect(details).not.toBeNull();
    expect(details?.hasAttribute('open')).toBe(false);
    expect(details?.querySelector('summary')?.textContent).toBe('Xem đáp án gợi ý');
    expect(details?.querySelector('strong')?.textContent).toBe('15');
  });

  it('details open giữ open, bỏ thuộc tính khác', () => {
    const c = md(
      '<details open class="x" ontoggle="alert(1)" id="y">\n<summary>S</summary>\n\nA\n\n</details>',
    );
    const details = c.querySelector('details');
    expect(details?.hasAttribute('open')).toBe(true);
    expect(details?.attributes).toHaveLength(1);
  });

  it('kbd, sub, sup, mark, br inline', () => {
    const c = md(
      'Nhấn <kbd>Ctrl</kbd> + <kbd>K</kbd>, H<sub>2</sub>O, x<sup>2</sup>, <mark>chú ý</mark><br>dòng mới',
    );
    expect(c.querySelectorAll('kbd')).toHaveLength(2);
    expect(c.querySelector('sub')?.textContent).toBe('2');
    expect(c.querySelector('sup')?.textContent).toBe('2');
    expect(c.querySelector('mark')?.textContent).toBe('chú ý');
    expect(c.querySelector('br')).not.toBeNull();
  });

  it('thẻ ngoài danh sách bị bỏ, chữ giữ lại', () => {
    const c = md('Một <b>đậm</b> <span style="color:red">đỏ</span> <u>gạch</u>');
    expect(c.querySelector('b, span[style], u')).toBeNull();
    expect(c.textContent).toBe('Một đậm đỏ gạch');
  });

  it('compact: HTML thô vẫn bị bỏ hẳn như Phase 2', () => {
    const c = md('<kbd>Ctrl</kbd>\n\n<details><summary>S</summary>x</details>', true);
    expect(c.querySelector('kbd, details, summary')).toBeNull();
  });
});

describe('filterRawHtml', () => {
  it.each([
    ['<details open ontoggle="x()">', '<details open>'],
    ['<SUMMARY class=a>S</SUMMARY>', '<summary>S</summary>'],
    ['<br/>', '<br>'],
    ['<b onclick="x">đậm</b>', 'đậm'],
    ['<script>alert(1)</script>sau', 'sau'],
    ['<style>body{}</style>', ''],
    ['<scr<script>ipt>alert(1)</script>', '&lt;scr'],
    ['<iframe src="https://x"></iframe>chữ', 'chữ'],
    ['<!-- ghi chú -->a', 'a'],
    ['<!DOCTYPE html><?xml x?>a', 'a'],
    ['a < b > c', 'a &lt; b &gt; c'],
    ['<img src=x onerror=alert(1)>', ''],
    ['<a href="javascript:alert(1)">bấm</a>', 'bấm'],
    ['<details title="a>b">x</details>', '<details>x</details>'],
    ['<svg><script>alert(1)</script></svg>ok', 'ok'],
    ['&lt;script&gt;', '&lt;script&gt;'],
  ])('%s → %s', (input, expected) => {
    expect(filterRawHtml(input)).toBe(expected);
  });
});

describe('Markdown đầy đủ: heading', () => {
  const ids = (c: HTMLElement) =>
    [...c.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((h) => h.id);

  it('id h-<slug> không dấu, chống trùng như svlf (-1), có neo', () => {
    const c = md(
      '## Câu 1. Đổi hệ cơ số\n\n## Câu 1. Đổi hệ cơ số\n\n### Lưu đồ `for`',
      false,
      true,
    );
    expect(ids(c)).toEqual(['h-cau-1-doi-he-co-so', 'h-cau-1-doi-he-co-so-1', 'h-luu-do-for']);
    const anchor = c.querySelector('h2 a[data-heading-anchor]');
    expect(anchor?.getAttribute('href')).toBe('#h-cau-1-doi-he-co-so');
    expect(anchor?.getAttribute('aria-label')).toBe('Liên kết tới mục “Câu 1. Đổi hệ cơ số”');
  });

  it('id khớp slug mục lục của svlf (ảnh giữ alt, thực thể, setext, trùng, heading trong trích dẫn)', () => {
    const source = [
      '# Giới thiệu',
      '',
      '## Giới thiệu',
      '',
      '## ![logo](https://x.example/a.png) Intro &amp; more',
      '',
      'Tiêu đề setext',
      '--------------',
      '',
      '> ## Giới thiệu',
      '',
      '## Giới thiệu',
      '',
      '```md',
      '## Không phải heading',
      '```',
      '',
      '### <kbd>Ctrl</kbd> + **F**',
      '',
      '## !!!',
    ].join('\n');
    const c = md(source, false, true);
    const rendered = ids(c);
    const fromSvlf = listHeadings(source).map((h) => `h-${h.slug}`);
    // Mọi heading svlf thấy đều có đúng id đó trong bài (theo thứ tự).
    expect(rendered.filter((id) => fromSvlf.includes(id))).toEqual(fromSvlf);
    expect(fromSvlf).toContain('h-logo-intro-more');
    expect(fromSvlf).toContain('h-gioi-thieu-2');
    // Heading trong trích dẫn (svlf không thấy) vẫn có id riêng, không trùng.
    expect(new Set(rendered).size).toBe(rendered.length);
    expect(rendered).toHaveLength(fromSvlf.length + 1);
  });

  it('heading "Turnstile" / "root" không che biến toàn cục trên window', () => {
    md('# Turnstile\n\n## root', false, true);
    expect(document.getElementById('turnstile')).toBeNull();
    expect(document.getElementById('root')).toBeNull();
    expect(document.getElementById('h-turnstile')).not.toBeNull();
    expect((window as unknown as Record<string, unknown>).turnstile).toBeUndefined();
  });

  it('heading có công thức dùng mã TeX cho slug', async () => {
    const { container } = await act(async () =>
      render(
        <Suspense fallback={null}>
          <Markdown headingIds>{'## Hàm $x^2$'}</Markdown>
        </Suspense>,
      ),
    );
    await waitFor(() => expect(container.querySelector('h2 .katex')).not.toBeNull(), {
      timeout: 10_000,
    });
    expect(container.querySelector('h2')?.id).toBe('h-ham-x-2');
  });

  it('không bật headingIds (mô tả không gian, ghi chú link) thì không gắn id / neo', () => {
    const c = md('# Turnstile\n\n## Tiêu đề');
    expect(ids(c)).toEqual(['', '']);
    expect(c.querySelector('a[data-heading-anchor]')).toBeNull();
  });

  it('nhãn "Chú thích" do remark sinh không có neo', () => {
    const c = md('A[^1]\n\n[^1]: Ghi chú.', false, true);
    const label = c.querySelector('.footnotes h2');
    expect(label?.id.startsWith('h-')).toBe(false);
    expect(label?.querySelector('a[data-heading-anchor]')).toBeNull();
  });

  it('compact không gắn id', () => {
    const c = md('## Tiêu đề', true, true);
    expect(c.querySelector('h2')?.id).toBe('');
    expect(c.querySelector('a[data-heading-anchor]')).toBeNull();
  });
});

describe('Markdown đầy đủ: copy code', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Reflect.deleteProperty(navigator, 'clipboard');
  });

  it('bấm copy ghi code vào clipboard và báo qua vùng live', async () => {
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const c = md('```c\nint a = 1;\n```');
    const button = screen.getByRole('button', { name: 'Copy code' });
    await act(async () => {
      fireEvent.click(button);
    });
    expect(writeText).toHaveBeenCalledWith('int a = 1;');
    expect(c.querySelector('[role="status"]')?.textContent).toBe('Đã copy');
    expect(screen.getByRole('button', { name: 'Đã copy' })).toBeInTheDocument();
  });

  it('không có clipboard API thì dùng execCommand', async () => {
    const exec = vi.fn<(command: string) => boolean>().mockReturnValue(true);
    Object.defineProperty(document, 'execCommand', { value: exec, configurable: true });
    md('```\nkhông ngôn ngữ\n```');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy code' }));
    });
    expect(exec).toHaveBeenCalledWith('copy');
  });

  it('copy hỏng thì báo hỏng', async () => {
    Object.defineProperty(document, 'execCommand', { value: () => false, configurable: true });
    const c = md('```\nx\n```');
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Copy code' }));
    });
    expect(c.querySelector('[role="status"]')?.textContent).toContain('Không copy được');
  });

  it('compact không có nút copy', () => {
    md('```c\nint a;\n```', true);
    expect(screen.queryByRole('button')).toBeNull();
  });
});

describe('Markdown đầy đủ: asset', () => {
  it('provider đổi asset sang URL', () => {
    const { container } = render(
      <MarkdownAssetsProvider
        resolve={(n) => (n === 'a.png' ? 'https://cdn.example/a.png' : undefined)}
      >
        <Markdown>{'![Hình](asset:a.png) [tải](asset:a.png)'}</Markdown>
      </MarkdownAssetsProvider>,
    );
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://cdn.example/a.png');
    expect(container.querySelector('a')?.getAttribute('href')).toBe('https://cdn.example/a.png');
  });

  it('chưa có URL: khung giữ chỗ có nhãn, không có <img>', () => {
    const { container } = render(
      <MarkdownAssetsProvider resolve={() => undefined}>
        <Markdown>{'![Sơ đồ](asset:so-do.png)'}</Markdown>
      </MarkdownAssetsProvider>,
    );
    expect(container.querySelector('img')).toBeNull();
    const ph = container.querySelector('[data-asset-missing]');
    expect(ph?.getAttribute('role')).toBe('img');
    expect(ph?.getAttribute('aria-label')).toBe('Thiếu ảnh “so-do.png”');
  });

  it('đang lấy URL theo lô: nhãn "đang tải"', () => {
    const { container } = render(
      <MarkdownAssetsProvider pending>
        <Markdown>{'![x](asset:a.png)'}</Markdown>
      </MarkdownAssetsProvider>,
    );
    expect(container.querySelector('[data-asset-missing]')?.getAttribute('aria-label')).toBe(
      'Đang tải ảnh “a.png”',
    );
  });

  it('resolver trả URL nguy hiểm thì coi như chưa có', () => {
    for (const bad of [
      'javascript:alert(1)',
      'data:image/svg+xml,<svg onload=alert(1)>',
      '//evil.example/a.png',
      ' java\nscript:x',
    ]) {
      const { container, unmount } = render(
        <MarkdownAssetsProvider resolve={() => bad}>
          <Markdown>{'![x](asset:a.png) [l](asset:a.png)'}</Markdown>
        </MarkdownAssetsProvider>,
      );
      expect(container.querySelector('img, a')).toBeNull();
      unmount();
    }
  });

  it('blob: (ảnh vừa dán trong trình soạn) được nhận', () => {
    const { container } = render(
      <MarkdownAssetsProvider resolve={() => 'blob:http://localhost/1234'}>
        <Markdown>{'![x](asset:a.png)'}</Markdown>
      </MarkdownAssetsProvider>,
    );
    expect(container.querySelector('img')?.getAttribute('src')).toBe('blob:http://localhost/1234');
  });

  it('prop resolveAsset thắng provider', () => {
    const { container } = render(
      <MarkdownAssetsProvider resolve={() => 'https://a.example/1.png'}>
        <Markdown resolveAsset={() => 'https://b.example/2.png'}>{'![x](asset:a.png)'}</Markdown>
      </MarkdownAssetsProvider>,
    );
    expect(container.querySelector('img')?.getAttribute('src')).toBe('https://b.example/2.png');
  });

  it('compact: asset thiếu thì không render gì (như Phase 2)', () => {
    expect(md('![x](asset:a.png)', true).querySelector('img, [data-asset-missing]')).toBeNull();
  });
});

describe('extractAssetRefs', () => {
  it('lấy mọi dạng tham chiếu, không trùng, bỏ code', () => {
    const source = [
      '![a](asset:so-do-khoi.png)',
      '![b](<asset:sơ đồ.png> "tiêu đề")',
      '[tải](asset:de-thi.pdf)',
      '![lại](asset:so-do-khoi.png)',
      '[ref]: asset:tham-chieu.png',
      '`![x](asset:trong-code-inline.png)`',
      '```md\n![x](asset:trong-fence.png)\n```',
      '![%](asset:co%20cach.png)',
    ].join('\n\n');
    expect(extractAssetRefs(source)).toEqual([
      'so-do-khoi.png',
      'sơ đồ.png',
      'de-thi.pdf',
      'co cach.png',
      'tham-chieu.png',
    ]);
  });

  it('không có asset thì rỗng', () => {
    expect(extractAssetRefs('![x](https://a.vn/b.png)')).toEqual([]);
  });
});

describe('Markdown đầy đủ: ngắt trang', () => {
  it('<!-- pagebreak --> thành phần tử ngắt trang khi in', () => {
    const c = md('A\n\n<!-- pagebreak -->\n\nB');
    const br = c.querySelector('[data-pagebreak]');
    expect(br).not.toBeNull();
    expect(br?.className).toContain('break-after-page');
    expect(br?.getAttribute('aria-hidden')).toBe('true');
  });

  it('<hr data-pagebreak> viết tay không giả được', () => {
    expect(md('A\n\n<hr data-pagebreak>\n\nB').querySelector('[data-pagebreak]')).toBeNull();
  });

  it('chú thích khác bị bỏ, compact bỏ cả pagebreak', () => {
    expect(md('A\n\n<!-- ghi chú -->\n\nB').textContent).not.toContain('ghi chú');
    expect(md('A\n\n<!-- pagebreak -->\n\nB', true).querySelector('[data-pagebreak]')).toBeNull();
  });
});

describe('Markdown đầy đủ: Mermaid', () => {
  it('vẽ sơ đồ thành SVG đã lọc (chunk lười)', async () => {
    const c = md('```mermaid\nflowchart TD\n  A([Bắt đầu]) --> B[/Nhập n/]\n```');
    await waitFor(() => expect(c.querySelector('figure[data-mermaid] svg')).not.toBeNull(), {
      timeout: 15_000,
    });
    const svg = c.querySelector('figure[data-mermaid] svg');
    expect(svg?.textContent).toContain('Bắt đầu');
    expect(c.querySelector('pre')).toBeNull();
  });

  it('mã sai: hiện lại khối code và dòng báo', async () => {
    const c = md('```mermaid\nflowchart TD\n  A -->\n```');
    await waitFor(() => expect(c.textContent).toContain('Không vẽ được sơ đồ'), {
      timeout: 15_000,
    });
    expect(c.querySelector('pre code')?.textContent).toContain('A -->');
  });

  it('compact: mermaid chỉ là khối code', () => {
    const c = md('```mermaid\nflowchart TD\nA-->B\n```', true);
    expect(c.querySelector('pre code')?.className).toBe('language-mermaid');
  });
});

describe('Markdown: chú thích (footnote) neo khớp id', () => {
  // Mọi neo trong trang phải trỏ tới một id có thật trong DOM (cả hai chiều: tham chiếu → chú
  // thích, ↩ → tham chiếu), id vẫn mang tiền tố chống clobbering `user-content-` (một lần).
  function expectAnchorsResolve(c: HTMLElement) {
    const anchors = Array.from(c.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'));
    expect(anchors.length).toBeGreaterThan(0);
    // Gom id thiếu để thông báo lỗi nêu đúng neo hỏng.
    const missing = (target: string) => c.querySelector(`[id="${CSS.escape(target)}"]`) === null;
    const hrefs = anchors.map((a) => (a.getAttribute('href') ?? '').slice(1));
    expect(hrefs.filter(missing)).toEqual([]);
    const described = Array.from(
      c.querySelectorAll('[aria-describedby]'),
      (el) => el.getAttribute('aria-describedby') ?? '',
    );
    expect(described.filter(missing)).toEqual([]);
    for (const el of Array.from(c.querySelectorAll('[id]'))) {
      expect(el.id.startsWith('user-content-user-content-')).toBe(false);
    }
  }

  const SOURCE =
    'Câu một[^1] và câu hai[^note].\n\nLại câu một[^1].\n\n[^1]: Ghi chú một.\n[^note]: Ghi chú hai.';

  // Tiền tố id của khối, đọc từ id ref đầu tiên (`<tiền tố>fnref-1`).
  function idPrefixOf(c: HTMLElement): string {
    const id = c.querySelector('a[data-footnote-ref]')?.id ?? '';
    expect(id.endsWith('fnref-1')).toBe(true);
    return id.slice(0, -'fnref-1'.length);
  }

  // Bài học: tiền tố tài liệu cố định; chỗ khác: `user-content-<id khối>-`.
  const BLOCK_PREFIX = /^user-content-[A-Za-z0-9-]+-$/;
  it.each([
    ['đầy đủ', false, false, BLOCK_PREFIX],
    ['đầy đủ + headingIds (trình đọc bài học)', false, true, /^user-content-$/],
    ['compact (quiz)', true, false, BLOCK_PREFIX],
  ])('%s: ref → chú thích và ↩ → ref', (_name, compact, headingIds, prefixPattern) => {
    const c = md(`# Bài\n\n${SOURCE}`, compact, headingIds);
    const p = idPrefixOf(c);
    expect(p).toMatch(prefixPattern);
    const refs = Array.from(c.querySelectorAll<HTMLAnchorElement>('a[data-footnote-ref]'));
    expect(refs.map((a) => a.getAttribute('href'))).toEqual([
      `#${p}fn-1`,
      `#${p}fn-note`,
      `#${p}fn-1`,
    ]);
    expect(c.querySelector(`li[id="${p}fn-1"]`)).toHaveTextContent('Ghi chú một.');
    expect(c.querySelector(`li[id="${p}fn-note"]`)).toHaveTextContent('Ghi chú hai.');
    const backs = Array.from(c.querySelectorAll<HTMLAnchorElement>('a[data-footnote-backref]'));
    expect(backs.map((a) => a.getAttribute('href'))).toEqual([
      `#${p}fnref-1`,
      `#${p}fnref-1-2`,
      `#${p}fnref-note`,
    ]);
    expect(refs[0]?.getAttribute('aria-describedby')).toBe(`${p}footnote-label`);
    expectAnchorsResolve(c);
  });

  it.each([
    ['compact (quiz: đề + giải thích từng câu)', true],
    ['đầy đủ (ghi chú link trên trang không gian)', false],
  ])('%s: nhiều khối trên một trang không trùng id, neo nhảy đúng khối', (_name, compact) => {
    const { container } = render(
      <>
        <section data-q="1">
          <Markdown compact={compact}>{'Câu 1[^1].\n\n[^1]: Ghi chú câu 1.'}</Markdown>
        </section>
        <section data-q="2">
          <Markdown compact={compact}>{'Câu 2[^1].\n\n[^1]: Ghi chú câu 2.'}</Markdown>
        </section>
      </>,
    );
    const ids = Array.from(container.querySelectorAll('[id]'), (el) => el.id);
    expect(ids.length).toBeGreaterThanOrEqual(6);
    expect(new Set(ids).size).toBe(ids.length);
    for (const n of ['1', '2']) {
      const block = container.querySelector<HTMLElement>(`section[data-q="${n}"]`)!;
      // Mọi neo (ref, ↩) và aria-describedby của khối trỏ tới phần tử nằm TRONG khối đó.
      expectAnchorsResolve(block);
      const ref = block.querySelector('a[data-footnote-ref]')!;
      const note = container.querySelector(`[id="${(ref.getAttribute('href') ?? '').slice(1)}"]`);
      expect(note).toHaveTextContent(`Ghi chú câu ${n}.`);
      expect(block.contains(note)).toBe(true);
      const back = block.querySelector('a[data-footnote-backref]')!;
      const target = container.querySelector(
        `[id="${(back.getAttribute('href') ?? '').slice(1)}"]`,
      );
      expect(target).toBe(ref);
    }
  });

  it('markdownIdPrefix: luôn bắt đầu `user-content-`, id React thành ký tự an toàn', () => {
    expect(markdownIdPrefix(null)).toBe('user-content-');
    expect(markdownIdPrefix('«r1»')).toBe('user-content-r1-');
    expect(markdownIdPrefix(':R2a:')).toBe('user-content-R2a-');
    expect(markdownIdPrefix('_r_1_')).toBe('user-content-r-1-');
    expect(markdownIdPrefix('«»')).toBe('user-content-md-');
  });

  it('đích neo chú thích có scroll-margin như heading (không nằm dưới header dính)', () => {
    const c = md(SOURCE, true);
    const wrapper = c.firstElementChild as HTMLElement;
    expect(wrapper.className).toContain('[&_[id^=user-content-]]:scroll-mt-20');
    expect(wrapper.className).toContain(
      'max-lg:[.sv-lesson_&_[id^=user-content-]]:scroll-mt-[calc(7.5rem+env(safe-area-inset-top))]',
    );
    // Selector `[id^=user-content-]` bắt được cả li chú thích lẫn ref (đích của ↩).
    expect(wrapper.querySelector('li[id^=user-content-]')).not.toBeNull();
    expect(wrapper.querySelector('a[data-footnote-ref][id^=user-content-]')).not.toBeNull();
  });

  it('nhãn chú thích có dấu (id mã hoá %) vẫn khớp', () => {
    const c = md('A[^ghi-chú]\n\n[^ghi-chú]: Có dấu.', false, true);
    const ref = c.querySelector<HTMLAnchorElement>('a[data-footnote-ref]');
    expect(ref?.getAttribute('href')?.startsWith('#user-content-fn-')).toBe(true);
    expectAnchorsResolve(c);
  });

  it('id heading `h-…` giữ nguyên, neo heading không bị đổi', () => {
    const c = md('## Mục A\n\nXem [mục A](#h-muc-a) và chú thích[^1].\n\n[^1]: X.', false, true);
    expect(c.querySelector('h2')?.id).toBe('h-muc-a');
    expect(c.querySelector('a[href="#h-muc-a"]:not([data-heading-anchor])')).not.toBeNull();
    expectAnchorsResolve(c);
  });

  it('neo tới id không tồn tại thì để nguyên', () => {
    const c = md('[đi](#khong-co)');
    expect(c.querySelector('a')?.getAttribute('href')).toBe('#khong-co');
  });

  it('id HTML thô do người soạn đặt vẫn bị thêm tiền tố (không bỏ lớp chống clobbering)', () => {
    const c = md('<sup id="location">x</sup>\n\n[^1] a\n\n[^1]: y');
    for (const el of Array.from(c.querySelectorAll('[id]'))) {
      expect(el.id.startsWith('user-content-') || el.id.startsWith('h-')).toBe(true);
    }
    expect(c.querySelector('#location')).toBeNull();
  });

  it('dạng trang A4: đổi tiền tố theo tờ (namespaceId) giữ ref ↔ chú thích khớp', () => {
    // PagedLessonView render từng tờ với headingIds (tiền tố tài liệu `user-content-`).
    const c = md(SOURCE, false, true);
    const prefix = 'user-content-p2-';
    const rename = (id: string) =>
      id.startsWith('user-content-') && !id.startsWith(prefix)
        ? prefix + id.slice('user-content-'.length)
        : id;
    for (const el of Array.from(c.querySelectorAll<HTMLElement>('[id^="user-content-"]'))) {
      el.id = rename(el.id);
    }
    for (const a of Array.from(c.querySelectorAll<HTMLElement>('a[href^="#user-content-"]'))) {
      a.setAttribute('href', `#${rename((a.getAttribute('href') ?? '').slice(1))}`);
    }
    for (const el of Array.from(c.querySelectorAll<HTMLElement>('[aria-describedby]'))) {
      el.setAttribute('aria-describedby', rename(el.getAttribute('aria-describedby') ?? ''));
    }
    expect(c.querySelector('a[data-footnote-ref]')?.getAttribute('href')).toBe(
      '#user-content-p2-fn-1',
    );
    expectAnchorsResolve(c);
  });
});
