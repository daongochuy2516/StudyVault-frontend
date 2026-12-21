import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminUser } from '../../../api/adminUsers';
import type { ProgressOverview } from '../../../api/progress';
import AdminUserDetailPage from './AdminUserDetailPage';

const h = vi.hoisted(() => ({
  progress: undefined as ProgressOverview | undefined,
  progressCalls: [] as (string | undefined)[],
}));

const USERS: AdminUser[] = [
  {
    id: 'u1',
    email: 'lan@vidu.vn',
    display_name: 'Lan Anh',
    role: 'member',
    disabled: false,
    created_at: '2026-12-01T08:00:00Z',
    last_seen_at: null,
    last_sign_in_at: null,
    invite_code: 'ABCDEFGHIJKL',
  },
];

vi.mock('../../../api/adminUsers', () => ({
  useAdminUsers: () => ({ data: USERS, isPending: false, isError: false }),
}));
vi.mock('../../../api/progress', () => ({
  useUserProgress: (id: string | undefined) => {
    h.progressCalls.push(id);
    return {
      isPending: false,
      isError: false,
      isFetching: false,
      data: h.progress,
      refetch: vi.fn<() => void>(),
    };
  },
}));

function Search() {
  return <output data-testid="search">{useLocation().search}</output>;
}

function renderPage(url: string) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Search />
      <Routes>
        <Route path="/admin/users/:userId" element={<AdminUserDetailPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('AdminUserDetailPage', () => {
  beforeEach(() => {
    h.progress = { user_id: 'u1', quizzes: [], lessons: [] };
    h.progressCalls = [];
  });

  it('tab Thông tin mặc định; đổi sang Tiến độ ghi ?tab=progress', async () => {
    const user = userEvent.setup();
    renderPage('/admin/users/u1');
    expect(screen.getByRole('heading', { level: 2, name: 'Lan Anh' })).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Thông tin' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByText('ABCD-EFGH-IJKL')).toBeVisible();
    expect(h.progressCalls).toEqual([]);

    await user.click(screen.getByRole('tab', { name: 'Tiến độ' }));
    expect(screen.getByTestId('search')).toHaveTextContent('?tab=progress');
    expect(h.progressCalls).toContain('u1');
    expect(screen.getByText('Người này chưa làm bài hay đọc bài nào')).toBeVisible();

    // Bàn phím: ← quay về tab đầu
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByRole('tab', { name: 'Thông tin' })).toHaveFocus();
    expect(screen.getByTestId('search')).toHaveTextContent('');
  });

  it('?tab=progress mở thẳng tab Tiến độ với dữ liệu của người đó', () => {
    h.progress = {
      user_id: 'u1',
      quizzes: [
        {
          item_id: 'q',
          item_slug: 'trac-nghiem',
          title: 'Trắc nghiệm ôn tập',
          space_id: 'sp',
          space_slug: 'triet-hoc',
          space_title: 'Triết học',
          question_count: 5,
          attempts: 2,
          last_score_pct: 40,
          best_score_pct: 80,
          last_finished_at: '2026-12-20T08:00:00Z',
          last_activity_at: '2026-12-20T08:00:00Z',
          wrong_remaining: 3,
          flagged: 0,
        },
      ],
      lessons: [],
    };
    renderPage('/admin/users/u1?tab=progress');
    const panel = within(screen.getByRole('tabpanel'));
    expect(panel.getByText('Trắc nghiệm ôn tập')).toBeVisible();
    expect(panel.getByText('Tốt nhất 80%')).toBeVisible();
    expect(panel.getByText(/3 câu sai còn lại/)).toBeVisible();
    // Admin xem: không có nút xoá / làm lại của người học.
    expect(panel.queryByRole('button', { name: /Xoá tiến độ/ })).not.toBeInTheDocument();
    expect(panel.queryByRole('link', { name: /Làm lại câu sai/ })).not.toBeInTheDocument();
  });

  it('không có người dùng: trạng thái trống và link quay về', () => {
    renderPage('/admin/users/khong-co');
    expect(screen.getByText('Không tìm thấy người dùng')).toBeVisible();
    expect(screen.getAllByRole('link', { name: 'Về danh sách người dùng' })[0]).toHaveAttribute(
      'href',
      '/admin/users',
    );
  });
});
