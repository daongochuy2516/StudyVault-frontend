import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../api/errors';
import type { Space } from '../../../api/spaces';
import { ToastProvider } from '../../../components/ui';
import SpaceEditorPage from './SpaceEditorPage';

const space: Space = {
  id: 'sp1',
  slug: 'triet-k1',
  title: 'Triết học',
  description_md: null,
  cover_path: null,
  accent: 'indigo',
  icon: null,
  visibility: 'password',
  members_skip_password: true,
  allow_duplicate: false,
  listed: true,
  status: 'draft',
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

type MutateOpts = { onSuccess?: () => void; onError?: (e: unknown) => void };
const h = vi.hoisted(() => ({ rights: { canEdit: true, canManage: true } }));
const publishMutate = vi.fn<(vars: unknown, opts: MutateOpts) => void>();
const stub = () => ({
  mutate: vi.fn<() => void>(),
  mutateAsync: vi.fn<() => Promise<void>>(),
  isPending: false,
});

vi.mock('../../../api/spaces', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/spaces')>();
  return {
    ...actual,
    useAdminSpace: () => ({ data: space, isPending: false, isError: false }),
    useSpaceHasPassword: () => ({ data: false, isPending: false }),
    useSpaceRights: () => ({ data: h.rights, isPending: false, isError: false }),
    useSpaceMutations: () => ({
      publish: { mutate: publishMutate, isPending: false },
      update: stub(),
      setPassword: stub(),
      remove: stub(),
      create: stub(),
      reorder: stub(),
    }),
  };
});

vi.mock('../../../api/items', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/items')>();
  return {
    ...actual,
    useSpaceItems: () => ({ data: [], isPending: false, isError: false }),
    useItemMutations: () => ({ reorder: stub(), update: stub(), remove: stub(), saveLink: stub() }),
  };
});

vi.mock('../../../api/files', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/files')>();
  return { ...actual, useUploadFile: () => stub(), useDeleteFiles: () => stub() };
});

function Location() {
  const loc = useLocation();
  return <output data-testid="loc">{loc.search}</output>;
}

function renderAt(url: string) {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route
            path="/admin/spaces/:spaceId"
            element={
              <>
                <SpaceEditorPage />
                <Location />
              </>
            }
          />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

vi.mock('../../../api/members', () => ({
  useSpaceMembers: () => ({ data: [], isPending: false, isError: false }),
  useMemberMutations: () => ({ add: stub(), setRole: stub(), remove: stub() }),
}));

vi.mock('../../../auth/AuthContext', () => ({ useAuth: () => ({ user: { id: 'me' } }) }));

beforeEach(() => {
  vi.clearAllMocks();
  h.rights = { canEdit: true, canManage: true };
});

describe('SpaceEditorPage', () => {
  it('tab đọc từ URL và đổi tab ghi lại lên URL', async () => {
    const user = userEvent.setup();
    renderAt('/admin/spaces/sp1?tab=items');
    expect(screen.getByRole('tab', { name: 'Mục' })).toHaveAttribute('aria-selected', 'true');
    await user.click(screen.getByRole('tab', { name: 'Truy cập' }));
    expect(screen.getByTestId('loc')).toHaveTextContent('?tab=access');
    expect(screen.getByText('Ai xem được')).toBeVisible();
    await user.click(screen.getByRole('tab', { name: 'Thông tin' }));
    expect(screen.getByTestId('loc')).toHaveTextContent(/^$/);
  });

  it('chuyển tab không làm mất thay đổi chưa lưu', async () => {
    const user = userEvent.setup();
    renderAt('/admin/spaces/sp1');
    const title = screen.getByRole('textbox', { name: /Tiêu đề/ });
    await user.clear(title);
    await user.type(title, 'Triết học mới');
    await user.click(screen.getByRole('tab', { name: 'Truy cập' }));
    await user.click(screen.getByRole('tab', { name: 'Thông tin' }));
    expect(screen.getByRole('textbox', { name: /Tiêu đề/ })).toHaveValue('Triết học mới');
    expect(screen.getByRole('button', { name: 'Lưu thay đổi' })).toBeEnabled();
  });

  it('xuất bản khi thiếu mật khẩu: báo lỗi và chuyển sang tab Truy cập', async () => {
    const user = userEvent.setup();
    publishMutate.mockImplementation((_vars, opts) =>
      opts.onError?.(new ApiError('password_required')),
    );
    renderAt('/admin/spaces/sp1');
    await user.click(screen.getByRole('button', { name: 'Xuất bản' }));
    expect(publishMutate).toHaveBeenCalledWith({ id: 'sp1', publish: true }, expect.anything());
    expect(
      await screen.findByText('Đặt mật khẩu trước khi xuất bản không gian có mật khẩu.'),
    ).toBeVisible();
    expect(screen.getByRole('tab', { name: 'Truy cập' })).toHaveAttribute('aria-selected', 'true');
    // Tab Truy cập nhắc đặt mật khẩu và hiện khối mật khẩu.
    expect(screen.getByText(/chưa có mật khẩu/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Đặt mật khẩu' })).toBeVisible();
  });
});

const NOT_FOUND_TITLE = 'Không tìm thấy không gian';

describe('SpaceEditorPage – quyền (D-36)', () => {
  it('biên tập viên cùng sửa: không có tab Xoá, có Thành viên, nút xuất bản bị khoá', () => {
    h.rights = { canEdit: true, canManage: false };
    renderAt('/admin/spaces/sp1');
    const tabs = screen.getAllByRole('tab').map((x) => x.textContent);
    expect(tabs).toEqual([
      'Thông tin',
      'Mục',
      'Ảnh',
      'Truy cập',
      'Thành viên',
      'Nhật ký',
      'Lượt xem',
    ]);
    expect(screen.getByRole('button', { name: 'Xuất bản' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Xuất bản' }).parentElement).toHaveAttribute(
      'data-tooltip',
      'Chỉ chủ không gian hoặc admin',
    );
  });

  it('?tab=danger khi không có quyền quản lý: về tab đầu', () => {
    h.rights = { canEdit: true, canManage: false };
    renderAt('/admin/spaces/sp1?tab=danger');
    expect(screen.getByRole('tab', { name: 'Thông tin' })).toHaveAttribute('aria-selected', 'true');
  });

  it('chủ không gian / admin: đủ tab, xuất bản được', () => {
    renderAt('/admin/spaces/sp1');
    expect(screen.getByRole('tab', { name: 'Thành viên' })).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Nguy hiểm' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Xuất bản' })).toBeEnabled();
  });

  it('đọc được dòng nhưng không sửa được: như không tồn tại', () => {
    h.rights = { canEdit: false, canManage: false };
    renderAt('/admin/spaces/sp1');
    expect(screen.queryByRole('tablist')).not.toBeInTheDocument();
    expect(screen.getByText(NOT_FOUND_TITLE)).toBeVisible();
  });
});
