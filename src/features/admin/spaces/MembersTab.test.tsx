import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AddMemberInput, AddMemberResult, SpaceMember } from '../../../api/members';
import type { Space } from '../../../api/spaces';
import { ToastProvider } from '../../../components/ui';
import { addResultMessage, MembersTab } from './MembersTab';

const space = {
  id: 'sp1',
  slug: 'lop-k1',
  title: 'Lớp K1',
  visibility: 'restricted',
  owner_id: 'owner',
} as Space;

const MEMBERS: SpaceMember[] = [
  { user_id: 'owner', display_name: 'Chủ Nhân', email: null, role: 'owner', created_at: null },
  { user_id: 'u2', display_name: 'Bình', email: null, role: 'editor', created_at: '2026-12-01' },
  { user_id: 'u3', display_name: 'Chi', email: null, role: 'viewer', created_at: '2026-12-02' },
];

const h = vi.hoisted(() => ({
  rights: { canEdit: true, canManage: true },
  members: [] as SpaceMember[],
  add: null as unknown as (input: AddMemberInput) => Promise<AddMemberResult>,
  setRole: null as unknown as (input: unknown, opts: unknown) => void,
  remove: null as unknown as (input: unknown) => Promise<void>,
}));

vi.mock('../../../api/spaces', () => ({
  useSpaceRights: () => ({ data: h.rights, isPending: false, isError: false }),
}));

vi.mock('../../../api/members', () => ({
  useSpaceMembers: () => ({ data: h.members, isPending: false, isError: false }),
  useMemberMutations: () => ({
    add: { mutateAsync: h.add, isPending: false },
    setRole: { mutate: h.setRole, isPending: false },
    remove: { mutateAsync: h.remove, isPending: false },
  }),
}));

vi.mock('../../../auth/AuthContext', () => ({ useAuth: () => ({ user: { id: 'owner' } }) }));

beforeEach(() => {
  h.rights = { canEdit: true, canManage: true };
  h.members = MEMBERS;
  h.add = vi
    .fn<(input: AddMemberInput) => Promise<AddMemberResult>>()
    .mockResolvedValue({ status: 'added', user_id: 'u9' });
  h.setRole = vi.fn<(input: unknown, opts: unknown) => void>();
  h.remove = vi.fn<(input: unknown) => Promise<void>>().mockResolvedValue(undefined);
});

function renderTab(s: Space = space) {
  return render(
    <ToastProvider>
      <MembersTab space={s} />
    </ToastProvider>,
  );
}

describe('MembersTab', () => {
  it('chủ / admin: thêm theo email, chủ không gian không gỡ được', async () => {
    const user = userEvent.setup();
    renderTab();
    const list = screen.getByRole('list', { name: 'Danh sách thành viên' });
    const rows = within(list).getAllByRole('listitem');
    expect(rows).toHaveLength(3);
    expect(within(rows[0]!).getByText('Chủ không gian')).toBeVisible();
    expect(within(rows[0]!).getByText('(bạn)')).toBeVisible();
    expect(within(rows[0]!).queryByRole('button', { name: /Gỡ/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gỡ Bình khỏi không gian' })).toBeVisible();

    await user.type(screen.getByRole('textbox', { name: /Email tài khoản/ }), ' moi@vidu.vn ');
    await user.click(screen.getByRole('button', { name: 'Thêm' }));
    expect(h.add).toHaveBeenCalledWith({ spaceId: 'sp1', email: 'moi@vidu.vn', role: 'viewer' });
    expect(await screen.findByText('Đã thêm moi@vidu.vn.')).toBeVisible();
  });

  it('email trống: báo ngay dưới ô, không gọi server', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole('button', { name: 'Thêm' }));
    expect(screen.getByText('Nhập email tài khoản.')).toBeVisible();
    expect(h.add).not.toHaveBeenCalled();
  });

  it('không tìm thấy tài khoản: lỗi của ô email, giữ chữ', async () => {
    const user = userEvent.setup();
    h.add = vi
      .fn<(input: AddMemberInput) => Promise<AddMemberResult>>()
      .mockResolvedValue({ status: 'not_found' });
    renderTab();
    const input = screen.getByRole('textbox', { name: /Email tài khoản/ });
    await user.type(input, 'ai@vidu.vn');
    await user.click(screen.getByRole('button', { name: 'Thêm' }));
    expect(
      await screen.findByText('Không có tài khoản đang hoạt động nào dùng email này.'),
    ).toBeVisible();
    expect(input).toHaveValue('ai@vidu.vn');
  });

  it('gỡ thành viên cần xác nhận', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole('button', { name: 'Gỡ Chi khỏi không gian' }));
    const dialog = screen.getByRole('dialog', { name: 'Gỡ Chi khỏi không gian?' });
    await user.click(within(dialog).getByRole('button', { name: 'Gỡ' }));
    expect(h.remove).toHaveBeenCalledWith({ spaceId: 'sp1', userId: 'u3' });
  });

  it('biên tập viên cùng sửa: chỉ xem danh sách, không thêm / đổi / gỡ', () => {
    h.rights = { canEdit: true, canManage: false };
    renderTab();
    expect(screen.getByText(/Chỉ chủ không gian hoặc admin thêm/)).toBeVisible();
    expect(screen.queryByRole('textbox', { name: /Email tài khoản/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Gỡ/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('combobox', { name: /Vai trò của/ })).not.toBeInTheDocument();
    expect(screen.getByText('Cùng sửa')).toBeVisible();
    expect(screen.getByText('Được xem')).toBeVisible();
  });

  it('chưa mời ai: hiện chủ và trạng thái trống; mức không phải "Được mời" thì nhắc', () => {
    h.members = [MEMBERS[0]!];
    renderTab({ ...space, visibility: 'public' } as Space);
    expect(screen.getByText('Chưa mời ai')).toBeVisible();
    expect(screen.getByText(/không ở mức "Được mời"/)).toBeVisible();
  });
});

describe('addResultMessage', () => {
  it('mỗi trạng thái có thông báo riêng; chỉ added / updated là thành công', () => {
    expect(addResultMessage({ status: 'added' }, 'a@b.vn')).toEqual({
      ok: true,
      text: 'Đã thêm a@b.vn.',
    });
    expect(addResultMessage({ status: 'updated' }, 'a@b.vn').ok).toBe(true);
    expect(addResultMessage({ status: 'not_editor_account' }, 'a@b.vn')).toEqual({
      ok: false,
      text: expect.stringContaining('chưa phải biên tập viên') as unknown as string,
    });
    expect(addResultMessage({ status: 'is_owner' }, 'a@b.vn').ok).toBe(false);
    expect(addResultMessage({ status: 'not_found' }, 'a@b.vn').ok).toBe(false);
  });
});
