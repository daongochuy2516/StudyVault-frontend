import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { SearchHit } from '../../api/search';
import { SearchButton } from './SearchButton';
import SearchPage from './SearchPage';

type Rpc = (fn: string, args: Record<string, unknown>) => Promise<unknown>;
const m = vi.hoisted(() => ({ callRpc: vi.fn<Rpc>() }));
vi.mock('../../api/untyped', () => ({ callRpc: m.callRpc }));

const SPACE = '11111111-1111-4111-8111-111111111111';

function hit(over: Partial<SearchHit> = {}): SearchHit {
  return {
    kind: 'lesson',
    space_id: SPACE,
    space_slug: 'triet-hoc',
    space_title: 'Triết học',
    item_id: '22222222-2222-4222-8222-222222222222',
    item_slug: 'bai-1',
    item_title: 'Bài 1',
    item_type: 'lesson',
    question_id: null,
    number: null,
    section_key: null,
    heading: null,
    heading_n: 0,
    excerpt: '',
    rank: 0.5,
    ...over,
  };
}

const HITS: SearchHit[] = [
  hit({
    kind: 'question',
    item_slug: 'trac-nghiem',
    item_title: 'Trắc nghiệm',
    item_type: 'quiz',
    question_id: 'q1',
    number: 3,
    excerpt: 'Hình thức tồn tại của vật chất là gì?',
  }),
  hit({ kind: 'space', item_id: null, item_slug: null, item_title: null, item_type: null }),
  hit({ heading: 'Mục tiêu', excerpt: '… Nội dung về vật chất ở đây.' }),
];

function renderAt(url: string) {
  const router = createMemoryRouter(
    [
      {
        element: (
          <>
            <SearchButton />
            <Outlet />
          </>
        ),
        children: [
          { path: '/search', element: <SearchPage /> },
          { path: '/s/:space', element: <p>Không gian</p> },
          { path: '/s/:space/:item', element: <p>Mục</p> },
          { path: '/', element: <input aria-label="Ô khác" /> },
        ],
      },
    ],
    { initialEntries: [url] },
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return router;
}

function params(router: ReturnType<typeof renderAt>) {
  return new URLSearchParams(router.state.location.search);
}

beforeEach(() => {
  m.callRpc.mockReset();
  m.callRpc.mockResolvedValue({ hits: HITS, total_estimate: HITS.length });
});

describe('SearchPage', () => {
  it('chưa đủ 2 ký tự: gợi ý, không gọi server; ô tìm được focus', () => {
    renderAt('/search?q=a');
    expect(screen.getByText('Gõ ít nhất 2 ký tự để tìm')).toBeInTheDocument();
    expect(screen.getByRole('searchbox', { name: 'Tìm trong nội dung' })).toHaveFocus();
    expect(m.callRpc).not.toHaveBeenCalled();
  });

  it('kết quả theo nhóm, link đúng, tô sáng từ khớp', async () => {
    renderAt('/search?q=vat%20chat');
    expect(await screen.findByText('Khoảng 3 kết quả')).toBeInTheDocument();
    expect(m.callRpc).toHaveBeenCalledWith('search_content', {
      p_q: 'vat chat',
      p_space_id: null,
      p_types: null,
      p_limit: 50,
      p_offset: 0,
    });
    const headings = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(headings).toEqual(['Không gian (1)', 'Bài học (1)', 'Câu hỏi (1)']);

    const lessons = within(screen.getByRole('region', { name: 'Bài học (1)' }));
    expect(lessons.getByRole('link')).toHaveAttribute('href', '/s/triet-hoc/bai-1#h-muc-tieu');
    expect(lessons.getByText('Mục: Mục tiêu')).toBeInTheDocument();
    expect(lessons.getByText('vật', { selector: 'mark' })).toBeInTheDocument();
    expect(lessons.getByText('chất', { selector: 'mark' })).toBeInTheDocument();

    const questions = within(screen.getByRole('region', { name: 'Câu hỏi (1)' }));
    expect(questions.getByRole('link')).toHaveAttribute(
      'href',
      '/s/triet-hoc/trac-nghiem?view=bank&q=vat+chat',
    );
    expect(questions.getByText('Câu 3')).toBeInTheDocument();
  });

  it('gõ chữ → URL cập nhật sau khi ngừng gõ; lọc loại nằm trên URL', async () => {
    const user = userEvent.setup();
    const router = renderAt('/search');
    await user.type(screen.getByRole('searchbox', { name: 'Tìm trong nội dung' }), 'Triết');
    await waitFor(() => expect(params(router).get('q')).toBe('Triết'));
    await screen.findByText('Khoảng 3 kết quả');

    await user.click(screen.getByRole('button', { name: 'Câu hỏi' }));
    expect(params(router).get('type')).toBe('question');
    await waitFor(() =>
      expect(m.callRpc).toHaveBeenLastCalledWith(
        'search_content',
        expect.objectContaining({ p_q: 'Triết', p_types: ['question'] }),
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Khác' }));
    await waitFor(() =>
      expect(m.callRpc).toHaveBeenLastCalledWith(
        'search_content',
        expect.objectContaining({ p_types: ['pdf', 'html', 'link'] }),
      ),
    );
    await user.click(screen.getByRole('button', { name: 'Tất cả' }));
    expect(params(router).has('type')).toBe(false);
  });

  it('chỉ tìm trong một không gian, bỏ lọc được', async () => {
    const user = userEvent.setup();
    const router = renderAt('/search?q=vat');
    await screen.findByText('Khoảng 3 kết quả');
    await user.click(screen.getByRole('button', { name: 'Chỉ tìm trong không gian này' }));
    expect(params(router).get('space')).toBe(SPACE);
    expect(await screen.findByText('Chỉ trong: Triết học')).toBeInTheDocument();
    expect(m.callRpc).toHaveBeenLastCalledWith(
      'search_content',
      expect.objectContaining({ p_space_id: SPACE }),
    );
    expect(screen.queryByRole('button', { name: 'Chỉ tìm trong không gian này' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Bỏ lọc không gian' }));
    expect(params(router).has('space')).toBe(false);
  });

  it('không có kết quả: trạng thái rỗng, không có nút Xem thêm', async () => {
    m.callRpc.mockResolvedValueOnce({ hits: [], total_estimate: 0 });
    renderAt('/search?q=zzz');
    expect(await screen.findByText('Không tìm thấy kết quả')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Xem thêm kết quả' })).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent('');
  });

  it('vùng live role=status gắn sẵn trước khi có kết quả, chỉ đổi chữ', async () => {
    let resolve: (v: unknown) => void = () => {};
    m.callRpc.mockReturnValueOnce(new Promise((r) => (resolve = r)));
    renderAt('/search?q=vat');
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('');
    resolve({ hits: HITS, total_estimate: HITS.length });
    await waitFor(() => expect(status).toHaveTextContent('Khoảng 3 kết quả'));
    expect(screen.getByRole('status')).toBe(status);
  });

  it('Xem thêm gọi trang kế với offset', async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 50 }, (_, i) =>
      hit({ item_id: `i${i}`, item_slug: `bai-${i}`, item_title: `Bài ${i}` }),
    );
    m.callRpc.mockResolvedValueOnce({ hits: many, total_estimate: 51 }).mockResolvedValueOnce({
      hits: [hit({ item_id: 'last', item_title: 'Bài cuối' })],
      total_estimate: 51,
    });
    renderAt('/search?q=bai');
    await user.click(await screen.findByRole('button', { name: 'Xem thêm kết quả' }));
    await waitFor(() =>
      expect(screen.getAllByRole('link').some((l) => l.textContent?.includes('Bài cuối'))).toBe(
        true,
      ),
    );
    expect(m.callRpc).toHaveBeenLastCalledWith(
      'search_content',
      expect.objectContaining({ p_offset: 50 }),
    );
    expect(screen.queryByRole('button', { name: 'Xem thêm kết quả' })).toBeNull();
  });

  it('lỗi server: thông báo và nút thử lại', async () => {
    m.callRpc.mockRejectedValueOnce(new Error('boom'));
    renderAt('/search?q=abc');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});

describe('SearchButton', () => {
  it('phím / mở trang tìm; không bắt khi đang gõ', async () => {
    const user = userEvent.setup();
    const router = renderAt('/');
    expect(screen.getByRole('link', { name: 'Tìm kiếm' })).toHaveAttribute('href', '/search');
    await user.click(screen.getByRole('textbox', { name: 'Ô khác' }));
    await user.keyboard('/');
    expect(router.state.location.pathname).toBe('/');
    (document.activeElement as HTMLElement).blur();
    await user.keyboard('/');
    expect(router.state.location.pathname).toBe('/search');
  });

  it('đang làm bài (?view=play) hoặc có phím bổ trợ thì bỏ qua', async () => {
    const user = userEvent.setup();
    const router = renderAt('/s/triet-hoc/trac-nghiem?view=play');
    await user.keyboard('/');
    expect(router.state.location.pathname).toBe('/s/triet-hoc/trac-nghiem');
    await router.navigate('/s/triet-hoc/trac-nghiem');
    await user.keyboard('{Control>}/{/Control}');
    expect(router.state.location.pathname).toBe('/s/triet-hoc/trac-nghiem');
    await user.keyboard('/');
    expect(router.state.location.pathname).toBe('/search');
  });

  it('ở trang tìm: phím / đưa focus về ô tìm', async () => {
    const user = userEvent.setup();
    renderAt('/search?q=a');
    const input = screen.getByRole('searchbox', { name: 'Tìm trong nội dung' });
    input.blur();
    await user.keyboard('/');
    expect(input).toHaveFocus();
    expect(input).toHaveValue('a');
  });
});
