import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Space } from '../../../api/spaces';
import { ToastProvider } from '../../../components/ui';
import { AccessTab } from './AccessTab';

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

interface HasPasswordState {
  data: boolean | undefined;
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
}

let hasPassword: HasPasswordState;
let rights: { canEdit: boolean; canManage: boolean } | undefined = {
  canEdit: true,
  canManage: true,
};
let rightsError = false;
const refetchRights = vi.fn<() => Promise<unknown>>(() => Promise.resolve());
const refetch = vi.fn<() => Promise<unknown>>(() => Promise.resolve());
const setPasswordAsync = vi.fn<(vars: unknown) => Promise<void>>(() => Promise.resolve());

vi.mock('../../../api/spaces', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/spaces')>();
  return {
    ...actual,
    useSpaceHasPassword: () => ({ ...hasPassword, refetch }),
    useSpaceRights: () => ({
      data: rights,
      isPending: false,
      isError: rightsError,
      isFetching: false,
      refetch: refetchRights,
    }),
    useSpaceMutations: () => ({
      update: { mutateAsync: vi.fn<() => Promise<void>>(), isPending: false },
      setPassword: { mutateAsync: setPasswordAsync, isPending: false },
    }),
  };
});

function renderTab() {
  return render(
    <ToastProvider>
      <AccessTab space={space} />
    </ToastProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  hasPassword = { data: undefined, isPending: true, isError: false, isFetching: true };
  rights = { canEdit: true, canManage: true };
  rightsError = false;
});

describe('AccessTab – mật khẩu', () => {
  it('đang kiểm tra mật khẩu: chưa cho đặt / đổi', async () => {
    const user = userEvent.setup();
    renderTab();
    expect(screen.getByText('Đang kiểm tra mật khẩu')).toBeInTheDocument();
    const submit = screen.getByRole('button', { name: /Đặt mật khẩu/ });
    expect(submit).toBeDisabled();
    await user.type(screen.getByLabelText('Mật khẩu', { selector: 'input' }), 'mat-khau-dai-du');
    await user.click(submit);
    expect(setPasswordAsync).not.toHaveBeenCalled();
  });

  it('kiểm tra hỏng: báo lỗi kèm nút thử lại, không coi là "chưa có mật khẩu"', async () => {
    const user = userEvent.setup();
    hasPassword = { data: undefined, isPending: false, isError: true, isFetching: false };
    renderTab();
    expect(screen.getByRole('alert')).toHaveTextContent('Không kiểm tra được mật khẩu hiện tại');
    expect(screen.queryByText('Chưa đặt')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đặt mật khẩu/ })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(refetch).toHaveBeenCalled();
  });

  it('đã có mật khẩu: đổi thì hỏi xác nhận trước', async () => {
    const user = userEvent.setup();
    hasPassword = { data: true, isPending: false, isError: false, isFetching: false };
    renderTab();
    await user.type(screen.getByLabelText('Mật khẩu mới'), 'mat-khau-dai-du');
    await user.click(screen.getByRole('button', { name: 'Đổi mật khẩu' }));
    expect(screen.getByRole('dialog', { name: 'Đổi mật khẩu?' })).toBeVisible();
    expect(setPasswordAsync).not.toHaveBeenCalled();
  });
});

describe('AccessTab – biên tập viên cùng sửa (D-36)', () => {
  it('không hỏi được quyền: báo lỗi kèm nút thử lại, không hiện biểu mẫu khoá', async () => {
    const user = userEvent.setup();
    rights = undefined;
    rightsError = true;
    renderTab();
    expect(screen.getByRole('alert')).toBeVisible();
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(refetchRights).toHaveBeenCalled();
  });

  it('thấy cài đặt nhưng mọi ô bị khoá, không có nút lưu, không đặt được mật khẩu', () => {
    rights = { canEdit: true, canManage: false };
    hasPassword = { data: true, isPending: false, isError: false, isFetching: false };
    renderTab();
    expect(screen.getByRole('note')).toHaveTextContent(
      'Chỉ chủ không gian hoặc admin đổi được mức truy cập',
    );
    for (const radio of screen.getAllByRole('radio')) expect(radio).toBeDisabled();
    expect(screen.getByRole('radio', { name: /Được mời/ })).toBeInTheDocument();
    for (const sw of screen.getAllByRole('switch')) expect(sw).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Lưu thay đổi' })).not.toBeInTheDocument();
    // Vẫn thấy trạng thái mật khẩu, nhưng không có ô đặt / đổi.
    expect(screen.getByText('Đã đặt')).toBeVisible();
    expect(screen.queryByLabelText('Mật khẩu mới')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Đổi mật khẩu' })).not.toBeInTheDocument();
  });

  it('chủ không gian / admin: có mức "Được mời" và sửa được', () => {
    hasPassword = { data: true, isPending: false, isError: false, isFetching: false };
    renderTab();
    expect(screen.queryByRole('note')).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Được mời/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Lưu thay đổi' })).toBeInTheDocument();
  });
});
