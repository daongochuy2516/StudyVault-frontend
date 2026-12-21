import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HomeSpace } from '../../api/spaces';
import { recordRecent } from '../space/recent';
import { HomePage } from './HomePage';

const h = vi.hoisted(() => ({
  query: {
    isPending: false,
    isError: false,
    isFetching: false,
    data: [] as HomeSpace[] | undefined,
    refetch: () => {},
  },
  isAdmin: false,
  user: null as { id: string } | null,
  status: 'ready' as 'ready' | 'loading',
  settings: undefined as { site_name: string; tagline: string | null } | null | undefined,
}));

vi.mock('../../lib/supabase', () => ({ isSupabaseConfigured: true, supabase: null }));
vi.mock('../../api/spaces', () => ({ useHomeSpaces: () => h.query }));
vi.mock('../../api/settings', () => ({ useSiteSettings: () => ({ data: h.settings }) }));
vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({
    isAdmin: h.isAdmin,
    canCreateSpace: h.isAdmin,
    user: h.user,
    status: h.status,
    isAnonymous: false,
  }),
}));

const space = (p: Partial<HomeSpace>): HomeSpace => ({
  id: 's1',
  slug: 'triet',
  title: 'Triết học',
  description_md: '**Ôn** thi [cuối kỳ](https://x.vn)',
  cover_path: null,
  accent: 'rose',
  icon: null,
  visibility: 'public',
  members_skip_password: false,
  sort_order: 0,
  published_at: null,
  status: 'published',
  item_count: 0,
  ...p,
});

function renderHome() {
  render(
    <MemoryRouter>
      <HomePage />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  localStorage.clear();
  h.isAdmin = false;
  h.user = null;
  h.status = 'ready';
  h.settings = undefined;
  h.query = { ...h.query, isPending: false, isError: false, data: [] };
});

describe('HomePage', () => {
  it('giữ tiêu đề chào mừng', () => {
    renderHome();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Chào mừng tới StudyVault');
  });

  it('rỗng: khách chỉ thấy thông báo, admin thấy nút tạo', () => {
    renderHome();
    expect(screen.getByText('Chưa có tài liệu công khai.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Tạo không gian' })).not.toBeInTheDocument();
  });

  it('admin thấy nút tạo không gian', () => {
    h.isAdmin = true;
    renderHome();
    expect(screen.getAllByRole('link', { name: 'Tạo không gian' })[0]).toHaveAttribute(
      'href',
      '/admin/spaces/new',
    );
  });

  it('thẻ không gian: link, mô tả chữ thường, huy hiệu có chữ', () => {
    h.query = {
      ...h.query,
      data: [
        space({}),
        space({
          id: 's2',
          slug: 'toan',
          title: 'Toán',
          visibility: 'password',
          description_md: null,
        }),
      ],
    };
    renderHome();
    expect(screen.getByRole('link', { name: /Triết học/ })).toHaveAttribute('href', '/s/triet');
    expect(screen.getByText('Ôn thi cuối kỳ')).toBeInTheDocument();
    expect(screen.getByText('Công khai')).toBeInTheDocument();
    expect(screen.getByText('Mật khẩu')).toBeInTheDocument();
  });

  it('lỗi tải → nút thử lại', () => {
    h.query = { ...h.query, isError: true, data: undefined };
    renderHome();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Thử lại' })).toBeInTheDocument();
  });

  it('"Tiếp tục học" hiện tối đa 3 mục gần nhất', () => {
    for (const s of ['a', 'b', 'c', 'd']) {
      recordRecent(null, {
        spaceSlug: 'triet',
        spaceTitle: 'Triết học',
        itemSlug: s,
        itemTitle: `Bài ${s}`,
        itemType: 'link',
      });
    }
    renderHome();
    const section = screen.getByRole('region', { name: 'Tiếp tục học' });
    expect(section.querySelectorAll('li')).toHaveLength(3);
  });

  it('khách không thấy "Tiếp tục học" của tài khoản', () => {
    const e = { spaceSlug: 'kin', spaceTitle: 'Kín', itemTitle: 'Bài kín', itemType: 'link' };
    recordRecent('user-a', { ...e, itemSlug: 'a' });
    renderHome();
    expect(screen.queryByRole('region', { name: 'Tiếp tục học' })).not.toBeInTheDocument();
  });

  it('"Tiếp tục học" của tài khoản đang đăng nhập', () => {
    recordRecent('user-a', {
      spaceSlug: 'kin',
      spaceTitle: 'Kín',
      itemSlug: 'a',
      itemTitle: 'Bài kín',
      itemType: 'link',
    });
    h.user = { id: 'user-a' };
    renderHome();
    expect(screen.getByRole('region', { name: 'Tiếp tục học' })).toHaveTextContent('Bài kín');
  });

  it('chưa đọc xong phiên thì chưa hiện "Tiếp tục học"', () => {
    recordRecent(null, {
      spaceSlug: 'triet',
      spaceTitle: 'Triết học',
      itemSlug: 'a',
      itemTitle: 'Bài a',
      itemType: 'link',
    });
    h.status = 'loading';
    renderHome();
    expect(screen.queryByRole('region', { name: 'Tiếp tục học' })).not.toBeInTheDocument();
  });

  it('khẩu hiệu lấy từ cài đặt trang, trống thì dùng mặc định', () => {
    h.settings = { site_name: 'Ôn Thi', tagline: 'Học mỗi ngày' };
    const { unmount } = render(
      <MemoryRouter>
        <HomePage />
      </MemoryRouter>,
    );
    expect(screen.getByText('Học mỗi ngày')).toBeInTheDocument();
    unmount();
    h.settings = { site_name: 'Ôn Thi', tagline: '  ' };
    renderHome();
    expect(screen.getByText('Quiz, bài học và tài liệu ôn thi ở một chỗ.')).toBeInTheDocument();
  });
});
