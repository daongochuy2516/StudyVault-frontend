import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ExamHistory } from '../../api/exams';
import type { DeleteProgressResult, DueQuiz, ProgressOverview } from '../../api/progress';
import { ToastProvider } from '../../components/ui';
import MePage from './MePage';

const h = vi.hoisted(() => ({
  query: null as unknown as {
    isPending: boolean;
    isError: boolean;
    isFetching: boolean;
    data?: ProgressOverview;
    refetch: () => void;
  },
  remove: vi.fn<(itemId: string | null) => Promise<DeleteProgressResult>>(),
  exams: null as unknown as {
    isError: boolean;
    isFetching: boolean;
    error: unknown;
    data?: ExamHistory;
    refetch: () => void;
  },
  due: null as unknown as {
    isPending: boolean;
    isError: boolean;
    isFetching: boolean;
    data?: DueQuiz[];
    refetch: () => void;
  },
}));

// Dấu trang / ghi chú (W9) có test riêng (MyAnnotations.test.tsx); ở đây chỉ kiểm phần tiến độ.
vi.mock('../lesson/annotations/MyAnnotations', () => ({ MyAnnotationsSections: () => null }));
vi.mock('../../api/progress', () => ({
  DUE_SESSION_LIMIT: 200,
  useMyProgress: () => h.query,
  useDeleteMyProgress: () => ({ mutateAsync: h.remove }),
  useMyDueSummary: () => h.due,
}));

// Bài thi đã nộp: test riêng (PastExamPage.test.tsx); ở đây chỉ kiểm mục hiện / ẩn và link.
vi.mock('../../api/exams', () => ({ useMyExamHistory: () => h.exams }));

const ref = {
  space_id: 'sp1',
  space_slug: 'triet-hoc',
  space_title: 'Triết học Mác – Lênin',
};

const DATA: ProgressOverview = {
  user_id: 'u1',
  quizzes: [
    {
      ...ref,
      item_id: 'quiz-1',
      item_slug: 'trac-nghiem',
      title: 'Trắc nghiệm ôn tập',
      question_count: 5,
      attempts: 3,
      last_score_pct: 60,
      best_score_pct: 80,
      last_finished_at: '2026-12-20T08:00:00Z',
      last_activity_at: '2026-12-20T08:00:00Z',
      wrong_remaining: 2,
      flagged: 1,
    },
    {
      ...ref,
      item_id: 'quiz-2',
      item_slug: 'de-2',
      title: 'Đề số 2',
      question_count: 10,
      attempts: 0,
      last_score_pct: null,
      best_score_pct: null,
      last_finished_at: null,
      last_activity_at: '2026-12-19T08:00:00Z',
      wrong_remaining: 0,
      flagged: 0,
    },
  ],
  lessons: [
    {
      ...ref,
      item_id: 'les-1',
      item_slug: 'chuong-1',
      title: 'Chương 1',
      position: { heading: 'h2', ratio: 0.42 },
      completed_at: null,
      updated_at: '2026-12-20T09:00:00Z',
    },
    {
      ...ref,
      item_id: 'les-2',
      item_slug: 'chuong-2',
      title: 'Chương 2',
      position: {},
      completed_at: '2026-12-18T09:00:00Z',
      updated_at: '2026-12-18T09:00:00Z',
    },
  ],
};

const ok = (data: ProgressOverview) => ({
  isPending: false,
  isError: false,
  isFetching: false,
  data,
  refetch: vi.fn<() => void>(),
});

function renderPage() {
  return render(
    <MemoryRouter>
      <ToastProvider>
        <MePage />
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('MePage', () => {
  beforeEach(() => {
    h.query = ok(DATA);
    h.exams = {
      isError: false,
      isFetching: false,
      error: null,
      data: { total: 0, sessions: [] },
      refetch: vi.fn<() => void>(),
    };
    h.due = {
      isPending: false,
      isError: false,
      isFetching: false,
      data: [],
      refetch: vi.fn<() => void>(),
    };
    h.remove.mockReset();
    h.remove.mockResolvedValue({ attempts: 1, question_stats: 1, lesson_progress: 0 });
  });

  it('liệt kê quiz (gần nhất, tốt nhất, số lượt, câu sai còn lại) và bài đang đọc dở', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Tiến độ của tôi' })).toBeVisible();
    const quiz = screen.getByRole('link', { name: 'Trắc nghiệm ôn tập' });
    expect(quiz).toHaveAttribute('href', '/s/triet-hoc/trac-nghiem');
    const card = within(quiz.closest('li')!);
    expect(card.getByText('Gần nhất 60%')).toBeVisible();
    expect(card.getByText('Tốt nhất 80%')).toBeVisible();
    expect(card.getByText('3 lượt')).toBeVisible();
    expect(card.getByText(/2 câu sai còn lại/)).toBeVisible();
    expect(card.getByRole('link', { name: /Làm lại câu sai/ })).toHaveAttribute(
      'href',
      '/s/triet-hoc/trac-nghiem',
    );
    // Quiz chưa nộp lượt nào
    const second = within(screen.getByRole('link', { name: 'Đề số 2' }).closest('li')!);
    expect(second.getByText('Chưa nộp lượt nào')).toBeVisible();

    // Bài học: chỉ bài đang đọc dở, kèm số bài đã xong
    expect(screen.getByRole('link', { name: 'Chương 1' })).toHaveAttribute(
      'href',
      '/s/triet-hoc/chuong-1',
    );
    expect(screen.getByText('Đã đọc 42%')).toBeVisible();
    expect(screen.queryByRole('link', { name: 'Chương 2' })).not.toBeInTheDocument();
    expect(screen.getByText('Đã đọc xong 1 bài')).toBeVisible();
  });

  it('xoá tiến độ một quiz sau khi xác nhận', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: 'Xoá tiến độ của Trắc nghiệm ôn tập' }));
    const dialog = screen.getByRole('dialog', { name: 'Xoá tiến độ của “Trắc nghiệm ôn tập”?' });
    await user.click(within(dialog).getByRole('button', { name: 'Xoá tiến độ quiz này' }));
    await waitFor(() => expect(h.remove).toHaveBeenCalledWith('quiz-1'));
    expect(await screen.findByText('Đã xoá tiến độ của quiz này.')).toBeVisible();
  });

  it('xoá toàn bộ dữ liệu của tôi sau khi xác nhận', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: 'Xoá dữ liệu của tôi' }));
    const dialog = screen.getByRole('dialog', { name: 'Xoá toàn bộ tiến độ?' });
    await user.click(within(dialog).getByRole('button', { name: 'Xoá dữ liệu của tôi' }));
    await waitFor(() => expect(h.remove).toHaveBeenCalledWith(null));
    expect(await screen.findByText('Đã xoá dữ liệu tiến độ.')).toBeVisible();
  });

  it('tổng quan trống: vẫn xoá được (tiến độ ở mục đã mất quyền vẫn còn trên server)', async () => {
    const user = userEvent.setup();
    h.query = ok({ user_id: 'u1', quizzes: [], lessons: [] });
    renderPage();
    expect(screen.getByText('Bạn chưa làm quiz nào')).toBeVisible();
    expect(screen.getByText('Không có bài nào đang đọc dở')).toBeVisible();
    const button = screen.getByRole('button', { name: 'Xoá dữ liệu của tôi' });
    expect(button).toBeEnabled();
    await user.click(button);
    const dialog = screen.getByRole('dialog', { name: 'Xoá toàn bộ tiến độ?' });
    await user.click(within(dialog).getByRole('button', { name: 'Xoá dữ liệu của tôi' }));
    await waitFor(() => expect(h.remove).toHaveBeenCalledWith(null));
  });

  it('lỗi tải: thông báo và nút thử lại', async () => {
    const user = userEvent.setup();
    const refetch = vi.fn<() => void>();
    h.query = { isPending: false, isError: true, isFetching: false, refetch };
    renderPage();
    expect(screen.getByText('Không tải được tiến độ')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Thử lại/ }));
    expect(refetch).toHaveBeenCalled();
  });

  it('thẻ "Hôm nay cần ôn": quiz còn câu đến hạn, link mở màn Thiết lập với preset=due (P6-12)', () => {
    h.due = {
      isPending: false,
      isError: false,
      isFetching: false,
      data: [
        {
          quiz_id: 'quiz-9',
          item_id: 'quiz-9',
          title: 'Đề ôn chương 3',
          space_slug: 'triet-hoc',
          space_title: 'Triết học Mác – Lênin',
          item_slug: 'de-on-3',
          due: 12,
          oldest_due_at: '2026-12-19T08:00:00Z',
          total_due: 12,
          total_quizzes: 1,
        },
      ],
      refetch: vi.fn<() => void>(),
    };
    renderPage();
    const card = within(screen.getByTestId('due-today'));
    expect(card.getByRole('heading', { name: 'Hôm nay cần ôn' })).toBeVisible();
    expect(card.getByText('Tổng 12 câu ở 1 quiz')).toBeVisible();
    expect(card.getByText('12 câu')).toBeVisible();
    expect(card.getByRole('link', { name: 'Đề ôn chương 3' })).toHaveAttribute(
      'href',
      '/s/triet-hoc/de-on-3?preset=due',
    );
    expect(card.getByRole('link', { name: 'Ôn tập đến hạn: Đề ôn chương 3' })).toHaveAttribute(
      'href',
      '/s/triet-hoc/de-on-3?preset=due',
    );
  });

  it('thẻ "Hôm nay cần ôn": tổng lấy từ server, kể cả quiz ngoài 50 dòng trả về', () => {
    const row = (n: number) => ({
      quiz_id: `quiz-${n}`,
      item_id: `quiz-${n}`,
      title: `Đề ${n}`,
      space_slug: 'triet-hoc',
      space_title: 'Triết học',
      item_slug: `de-${n}`,
      due: 2,
      oldest_due_at: '2026-12-19T08:00:00Z',
      total_due: 1234,
      total_quizzes: 60,
    });
    h.due = {
      isPending: false,
      isError: false,
      isFetching: false,
      data: Array.from({ length: 50 }, (_, i) => row(i + 1)),
      refetch: vi.fn<() => void>(),
    };
    renderPage();
    const card = within(screen.getByTestId('due-today'));
    expect(
      card.getByText(/^Tổng 1[.,\s\u00a0]?234 câu ở 60 quiz \(hiện 50 quiz quá hạn lâu nhất\)$/),
    ).toBeVisible();
  });

  it('thẻ "Hôm nay cần ôn": không có câu đến hạn', () => {
    renderPage();
    expect(
      within(screen.getByTestId('due-today')).getByText('Hôm nay không có câu nào đến hạn ôn.'),
    ).toBeVisible();
  });

  it('thẻ "Hôm nay cần ôn": tải lỗi thì có nút thử lại', async () => {
    const refetch = vi.fn<() => void>();
    h.due = { isPending: false, isError: true, isFetching: false, refetch };
    renderPage();
    const card = within(screen.getByTestId('due-today'));
    expect(card.getByText('Không tải được danh sách cần ôn.')).toBeVisible();
    await userEvent.setup().click(card.getByRole('button', { name: 'Thử lại' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('bài thi đã nộp: 5 bài mới nhất, xem thêm, link mở đúng bài; chưa có bài thì không có mục', async () => {
    const user = userEvent.setup();
    const first = renderPage();
    expect(screen.queryByRole('heading', { name: 'Bài thi đã nộp' })).toBeNull();
    first.unmount();

    h.exams.data = {
      total: 9,
      sessions: Array.from({ length: 7 }, (_, i) => ({
        session_id: `s${i}`,
        quiz_id: 'quiz-1',
        item_slug: 'trac-nghiem',
        title: `Đề ${i}`,
        space_slug: 'triet-hoc',
        space_title: 'Triết học',
        submitted_at: '2026-12-20T08:00:00Z',
        score_pct: 80,
        correct: 8,
        wrong: 1,
        blank: 1,
        total: 10,
        duration_s: 65,
        late: i === 0,
        auto_submitted: false,
        time_unverified: false,
      })),
    };
    renderPage();
    const section = screen.getByRole('region', { name: 'Bài thi đã nộp' });
    expect(within(section).getAllByRole('link')).toHaveLength(5);
    const link = within(section).getByRole('link', { name: /Đề 0/ });
    expect(link).toHaveAttribute('href', '/s/triet-hoc/trac-nghiem?view=history&exam=s0&from=me');
    expect(link).toHaveTextContent('8/10 đúng · 01:05 · Triết học');
    expect(link).toHaveTextContent('Nộp trễ');
    await user.click(within(section).getByRole('button', { name: 'Xem thêm 2 bài' }));
    expect(within(section).getAllByRole('link')).toHaveLength(7);
    expect(within(section).getByText('Chỉ hiện 7 bài mới nhất trong 9 bài.')).toBeInTheDocument();
  });
});
