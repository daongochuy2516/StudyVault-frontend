import { describe, expect, it } from 'vitest';
import { markdownToPlainText } from './plainText';
import { safeHttpUrl } from './links';

describe('markdownToPlainText', () => {
  it('bỏ cú pháp Markdown, giữ chữ', () => {
    expect(
      markdownToPlainText(
        '# Ôn tập\n\n**Chương 1** và [đề cũ](https://x.vn) _năm_ `2024`\n- một\n- hai',
      ),
    ).toBe('Ôn tập Chương 1 và đề cũ năm 2024 một hai');
  });

  it('bỏ ảnh, code khối và thẻ HTML', () => {
    expect(markdownToPlainText('![bìa](asset:a.png) A\n```\ncode\n```\n<b>B</b>')).toBe('bìa A B');
  });

  it('null / rỗng → chuỗi rỗng', () => {
    expect(markdownToPlainText(null)).toBe('');
    expect(markdownToPlainText('')).toBe('');
  });
});

describe('safeHttpUrl', () => {
  it('chỉ nhận http(s)', () => {
    expect(safeHttpUrl('https://vi.wikipedia.org/wiki/A')?.hostname).toBe('vi.wikipedia.org');
    expect(safeHttpUrl('javascript:alert(1)')).toBeNull();
    expect(safeHttpUrl('data:text/html,x')).toBeNull();
    expect(safeHttpUrl('khong-phai-url')).toBeNull();
    expect(safeHttpUrl(null)).toBeNull();
  });
});
