import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Space } from '../../../api/spaces';
import AdminSpacesPage from './AdminSpacesPage';

function makeSpace(id: string, title: string, slug: string): Space {
  return {
    id,
    slug,
    title,
    description_md: null,
    cover_path: null,
    accent: 'indigo',
    icon: null,
    visibility: 'public',
    members_skip_password: true,
    allow_duplicate: false,
    listed: true,
    status: 'published',
    published_at: null,
    grant_ttl: '30 days',
    password_version: 0,
    owner_id: null,
    sort_order: 0,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    deleted_at: null,
    deleted_by: null,
  };
}

const DEFAULT_SPACES = [
  makeSpace('s1', 'Triết học Mác – Lênin', 'triet-k1'),
  makeSpace('s2', 'Toán cao cấp', 'toan-cc'),
];
const spaces: Space[] = [...DEFAULT_SPACES];

const auth = vi.hoisted(() => ({ isAdmin: true, user: { id: 'me' }, canCreateSpace: false }));
vi.mock('../../../auth/AuthContext', () => ({ useAuth: () => auth }));

vi.mock('../../../api/spaces', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/spaces')>();
  return {
    ...actual,
    useAdminSpaces: () => ({
      data: spaces,
      isPending: false,
      isError: false,
      isFetching: false,
      refetch: vi.fn<() => void>(),
    }),
  };
});

function Location() {
  const loc = useLocation();
  return <output data-testid="loc">{loc.search}</output>;
}

function renderAt(url: string) {
  const router = createMemoryRouter(
    [
      {
        path: '/admin/spaces',
        element: (
          <>
            <AdminSpacesPage />
            <Location />
          </>
        ),
      },
      { path: '/elsewhere', element: <p>elsewhere</p> },
    ],
    { initialEntries: [url] },
  );
  render(<RouterProvider router={router} />);
  return router;
}

beforeEach(() => {
  spaces.splice(0, spaces.length, ...DEFAULT_SPACES);
  auth.isAdmin = true;
  auth.canCreateSpace = false;
});

describe('AdminSpacesPage', () => {
  it('nút nhân bản không gian: chủ luôn có; không gian người khác chỉ khi bật "Cho phép nhân bản" (025)', () => {
    auth.isAdmin = false;
    auth.canCreateSpace = true;
    spaces.splice(
      0,
      spaces.length,
      { ...makeSpace('s1', 'Của tôi', 'cua-toi'), owner_id: 'me' },
      { ...makeSpace('s2', 'Cùng sửa, tắt', 'cung-sua-tat'), owner_id: 'u2' },
      // allow_duplicate chỉ có trong database.types.ts sau gen:types (025).
      {
        ...makeSpace('s3', 'Cùng sửa, bật', 'cung-sua-bat'),
        owner_id: 'u2',
        allow_duplicate: true,
      } as Space,
    );
    renderAt('/admin/spaces');
    expect(screen.getByRole('button', { name: 'Nhân bản không gian “Của tôi”' })).toBeVisible();
    expect(
      screen.queryByRole('button', { name: 'Nhân bản không gian “Cùng sửa, tắt”' }),
    ).toBeNull();
    expect(
      screen.getByRole('button', { name: 'Nhân bản không gian “Cùng sửa, bật”' }),
    ).toBeVisible();
  });

  it('không có quyền tạo không gian thì không có nút nhân bản không gian', () => {
    renderAt('/admin/spaces');
    expect(screen.queryByRole('button', { name: /^Nhân bản không gian/ })).toBeNull();
  });

  it('admin có quyền tạo không gian: nhân bản được mọi không gian', () => {
    auth.canCreateSpace = true;
    renderAt('/admin/spaces');
    expect(screen.getAllByRole('button', { name: /^Nhân bản không gian/ })).toHaveLength(2);
  });

  it('gõ tìm kiếm giữ nguyên từng chữ, ghi lên URL và lọc danh sách', async () => {
    const user = userEvent.setup();
    renderAt('/admin/spaces');
    const box = screen.getByRole('searchbox', { name: /Tìm/ });
    await user.type(box, 'triet hoc');
    expect(box).toHaveValue('triet hoc');
    expect(screen.getByTestId('loc')).toHaveTextContent('?q=triet+hoc');
    expect(screen.getByText('Triết học Mác – Lênin')).toBeVisible();
    expect(screen.queryByText('Toán cao cấp')).not.toBeInTheDocument();
  });

  it('URL đổi từ nơi khác (Xoá bộ lọc, Quay lại) thì ô tìm kiếm đồng bộ theo', async () => {
    const user = userEvent.setup();
    const router = renderAt('/admin/spaces?q=khong-co');
    const box = screen.getByRole('searchbox', { name: /Tìm/ });
    expect(box).toHaveValue('khong-co');

    await user.click(screen.getByRole('button', { name: 'Xoá bộ lọc' }));
    expect(box).toHaveValue('');
    expect(screen.getByTestId('loc')).toHaveTextContent(/^$/);

    await user.type(box, 'toan');
    await router.navigate('/admin/spaces?q=triet');
    expect(await screen.findByDisplayValue('triet')).toBe(box);
    await router.navigate(-1);
    expect(await screen.findByDisplayValue('toan')).toBe(box);
  });
});
