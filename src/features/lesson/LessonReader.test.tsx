import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import type { ReactNode } from 'react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Lesson } from '../../api/lessons';
import { preloadMarkdownChunks } from '../../components/Markdown';
import { ToastProvider } from '../../components/ui';
import { guestBookmarksKey } from '../../api/annotations';
import LessonReader from './LessonReader';
import { readLocalPosition, writeLocalPosition } from './position';
import { READER_PREFS_KEY } from './prefs';
import { installFakeSpeech, uninstallFakeSpeech } from './speechMock';

const BODY = `## Câu 1

Triết học là hệ thống tri thức lý luận chung nhất.

## Câu 2

Vật chất có trước, ý thức có sau. Triết học Mác.

### Ý nghĩa

Ghi nhớ.
`;

function lesson(p: Partial<Lesson> = {}): Lesson {
  return {
    item_id: 'it1',
    space_id: 'sp1',
    title: 'Ôn tập triết',
    summary: 'Tóm tắt bài',
    body_md: BODY,
    layout: 'flow',
    tags: ['chương 1'],
    toc: [
      { depth: 2, text: 'Câu 1', slug: 'cau-1' },
      { depth: 2, text: 'Câu 2', slug: 'cau-2' },
      { depth: 3, text: 'Ý nghĩa', slug: 'y-nghia' },
    ],
    reading_minutes: 3,
    source: null,
    updated_at: '2026-12-21T00:00:00.123456+00:00',
    assets: [],
    ...p,
  };
}

const h = vi.hoisted(() => ({
  lesson: null as unknown as Lesson,
  error: null as Error | null,
  account: null as { userId: string } | null,
  sync: {
    initial: null as { heading?: string; ratio?: number } | null,
    completedAt: null as string | null,
    ready: true,
    report: vi.fn<(p: unknown) => void>(),
    complete: vi.fn<() => void>(),
  },
}));

vi.mock('../../api/lessons', () => ({
  useLesson: () => ({
    isPending: false,
    isError: h.error !== null,
    isFetching: false,
    data: h.lesson,
    error: h.error,
    refetch: vi.fn<() => void>(),
  }),
}));
vi.mock('../../api/assets', () => ({
  useAssetUrls: () => ({ resolve: () => undefined, pending: false, error: null }),
}));
vi.mock('../progress/useLessonPositionSync', () => ({
  useLessonProgress: () => h.sync,
}));
vi.mock('../../auth/AuthContext', async () => ({
  AuthContext: (await import('react')).createContext(null),
  useAccountIdentity: () => h.account,
  useAuth: () => ({
    status: 'ready',
    user: h.account ? { id: h.account.userId } : null,
    isAnonymous: false,
  }),
}));
vi.mock('../../components/ThemeMenu', () => ({ ThemeMenu: () => null }));

function Where() {
  const loc = useLocation();
  return <p data-testid="where">{loc.pathname + loc.search + loc.hash}</p>;
}

function Providers({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

function readerTree(path: string, itemId: string, client: QueryClient) {
  return (
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <ToastProvider>
          <LessonReader itemId={itemId} title="Ôn tập triết" />
          <Where />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>
  );
}

function renderReader(path = '/s/triet/on-tap') {
  return render(
    <Providers>
      <MemoryRouter initialEntries={[path]}>
        <ToastProvider>
          <LessonReader itemId="it1" title="Ôn tập triết" />
          <Where />
        </ToastProvider>
      </MemoryRouter>
    </Providers>,
  );
}

const scrollSpy = vi.fn<(this: Element, arg?: unknown) => void>();
const originalMatchMedia = window.matchMedia;

beforeAll(async () => {
  await preloadMarkdownChunks();
  Element.prototype.scrollIntoView = function (this: Element, arg?: unknown) {
    scrollSpy.call(this, arg);
  } as Element['scrollIntoView'];
});

beforeEach(() => {
  localStorage.clear();
  scrollSpy.mockClear();
  h.lesson = lesson();
  h.error = null;
  h.account = null;
  h.sync.initial = null;
  h.sync.completedAt = null;
  h.sync.report.mockClear();
  h.sync.complete.mockClear();
});

afterEach(() => {
  window.matchMedia = originalMatchMedia;
});

/** Giả màn hẹp (dưới 1024px). */
function narrowScreen() {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as typeof window.matchMedia;
}

describe('LessonReader', () => {
  it('hiện tiêu đề, phút đọc, thẻ, mục lục trỏ đúng id heading', async () => {
    renderReader();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Ôn tập triết');
    expect(screen.getByText('3 phút đọc')).toBeVisible();
    expect(screen.getByText('chương 1')).toBeVisible();
    const toc = screen.getByRole('navigation', { name: 'Mục lục' });
    expect(within(toc).getByRole('link', { name: 'Câu 2' })).toHaveAttribute('href', '#h-cau-2');
    expect(within(toc).getByRole('link', { name: 'Ý nghĩa' })).toHaveAttribute(
      'href',
      '#h-y-nghia',
    );
    const h2 = await screen.findByRole('heading', { level: 2, name: /Câu 2/ });
    expect(h2).toHaveAttribute('id', 'h-cau-2');
  });

  it('đọc lại nền lỗi mà đã có bài: vẫn hiện bài, không thay bằng màn lỗi', async () => {
    const { ApiError } = await import('../../api/errors');
    h.error = new ApiError('network');
    renderReader();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Ôn tập triết');
    expect(screen.queryByRole('button', { name: 'Thử lại' })).toBeNull();
  });

  it('bấm mục lục: cuộn tới heading, cập nhật #neo (thay thế lịch sử)', async () => {
    const user = userEvent.setup();
    renderReader();
    await screen.findByRole('heading', { level: 2, name: /Câu 2/ });
    const toc = screen.getByRole('navigation', { name: 'Mục lục' });
    await user.click(within(toc).getByRole('link', { name: 'Câu 2' }));
    expect(scrollSpy.mock.contexts.at(-1)).toHaveAttribute('id', 'h-cau-2');
    expect(screen.getByTestId('where')).toHaveTextContent('/s/triet/on-tap#h-cau-2');
    expect(document.activeElement).toHaveAttribute('id', 'h-cau-2');
  });

  it('mở bằng link có #h-<slug>: tự cuộn tới heading khi nội dung hiện ra', async () => {
    renderReader('/s/triet/on-tap#h-y-nghia');
    await waitFor(() => expect(scrollSpy.mock.contexts.at(-1)).toHaveAttribute('id', 'h-y-nghia'));
    // Có neo thì không hỏi "Đọc tiếp?".
    expect(screen.queryByText(/Đọc tiếp từ/)).not.toBeInTheDocument();
  });

  it('nhớ vị trí trên máy: hỏi "Đọc tiếp từ …?" và nhảy tới heading đã lưu', async () => {
    writeLocalPosition(null, 'it1', { heading: 'cau-2', ratio: 0.5 });
    const user = userEvent.setup();
    renderReader();
    expect(await screen.findByText('Đọc tiếp từ “Câu 2”?')).toBeVisible();
    await screen.findByRole('heading', { level: 2, name: /Câu 2/ });
    await user.click(screen.getByRole('button', { name: 'Đọc tiếp' }));
    expect(scrollSpy.mock.contexts.at(-1)).toHaveAttribute('id', 'h-cau-2');
    expect(screen.queryByText(/Đọc tiếp từ/)).not.toBeInTheDocument();
  });

  it('tài khoản: vị trí trên server thắng vị trí trên máy', async () => {
    h.account = { userId: 'u1' };
    h.sync.initial = { heading: 'y-nghia', ratio: 0.8 };
    writeLocalPosition('u1', 'it1', { heading: 'cau-1', ratio: 0.2 });
    renderReader();
    expect(await screen.findByText('Đọc tiếp từ “Ý nghĩa”?')).toBeVisible();
  });

  it('bỏ qua "Đọc tiếp" thì ẩn lời hỏi', async () => {
    writeLocalPosition(null, 'it1', { ratio: 0.4 });
    const user = userEvent.setup();
    renderReader();
    expect(await screen.findByText('Đọc tiếp từ chỗ đã đọc (40%)?')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Đọc từ đầu' }));
    expect(screen.queryByText(/Đọc tiếp từ/)).not.toBeInTheDocument();
  });

  it('cuộn: ghi vị trí trên máy + báo lên tài khoản; tới cuối thì đánh dấu đã đọc', async () => {
    h.account = { userId: 'u1' };
    renderReader();
    await screen.findByRole('heading', { level: 2, name: /Câu 2/ });
    // Chưa cuộn: không ghi gì (không đè vị trí cũ khi vừa mở bài).
    expect(h.sync.report).not.toHaveBeenCalled();
    act(() => {
      // Trình duyệt bắn scroll của trang tại document.
      fireEvent.scroll(document);
    });
    // jsdom không có bố cục: bài "ngắn hơn khung nhìn" nên tỉ lệ = 1.
    await waitFor(() => expect(h.sync.report).toHaveBeenCalledWith({ ratio: 1 }));
    expect(readLocalPosition('u1', 'it1')).toEqual({ ratio: 1 });
    expect(h.sync.complete).toHaveBeenCalledTimes(1);
  });

  it('Ctrl F mở ô tìm; Enter / Shift Enter đi qua các kết quả; Esc đóng', async () => {
    const user = userEvent.setup();
    renderReader();
    await screen.findByRole('heading', { level: 2, name: /Câu 2/ });
    await user.keyboard('{Control>}f{/Control}');
    const input = await screen.findByRole('searchbox', { name: 'Tìm chữ trong bài' });
    await waitFor(() => expect(input).toHaveFocus());
    await user.type(input, 'triet hoc');
    expect(await screen.findByText('1 / 2')).toBeVisible();
    await user.keyboard('{Enter}');
    expect(screen.getByText('2 / 2')).toBeVisible();
    await user.keyboard('{Enter}');
    expect(screen.getByText('1 / 2')).toBeVisible();
    await user.keyboard('{Shift>}{Enter}{/Shift}');
    expect(screen.getByText('2 / 2')).toBeVisible();
    await user.clear(input);
    await user.type(input, 'khong co chu nay');
    expect(screen.getByText('Không thấy')).toBeVisible();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('Ctrl F khi đang gõ ở ô ngoài trình đọc thì để trình duyệt xử lý', async () => {
    const user = userEvent.setup();
    render(
      <Providers>
        <MemoryRouter>
          <ToastProvider>
            <input aria-label="ô ngoài" />
            <LessonReader itemId="it1" title="Ôn tập triết" />
          </ToastProvider>
        </MemoryRouter>
      </Providers>,
    );
    await user.click(screen.getByLabelText('ô ngoài'));
    await user.keyboard('{Control>}f{/Control}');
    expect(screen.queryByRole('searchbox')).not.toBeInTheDocument();
  });

  it('cỡ chữ: nút to / nhỏ đổi class thân bài và nhớ trong localStorage', async () => {
    const user = userEvent.setup();
    const { container } = renderReader();
    const body = container.querySelector('[data-lesson-body]')!;
    expect(body).toHaveClass('text-[17px]');
    await user.click(screen.getByRole('button', { name: 'Chữ to hơn' }));
    expect(body).toHaveClass('text-lg');
    await user.click(screen.getByRole('button', { name: 'Chữ to hơn' }));
    expect(screen.getByRole('button', { name: 'Chữ to hơn' })).toBeDisabled();
    expect(JSON.parse(localStorage.getItem(READER_PREFS_KEY)!)).toMatchObject({ fontSize: 'xl' });
    await user.click(screen.getByRole('button', { name: /Độ rộng dòng: vừa/ }));
    expect(screen.getByRole('button', { name: /Độ rộng dòng: rộng/ })).toBeVisible();
  });

  it('toàn màn hình: trình duyệt không cho thì dùng lớp phủ, Esc thoát', async () => {
    const user = userEvent.setup();
    renderReader();
    const region = screen.getByRole('region', { name: 'Bài học: Ôn tập triết' });
    await user.click(screen.getByRole('button', { name: 'Toàn màn hình' }));
    expect(region).toHaveClass('fixed');
    await user.keyboard('{Escape}');
    expect(region).not.toHaveClass('fixed');
  });

  it('bố cục paged: mở sẵn dạng các tờ A4, mỗi đoạn giữa hai ngắt trang một tờ', async () => {
    h.lesson = lesson({ layout: 'paged', body_md: 'Trang 1\n\n<!-- pagebreak -->\n\nTrang 2' });
    const { container } = renderReader();
    await waitFor(() => expect(container.querySelectorAll('[data-sheet]')).toHaveLength(2));
    expect(screen.getByRole('region', { name: 'Trang 1 / 2' })).toHaveTextContent('Trang 1');
    expect(screen.getByRole('region', { name: 'Trang 2 / 2' })).toHaveTextContent('Trang 2');
    // Dòng ngắt trang là chỗ cắt, không còn vạch chia trong tờ.
    expect(container.querySelector('[data-pagebreak]')).toBeNull();
    expect(screen.getByText('Đang xem dạng trang A4')).toBeVisible();
    expect(screen.getByRole('button', { name: 'In / Lưu PDF' })).toBeVisible();
  });

  it('?layout=flow thắng bố cục paged của bài: xem liền, ngắt trang là vạch chia', async () => {
    h.lesson = lesson({ layout: 'paged', body_md: 'Trang 1\n\n<!-- pagebreak -->\n\nTrang 2' });
    const { container } = renderReader('/s/triet/on-tap?layout=flow');
    await waitFor(() => expect(container.querySelector('[data-pagebreak]')).not.toBeNull());
    expect(container.querySelector('[data-sheet]')).toBeNull();
    expect(container.querySelector('[data-lesson-body]')?.className).toContain(
      '[&_[data-pagebreak]]:border-dashed',
    );
  });

  it('nút trang A4: bật / tắt, nhớ trên URL (bỏ tham số khi trùng bố cục của bài)', async () => {
    const user = userEvent.setup();
    h.lesson = lesson({ body_md: 'Một\n\n<!-- pagebreak -->\n\nHai' });
    const { container } = renderReader('/s/triet/on-tap#h-cau-1');
    await user.click(screen.getByRole('button', { name: 'Xem dạng trang A4' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/s/triet/on-tap?layout=paged#h-cau-1');
    await waitFor(() => expect(container.querySelectorAll('[data-sheet]')).toHaveLength(2));
    await user.click(screen.getAllByRole('button', { name: 'Xem liền mạch' })[0]!);
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/s\/triet\/on-tap#h-cau-1$/);
    await waitFor(() => expect(container.querySelector('[data-sheet]')).toBeNull());
  });

  it('trang A4: heading trùng tên ở hai tờ giữ id của cả bài (mục lục vẫn đúng)', async () => {
    h.lesson = lesson({
      layout: 'paged',
      body_md: '## Ví dụ\n\nMột\n\n<!-- pagebreak -->\n\n## Ví dụ\n\nHai',
      toc: [
        { depth: 2, text: 'Ví dụ', slug: 'vi-du' },
        { depth: 2, text: 'Ví dụ', slug: 'vi-du-1' },
      ],
    });
    renderReader();
    const sheet2 = await screen.findByRole('region', { name: 'Trang 2 / 2' });
    await waitFor(() =>
      expect(within(sheet2).getByRole('heading', { level: 2 })).toHaveAttribute('id', 'h-vi-du-1'),
    );
    const sheet1 = screen.getByRole('region', { name: 'Trang 1 / 2' });
    expect(within(sheet1).getByRole('heading', { level: 2 })).toHaveAttribute('id', 'h-vi-du');
    expect(sheet2.querySelector('a[data-heading-anchor]')).toHaveAttribute('href', '#h-vi-du-1');
  });

  it('dấu trang của khách: thêm ở đầu bài, lưu trên máy, mở danh sách, xoá', async () => {
    const user = userEvent.setup();
    renderReader();
    await screen.findByRole('heading', { level: 2, name: /Câu 2/ });
    await user.click(screen.getByRole('button', { name: 'Đánh dấu “Đầu bài”' }));
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Bỏ dấu trang “Đầu bài”' })).toHaveAttribute(
        'aria-pressed',
        'true',
      ),
    );
    const stored = JSON.parse(localStorage.getItem(guestBookmarksKey('it1'))!) as unknown[];
    expect(stored).toEqual([expect.objectContaining({ anchor: {}, label: 'Đầu bài' })]);

    await user.click(screen.getByRole('button', { name: 'Dấu trang (1)' }));
    const dialog = await screen.findByRole('dialog', { name: 'Dấu trang' });
    expect(within(dialog).getByText(/chỉ lưu trên trình duyệt này/)).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Xoá dấu trang “Đầu bài”' }));
    await waitFor(() =>
      expect(within(dialog).getByText('Chưa có dấu trang nào trong mục này.')).toBeVisible(),
    );
    expect(localStorage.getItem(guestBookmarksKey('it1'))).toBeNull();
  });

  it('dấu trang của khách đọc lại khi mở bài; mở dấu trang của mục thì nhảy tới heading', async () => {
    localStorage.setItem(
      guestBookmarksKey('it1'),
      JSON.stringify([
        { id: 'g1', anchor: { heading: 'y-nghia' }, label: 'Ý nghĩa', createdAt: '2026-12-01' },
        { id: 'g2', anchor: { heading: 'da-xoa' }, label: 'Mục cũ', createdAt: '2026-12-02' },
        { id: 'bad', anchor: { page: 3 }, label: 'Sai loại', createdAt: '2026-12-03' },
      ]),
    );
    const user = userEvent.setup();
    renderReader();
    await screen.findByRole('heading', { level: 2, name: /Câu 2/ });
    await user.click(await screen.findByRole('button', { name: 'Dấu trang (2)' }));
    const dialog = await screen.findByRole('dialog', { name: 'Dấu trang' });
    expect(within(dialog).getByText(/Mục này không còn trong bài/)).toBeVisible();
    expect(within(dialog).queryByText('Sai loại')).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: /^Ý nghĩa/ }));
    await waitFor(() => expect(scrollSpy.mock.contexts.at(-1)).toHaveAttribute('id', 'h-y-nghia'));
    expect(screen.getByTestId('where')).toHaveTextContent('#h-y-nghia');
  });

  it('trình duyệt không có Web Speech API: không có nút đọc to', () => {
    renderReader();
    expect(screen.queryByRole('button', { name: 'Đọc to bài này' })).toBeNull();
  });

  it('đọc to: đọc từng câu, tô khối đang đọc, đổi tốc độ (nhớ), dừng thì đóng thanh', async () => {
    const fake = installFakeSpeech();
    try {
      const user = userEvent.setup();
      const { container } = renderReader();
      await screen.findByRole('heading', { level: 2, name: /Câu 2/ });
      await user.click(screen.getByRole('button', { name: 'Đọc to bài này' }));
      const bar = await screen.findByRole('region', { name: 'Đọc to' });
      expect(fake.last()?.text).toBe('Câu 1');
      expect(within(bar).getByText('Đang đọc câu 1 / 7')).toBeVisible();
      expect(container.querySelector('[data-sv-speaking]')).toHaveAttribute('id', 'h-cau-1');
      act(() => fake.finish());
      expect(fake.last()?.text).toBe('Triết học là hệ thống tri thức lý luận chung nhất.');
      await waitFor(() => expect(container.querySelector('[data-sv-speaking]')?.tagName).toBe('P'));
      await user.click(within(bar).getByRole('button', { name: 'Tốc độ đọc: 1×' }));
      expect(fake.last()).toMatchObject({ rate: 1.25 });
      expect(JSON.parse(localStorage.getItem(READER_PREFS_KEY)!)).toMatchObject({
        speechRate: 1.25,
      });
      await user.click(within(bar).getByRole('button', { name: 'Tạm dừng' }));
      expect(fake.synth.pause).toHaveBeenCalled();
      await user.click(within(bar).getByRole('button', { name: 'Dừng đọc' }));
      expect(screen.queryByRole('region', { name: 'Đọc to' })).toBeNull();
      expect(fake.synth.cancel).toHaveBeenCalled();
      expect(container.querySelector('[data-sv-speaking]')).toBeNull();
    } finally {
      uninstallFakeSpeech();
    }
  });

  it('đọc to: bật chế độ trang A4 thì dừng đọc (thân bài dựng lại)', async () => {
    const fake = installFakeSpeech();
    try {
      const user = userEvent.setup();
      renderReader();
      await screen.findByRole('heading', { level: 2, name: /Câu 2/ });
      await user.click(screen.getByRole('button', { name: 'Đọc to bài này' }));
      await screen.findByRole('region', { name: 'Đọc to' });
      fake.synth.cancel.mockClear();
      await user.click(screen.getByRole('button', { name: 'Xem dạng trang A4' }));
      await waitFor(() => expect(screen.queryByRole('region', { name: 'Đọc to' })).toBeNull());
      expect(fake.synth.cancel).toHaveBeenCalled();
    } finally {
      uninstallFakeSpeech();
    }
  });

  it('trang A4: chú thích / link tham chiếu định nghĩa ở tờ khác vẫn là link, id không trùng', async () => {
    h.lesson = lesson({
      layout: 'paged',
      body_md: [
        'Trang 1 có chú thích[^1] và [liên kết][ref].',
        '',
        '<!-- pagebreak -->',
        '',
        'Trang 2 dùng lại[^1].',
        '',
        '[^1]: Chú thích một.',
        '',
        '[ref]: https://example.com',
      ].join('\n'),
      toc: [],
    });
    const { container } = renderReader();
    const sheet1 = await screen.findByRole('region', { name: 'Trang 1 / 2' });
    await waitFor(() =>
      expect(within(sheet1).getByRole('link', { name: /^liên kết/ })).toHaveAttribute(
        'href',
        'https://example.com',
      ),
    );
    expect(sheet1).not.toHaveTextContent('[^1]');
    expect(sheet1.querySelector('a[data-footnote-ref]')).toHaveAttribute(
      'href',
      '#user-content-fn-1',
    );
    expect(sheet1.querySelector('[data-footnotes] li')).toHaveTextContent('Chú thích một.');
    const sheet2 = screen.getByRole('region', { name: 'Trang 2 / 2' });
    await waitFor(() =>
      expect(sheet2.querySelector('a[data-footnote-ref]')).toHaveAttribute(
        'href',
        '#user-content-p2-fn-1',
      ),
    );
    // Tờ 2 có chú thích riêng (cuối tờ), id / neo mang tiền tố của tờ.
    const note2 = sheet2.querySelector('[data-footnotes] li');
    expect(note2).toHaveTextContent('Chú thích một.');
    expect(note2?.id.startsWith('user-content-p2-')).toBe(true);
    expect(sheet2.querySelector('a[data-footnote-backref]')).toHaveAttribute(
      'href',
      '#user-content-p2-fnref-1',
    );
    expect(sheet2.querySelector('a[data-footnote-ref]')).toHaveAttribute(
      'aria-describedby',
      'user-content-p2-footnote-label',
    );
    const ids = Array.from(container.querySelectorAll('[id]'), (el) => el.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('dưới 640px: bài có ngắt trang có nút "Dạng trang A4" ở header', async () => {
    const user = userEvent.setup();
    h.lesson = lesson({ body_md: 'Một\n\n<!-- pagebreak -->\n\nHai' });
    const { container } = renderReader();
    const button = screen.getByRole('button', { name: 'Dạng trang A4' });
    expect(button).toHaveClass('sm:hidden');
    await user.click(button);
    expect(screen.getByTestId('where')).toHaveTextContent('?layout=paged');
    await waitFor(() => expect(container.querySelectorAll('[data-sheet]')).toHaveLength(2));
    expect(screen.queryByRole('button', { name: 'Dạng trang A4' })).toBeNull();
  });

  it('bài không có ngắt trang: không có nút "Dạng trang A4" ở header', () => {
    renderReader();
    expect(screen.queryByRole('button', { name: 'Dạng trang A4' })).toBeNull();
  });

  it('đọc to: ẩn tab thì dừng; "Đọc tiếp" đọc lại từ câu đang đọc', async () => {
    const fake = installFakeSpeech();
    try {
      const user = userEvent.setup();
      renderReader();
      await screen.findByRole('heading', { level: 2, name: /Câu 2/ });
      await user.click(screen.getByRole('button', { name: 'Đọc to bài này' }));
      const bar = await screen.findByRole('region', { name: 'Đọc to' });
      act(() => fake.finish());
      const second = 'Triết học là hệ thống tri thức lý luận chung nhất.';
      expect(fake.last()?.text).toBe(second);
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
      delete (document as { visibilityState?: unknown }).visibilityState;
      expect(fake.synth.cancel).toHaveBeenCalled();
      expect(within(bar).getByText('Đang đọc câu 2 / 7')).toBeVisible();
      const spoken = fake.spoken.length;
      await user.click(within(bar).getByRole('button', { name: 'Đọc tiếp' }));
      expect(fake.spoken).toHaveLength(spoken + 1);
      expect(fake.last()?.text).toBe(second);
      expect(within(bar).getByRole('button', { name: 'Tạm dừng' })).toBeVisible();
    } finally {
      uninstallFakeSpeech();
    }
  });

  it('đọc to: chuyển sang bài khác (cùng trình đọc, bài đã có trong cache) thì dừng', async () => {
    const fake = installFakeSpeech();
    try {
      const user = userEvent.setup();
      const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
      const { rerender } = render(readerTree('/s/triet/on-tap', 'it1', client));
      await screen.findByRole('heading', { level: 2, name: /Câu 2/ });
      await user.click(screen.getByRole('button', { name: 'Đọc to bài này' }));
      await screen.findByRole('region', { name: 'Đọc to' });
      fake.synth.cancel.mockClear();
      const spoken = fake.spoken.length;
      h.lesson = lesson({ item_id: 'it2', title: 'Bài khác', body_md: '## Mới\n\nNội dung mới.' });
      rerender(readerTree('/s/triet/on-tap', 'it2', client));
      await screen.findByRole('heading', { level: 2, name: /Mới/ });
      expect(screen.queryByRole('region', { name: 'Đọc to' })).toBeNull();
      expect(fake.synth.cancel).toHaveBeenCalled();
      expect(fake.spoken).toHaveLength(spoken);
      expect(screen.getByRole('button', { name: 'Đọc to bài này' })).toHaveAttribute(
        'aria-pressed',
        'false',
      );
    } finally {
      uninstallFakeSpeech();
    }
  });

  it('bài trống: báo chưa có nội dung', () => {
    h.lesson = lesson({ body_md: '  ', toc: [] });
    renderReader();
    expect(screen.getByText('Bài học chưa có nội dung')).toBeVisible();
  });

  it('màn hẹp: mục lục trong bottom sheet mở bằng nút nổi', async () => {
    narrowScreen();
    const user = userEvent.setup();
    renderReader();
    expect(screen.queryByRole('navigation', { name: 'Mục lục' })).not.toBeInTheDocument();
    await screen.findByRole('heading', { level: 2, name: /Câu 2/ });
    await user.click(screen.getByRole('button', { name: 'Mở mục lục' }));
    const sheet = screen.getByRole('dialog', { name: 'Mục lục' });
    await user.click(within(sheet).getByRole('link', { name: 'Ý nghĩa' }));
    expect(scrollSpy.mock.contexts.at(-1)).toHaveAttribute('id', 'h-y-nghia');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });
});
