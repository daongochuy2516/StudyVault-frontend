import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Item, ItemType } from '../../api/items';
import type { AccessSpace } from '../../api/spaces';
import { useIsBareShell } from '../../components/bareShell';
import type { PdfFill } from '../../components/pdf/PdfFillFrame';
import { ItemPage } from './ItemPage';

// Điều phối theo loại mục (P4-08, P4-12, P4-16): mỗi trình xem là chunk lười, ở đây thay bằng bản giả.

const h = vi.hoisted(() => ({ items: [] as Item[] }));

// Beacon lượt xem (P6-24) gọi useMutation: test này không có QueryClientProvider.
vi.mock('../../api/views', () => ({ useRecordView: () => undefined }));
vi.mock('../../api/items', async (orig) => ({
  ...(await orig<typeof import('../../api/items')>()),
  useSpaceItems: () => ({
    isPending: false,
    isError: false,
    isFetching: false,
    data: h.items,
    refetch: vi.fn<() => void>(),
  }),
}));
vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({ status: 'ready', user: null, isAnonymous: false }),
  useAccountIdentity: () => null,
}));
vi.mock('../lesson/LessonReader', () => ({
  default: (p: { itemId: string; title: string; isDraft?: boolean }) => (
    <p>
      Bài học {p.itemId} · {p.title} · {p.isDraft ? 'nháp' : 'xuất bản'}
    </p>
  ),
}));
vi.mock('../files/PdfItemView', () => ({
  default: (p: { itemId: string; title: string; fill: PdfFill }) => (
    <div>
      {p.fill.back}
      <p>
        PDF {p.itemId} · {p.title}
      </p>
    </div>
  ),
}));
vi.mock('../files/HtmlItemView', () => ({
  default: (p: { itemId: string; title: string }) => (
    <p>
      HTML {p.itemId} · {p.title}
    </p>
  ),
}));
vi.mock('../quiz/QuizPage', () => ({
  default: (p: { modes?: string[] | null }) => <p>Quiz {p.modes?.join('+') ?? 'chưa rõ'}</p>,
}));

const space: AccessSpace = {
  id: 'sp1',
  slug: 'triet',
  title: 'Triết học',
  description_md: null,
  cover_path: null,
  accent: null,
  icon: null,
  visibility: 'public',
  members_skip_password: false,
  listed: true,
  status: 'published',
  published_at: null,
};

function item(type: ItemType, p: Partial<Item> = {}): Item {
  return {
    id: `id-${type}`,
    slug: type,
    title: `Mục ${type}`,
    type,
    created_at: '',
    created_by: null,
    deleted_at: null,
    deleted_by: null,
    group_label: null,
    sort_order: 0,
    space_id: 'sp1',
    status: 'published',
    summary: null,
    updated_at: '',
    links: null,
    ...p,
  };
}

function Shell() {
  return <p data-testid="shell">{useIsBareShell() ? 'cả cửa sổ' : 'khung thường'}</p>;
}

function renderAt(slug: string) {
  return render(
    <MemoryRouter initialEntries={[`/s/triet/${slug}`]}>
      <Shell />
      <Routes>
        <Route
          path="/s/:spaceSlug/:itemSlug"
          element={<ItemPage access={{ space, can_view: true, reason: 'ok' }} />}
        />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  h.items = [
    item('lesson', { status: 'draft' }),
    item('pdf', { summary: 'Đề thi 2024' }),
    item('html'),
  ];
});

describe('ItemPage: điều phối theo loại mục', () => {
  it('quiz → trang quiz nhận chế độ từ danh sách mục (khỏi tải đề hai lần)', async () => {
    h.items = [item('quiz', { quizzes: { question_count: 3, modes: ['practice', 'exam'] } })];
    renderAt('quiz');
    expect(await screen.findByText('Quiz practice+exam')).toBeInTheDocument();
  });

  it('bài đã nộp mở từ /me: đường dẫn đầu trang về /me; mở chỗ khác hay sang màn khác: về không gian', async () => {
    h.items = [item('quiz', { quizzes: { question_count: 3, modes: ['exam'] } })];
    const first = renderAt('quiz?view=history&exam=e1&from=me');
    expect(screen.getByRole('link', { name: 'Tiến độ của tôi' })).toHaveAttribute('href', '/me');
    first.unmount();
    for (const search of ['?view=history&exam=e1', '?view=setup&from=me', '']) {
      const { unmount } = renderAt(`quiz${search}`);
      expect(screen.getByRole('link', { name: 'Triết học' })).toHaveAttribute('href', '/s/triet');
      unmount();
    }
  });

  it('bài học → trình đọc bài học (tự vẽ tiêu đề)', async () => {
    renderAt('lesson');
    expect(await screen.findByText('Bài học id-lesson · Mục lesson · nháp')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1 })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Triết học' })).toHaveAttribute('href', '/s/triet');
  });

  it('PDF → trình xem phủ cả cửa sổ, có đường về không gian (kể cả lúc đang tải)', async () => {
    const { rerender } = renderAt('pdf');
    expect(screen.getByTestId('shell')).toHaveTextContent('cả cửa sổ');
    expect(await screen.findByText('PDF id-pdf · Mục pdf')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Quay lại Triết học' })).toHaveAttribute(
      'href',
      '/s/triet',
    );
    rerender(<Shell />);
    expect(screen.getByTestId('shell')).toHaveTextContent('khung thường');
  });

  it('HTML → khung trang HTML', async () => {
    renderAt('html');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Mục html');
    expect(await screen.findByText('HTML id-html · Mục html')).toBeInTheDocument();
  });

  it('không còn trạng thái "Sắp có" cho loại nào', async () => {
    for (const slug of ['lesson', 'pdf', 'html']) {
      const { unmount } = renderAt(slug);
      await screen.findByText(/id-/);
      expect(screen.queryByText('Sắp có')).not.toBeInTheDocument();
      unmount();
    }
  });
});
