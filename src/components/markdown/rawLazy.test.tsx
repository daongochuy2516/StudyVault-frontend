import { act, render, screen, waitFor } from '@testing-library/react';
import { Suspense } from 'react';
import { describe, expect, it } from 'vitest';
import { Markdown } from '../Markdown';

// File riêng: module Markdown mới, chunk rehype-raw chưa tải (các file test khác tải trước).
describe('Markdown: rehype-raw / svlf tải lười', () => {
  it('bản gọn và nguồn không có thẻ HTML render ngay, không chờ chunk raw', () => {
    const { container } = render(
      <Suspense fallback={<p>đang tải</p>}>
        <Markdown compact>{'Có <b>thẻ</b> nhưng là bản gọn'}</Markdown>
        <Markdown>{'**Đậm** thường, a < b'}</Markdown>
      </Suspense>,
    );
    expect(screen.queryByText('đang tải')).toBeNull();
    expect(container.querySelector('b')).toBeNull();
    expect(container.querySelector('strong')?.textContent).toBe('Đậm');
  });

  it('bản đầy đủ có <details>: chờ chunk rồi render thẻ trong danh sách cho phép', async () => {
    const { container } = await act(async () =>
      render(
        <Suspense fallback={<p>đang tải</p>}>
          <Markdown>
            {'<details>\n<summary>Gợi ý</summary>\n\nĐáp án **15**.\n\n</details>'}
          </Markdown>
        </Suspense>,
      ),
    );
    await screen.findByText('Gợi ý');
    expect(container.querySelector('details summary')?.textContent).toBe('Gợi ý');
    expect(container.querySelector('details strong')?.textContent).toBe('15');
  });

  it('headingIds: chờ chunk svlf rồi gắn id h-<slug>', async () => {
    const { container } = await act(async () =>
      render(
        <Suspense fallback={<p>đang tải</p>}>
          <Markdown headingIds>{'## Giới thiệu\n\n## Giới thiệu'}</Markdown>
        </Suspense>,
      ),
    );
    await waitFor(() => expect(container.querySelectorAll('h2')).toHaveLength(2));
    expect([...container.querySelectorAll('h2')].map((h) => h.id)).toEqual([
      'h-gioi-thieu',
      'h-gioi-thieu-1',
    ]);
  });
});
