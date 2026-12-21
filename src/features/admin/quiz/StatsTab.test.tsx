import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { QuizStats } from '../../../api/progress';
import { StatsTab } from './StatsTab';
import { makeQuestion, makeQuiz } from './testing';

const h = vi.hoisted(() => ({
  data: undefined as QuizStats | undefined,
  desktop: true,
  admin: true,
  calls: [] as [string | undefined, boolean][],
}));

vi.mock('../../../api/progress', () => ({
  useQuizStats: (itemId: string | undefined, enabled: boolean) => {
    h.calls.push([itemId, enabled]);
    return {
      isPending: false,
      isError: false,
      isFetching: false,
      data: h.data,
      refetch: vi.fn<() => void>(),
    };
  },
}));
vi.mock('../../../auth/AuthContext', () => ({
  useAuth: () => ({ isAdmin: h.admin }),
}));
vi.mock('../../../components/ui', async (orig) => ({
  ...(await orig<typeof import('../../../components/ui')>()),
  useMediaQuery: () => h.desktop,
}));

const quiz = makeQuiz([makeQuestion('q1', { number: 1 }), makeQuestion('q2', { number: 2 })]);

const STATS: QuizStats = {
  quiz_id: 'item1',
  attempts: 7,
  users: 3,
  avg_score_pct: 64,
  top_wrong: [
    {
      question_id: 'q1',
      section_id: 's1',
      number: 1,
      stem_md: '**Vật chất** là gì?',
      wrong: 5,
      seen: 8,
      users_wrong_remaining: 2,
    },
  ],
  takers: [
    {
      user_id: 'u1',
      display_name: 'Lan Anh',
      email: 'lan@vidu.vn',
      attempts: 4,
      last_score_pct: 60,
      best_score_pct: 90,
      last_finished_at: '2026-12-20T08:00:00Z',
      last_activity_at: '2026-12-20T08:00:00Z',
      wrong_remaining: 3,
    },
  ],
};

function renderTab() {
  return render(
    <MemoryRouter>
      <StatsTab quiz={quiz} />
    </MemoryRouter>,
  );
}

describe('StatsTab', () => {
  beforeEach(() => {
    h.data = STATS;
    h.desktop = true;
    h.admin = true;
    h.calls = [];
  });

  it('ô số liệu, câu sai nhiều nhất, Ai đã làm (bảng trên máy tính)', () => {
    renderTab();
    expect(h.calls[0]).toEqual(['item1', true]);
    expect(screen.getByText('Lượt làm').previousSibling).toHaveTextContent('7');
    expect(screen.getByText('Người làm').previousSibling).toHaveTextContent('3');
    // Nhãn dài (≥ 640px) và nhãn ngắn (điện thoại) cùng nằm trong ô; CSS chọn cái hiện.
    const avgLabel = screen.getByText('Điểm trung bình').closest('div')!;
    expect(avgLabel.previousSibling).toHaveTextContent('64%');
    expect(within(avgLabel).getByText('Điểm TB')).toBeInTheDocument();

    const top = within(screen.getByRole('region', { name: 'Câu sai nhiều nhất' }));
    const row = within(top.getByText('Vật chất là gì?').closest('tr')!);
    expect(row.getByRole('link', { name: 'Câu 1' })).toHaveAttribute('href', '/?section=s1&q=1');
    expect(row.getByText('Phần một')).toBeVisible();
    expect(row.getByText('Sai 5/8 lần')).toBeVisible();
    expect(row.getByText('2 người còn sai')).toBeVisible();

    const takers = within(screen.getByRole('region', { name: 'Ai đã làm' }));
    expect(takers.getByRole('link', { name: 'Lan Anh' })).toHaveAttribute(
      'href',
      '/admin/users/u1?tab=progress',
    );
    const takerRow = within(takers.getByText('lan@vidu.vn').closest('tr')!);
    expect(takerRow.getByText('60%')).toBeVisible();
    expect(takerRow.getByText('90%')).toBeVisible();
  });

  it('điện thoại: thẻ thay cho bảng', () => {
    h.desktop = false;
    renderTab();
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Lan Anh' })).toBeVisible();
    expect(screen.getByText('Sai 5/8 lần')).toBeVisible();
  });

  it('chưa ai làm: trạng thái trống', () => {
    h.data = { ...STATS, attempts: 0, users: 0, avg_score_pct: null, top_wrong: [], takers: [] };
    renderTab();
    expect(screen.getByText('Chưa có ai làm quiz này')).toBeVisible();
  });

  it('nhiều người làm: hiện 20 người đầu, "Xem thêm" mở tiếp từng trang', async () => {
    const user = userEvent.setup();
    h.desktop = false;
    const base = STATS.takers[0]!;
    h.data = {
      ...STATS,
      takers: Array.from({ length: 45 }, (_, i) => ({
        ...base,
        user_id: `u${i}`,
        display_name: `Người ${i}`,
        email: null,
      })),
    };
    renderTab();
    const takers = within(screen.getByRole('region', { name: 'Ai đã làm' }));
    expect(takers.getAllByRole('link')).toHaveLength(20);
    expect(takers.queryByRole('link', { name: 'Người 20' })).not.toBeInTheDocument();

    await user.click(takers.getByRole('button', { name: 'Xem thêm (còn 25 người)' }));
    expect(takers.getAllByRole('link')).toHaveLength(40);
    await user.click(takers.getByRole('button', { name: 'Xem thêm (còn 5 người)' }));
    expect(takers.getAllByRole('link')).toHaveLength(45);
    expect(takers.queryByRole('button', { name: /Xem thêm/ })).not.toBeInTheDocument();
  });

  it('admin, quiz có lượt nhưng danh sách rỗng: "chưa có ai"', () => {
    h.data = { ...STATS, takers: [] };
    renderTab();
    const takers = within(screen.getByRole('region', { name: 'Ai đã làm' }));
    expect(takers.getByText('Chưa có ai làm quiz này')).toBeVisible();
  });

  it('người soạn không phải admin: báo chỉ admin xem được, không nói "chưa ai làm"', () => {
    h.admin = false;
    h.data = { ...STATS, takers: [] };
    renderTab();
    expect(screen.getByText('Lượt làm').previousSibling).toHaveTextContent('7');
    const takers = within(screen.getByRole('region', { name: 'Ai đã làm' }));
    expect(takers.getByText(/Chỉ admin xem được danh sách từng người làm/)).toBeVisible();
    expect(takers.queryByText('Chưa có ai làm quiz này')).not.toBeInTheDocument();
  });
});
