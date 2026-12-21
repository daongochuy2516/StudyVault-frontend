import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createInvite } from './invites';
import { addSpaceMember, listSpaceMembers, removeSpaceMember, setSpaceMemberRole } from './members';
import { getSpaceRights, listEditableSpaces } from './spaces';

type RpcResult = { data: unknown; error: { code?: string; message?: string } | null };

const h = vi.hoisted(() => ({
  calls: [] as { fn: string; args: Record<string, unknown>; order: string[] }[],
  results: {} as Record<string, RpcResult>,
}));

// rpc(...) trả một "builder" vừa await được vừa có .order() (như PostgrestFilterBuilder).
// from(table) ghi lại chuỗi lời gọi rồi trả h.results['from:<table>'].
vi.mock('./client', () => ({
  db: () => ({
    from: (table: string) => {
      const call = {
        fn: `from:${table}`,
        args: {} as Record<string, unknown>,
        order: [] as string[],
      };
      h.calls.push(call);
      const result = h.results[call.fn] ?? { data: [], error: null };
      const builder = {
        select: () => builder,
        is(col: string, value: unknown) {
          call.args[col] = value;
          return builder;
        },
        order(col: string) {
          call.order.push(col);
          return builder;
        },
        then<T>(resolve: (r: RpcResult) => T) {
          return Promise.resolve(result).then(resolve);
        },
      };
      return builder;
    },
    rpc: (fn: string, args: Record<string, unknown>) => {
      const call = { fn, args, order: [] as string[] };
      h.calls.push(call);
      const result = h.results[fn] ?? { data: null, error: null };
      const builder = {
        order(col: string) {
          call.order.push(col);
          return builder;
        },
        then<T>(resolve: (r: RpcResult) => T) {
          return Promise.resolve(result).then(resolve);
        },
      };
      return builder;
    },
  }),
}));

beforeEach(() => {
  h.calls = [];
  h.results = {};
});

const space = {
  id: 's1',
  slug: 'lop-k1',
  title: 'Lớp K1',
  visibility: 'restricted',
  status: 'draft',
  listed: true,
  owner_id: 'u1',
  sort_order: 0,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  deleted_at: null,
  grant_ttl: '30 days',
};

describe('listEditableSpaces', () => {
  it('gọi list_editable_spaces, sắp xếp, giữ mọi cột', async () => {
    h.results.list_editable_spaces = { data: [space], error: null };
    const rows = await listEditableSpaces();
    expect(h.calls[0]).toEqual({
      fn: 'list_editable_spaces',
      args: { p_include_trashed: false },
      order: ['sort_order', 'created_at'],
    });
    expect(rows[0]).toMatchObject({ id: 's1', grant_ttl: '30 days' });
  });

  it('dữ liệu sai dạng: invalid_input', async () => {
    h.results.list_editable_spaces = { data: [{ id: 1 }], error: null };
    await expect(listEditableSpaces(true)).rejects.toMatchObject({ code: 'invalid_input' });
    expect(h.calls[0]?.args).toEqual({ p_include_trashed: true });
  });

  it('server chưa có 011 (PGRST202): đọc thẳng bảng spaces, bỏ không gian đã xoá', async () => {
    h.results.list_editable_spaces = { data: null, error: { code: 'PGRST202', message: 'x' } };
    h.results['from:spaces'] = { data: [space], error: null };
    const rows = await listEditableSpaces();
    expect(rows).toEqual([space]);
    expect(h.calls[1]).toEqual({
      fn: 'from:spaces',
      args: { deleted_at: null },
      order: ['sort_order', 'created_at'],
    });
  });

  it('PGRST202 khi hỏi thùng rác, hoặc lỗi khác: ném ApiError', async () => {
    h.results.list_editable_spaces = { data: null, error: { code: 'PGRST202', message: 'x' } };
    await expect(listEditableSpaces(true)).rejects.toBeTruthy();
    h.results.list_editable_spaces = { data: null, error: { code: '42501', message: 'forbidden' } };
    await expect(listEditableSpaces()).rejects.toBeTruthy();
    expect(h.calls.filter((c) => c.fn === 'from:spaces')).toHaveLength(0);
  });
});

describe('getSpaceRights', () => {
  const fns = () => h.calls.map((c) => c.fn).sort();

  it('người sửa (không quản lý): hỏi thêm can_duplicate_space', async () => {
    h.results.can_edit_space = { data: true, error: null };
    h.results.can_manage_space = { data: false, error: null };
    h.results.can_duplicate_space = { data: true, error: null };
    await expect(getSpaceRights('s1')).resolves.toEqual({
      canEdit: true,
      canManage: false,
      canDuplicate: true,
    });
    expect(fns()).toEqual(['can_duplicate_space', 'can_edit_space', 'can_manage_space']);
    h.results.can_duplicate_space = { data: false, error: null };
    await expect(getSpaceRights('s1')).resolves.toMatchObject({ canDuplicate: false });
  });

  it('người quản lý luôn nhân bản được, không hỏi can_duplicate_space', async () => {
    h.results.can_edit_space = { data: true, error: null };
    h.results.can_manage_space = { data: true, error: null };
    await expect(getSpaceRights('s1')).resolves.toEqual({
      canEdit: true,
      canManage: true,
      canDuplicate: true,
    });
    expect(fns()).toEqual(['can_edit_space', 'can_manage_space']);
  });

  it('không sửa được thì cũng không quản lý / nhân bản được', async () => {
    h.results.can_edit_space = { data: false, error: null };
    h.results.can_manage_space = { data: true, error: null };
    h.results.can_duplicate_space = { data: true, error: null };
    await expect(getSpaceRights('s1')).resolves.toEqual({
      canEdit: false,
      canManage: false,
      canDuplicate: false,
    });
  });

  it('khách chưa đăng nhập: không gọi can_duplicate_space (chỉ cấp cho authenticated, anon bị 42501)', async () => {
    // Hồi quy: trang bài học công khai có nhúng quiz hỏi quyền cho mọi người xem.
    h.results.can_edit_space = { data: false, error: null };
    h.results.can_manage_space = { data: false, error: null };
    h.results.can_duplicate_space = { data: null, error: { code: '42501', message: 'x' } };
    await expect(getSpaceRights('s1')).resolves.toEqual({
      canEdit: false,
      canManage: false,
      canDuplicate: false,
    });
    expect(fns()).toEqual(['can_edit_space', 'can_manage_space']);
  });

  it('server chưa có 011 (PGRST202): quản lý = sửa', async () => {
    h.results.can_edit_space = { data: true, error: null };
    h.results.can_manage_space = { data: null, error: { code: 'PGRST202', message: 'x' } };
    h.results.can_duplicate_space = { data: null, error: { code: 'PGRST202', message: 'x' } };
    await expect(getSpaceRights('s1')).resolves.toEqual({
      canEdit: true,
      canManage: true,
      canDuplicate: true,
    });
  });

  it('server chưa có 025 (PGRST202): nhân bản = quản lý (luật 022)', async () => {
    h.results.can_edit_space = { data: true, error: null };
    h.results.can_manage_space = { data: false, error: null };
    h.results.can_duplicate_space = { data: null, error: { code: 'PGRST202', message: 'x' } };
    await expect(getSpaceRights('s1')).resolves.toMatchObject({ canDuplicate: false });
    h.results.can_manage_space = { data: true, error: null };
    await expect(getSpaceRights('s1')).resolves.toMatchObject({ canDuplicate: true });
  });

  it('lỗi khác của can_duplicate_space (người sửa) thì báo lỗi', async () => {
    h.results.can_edit_space = { data: true, error: null };
    h.results.can_manage_space = { data: false, error: null };
    h.results.can_duplicate_space = { data: null, error: { code: '42501', message: 'x' } };
    await expect(getSpaceRights('s1')).rejects.toMatchObject({ code: 'forbidden' });
  });
});

describe('members api', () => {
  it('listSpaceMembers kiểm dữ liệu bằng zod', async () => {
    h.results.list_space_members = {
      data: [
        { user_id: 'u1', display_name: 'An', email: null, role: 'owner', created_at: null },
        { user_id: 'u2', display_name: 'Bình', email: 'b@x.vn', role: 'viewer', created_at: 'x' },
        // Người không phải admin nhận null cho email / account_role / disabled.
        {
          user_id: 'u3',
          display_name: 'Chi',
          email: null,
          role: 'editor',
          account_role: null,
          disabled: null,
          created_at: 'x',
        },
      ],
      error: null,
    };
    const rows = await listSpaceMembers('s1');
    expect(rows.map((r) => r.role)).toEqual(['owner', 'viewer', 'editor']);
    expect(h.calls[0]?.args).toEqual({ p_space_id: 's1' });

    h.results.list_space_members = { data: [{ user_id: 'u1', role: 'chu' }], error: null };
    await expect(listSpaceMembers('s1')).rejects.toMatchObject({ code: 'invalid_input' });
  });

  it('addSpaceMember cắt khoảng trắng email, trả trạng thái', async () => {
    h.results.add_space_member = {
      data: { status: 'not_editor_account', user_id: 'u2' },
      error: null,
    };
    await expect(
      addSpaceMember({ spaceId: 's1', email: '  b@x.vn ', role: 'editor' }),
    ).resolves.toEqual({ status: 'not_editor_account', user_id: 'u2' });
    expect(h.calls[0]?.args).toEqual({ p_space_id: 's1', p_email: 'b@x.vn', p_role: 'editor' });
  });

  it('lỗi từ RPC thành ApiError có mã', async () => {
    h.results.remove_space_member = {
      data: null,
      error: { code: 'P0001', message: 'owner_implicit' },
    };
    await expect(removeSpaceMember({ spaceId: 's1', userId: 'u1' })).rejects.toMatchObject({
      code: 'owner_implicit',
    });
    h.results.add_space_member = { data: null, error: { code: '42501', message: 'forbidden' } };
    await expect(
      addSpaceMember({ spaceId: 's1', email: 'a@x.vn', role: 'viewer' }),
    ).rejects.toMatchObject({ code: 'forbidden' });
  });
});

describe('members api: đổi vai trò / gỡ', () => {
  it('setSpaceMemberRole gửi đủ tham số, lỗi thành ApiError', async () => {
    h.results.set_space_member_role = { data: null, error: null };
    await expect(
      setSpaceMemberRole({ spaceId: 's1', userId: 'u2', role: 'viewer' }),
    ).resolves.toBeUndefined();
    expect(h.calls.at(-1)).toMatchObject({
      fn: 'set_space_member_role',
      args: { p_space_id: 's1', p_user_id: 'u2', p_role: 'viewer' },
    });
    h.results.set_space_member_role = {
      data: null,
      error: { code: 'P0001', message: 'not_editor_account' },
    };
    await expect(
      setSpaceMemberRole({ spaceId: 's1', userId: 'u2', role: 'editor' }),
    ).rejects.toMatchObject({ code: 'not_editor_account' });
  });

  it('removeSpaceMember gửi đúng tham số', async () => {
    h.results.remove_space_member = { data: null, error: null };
    await expect(removeSpaceMember({ spaceId: 's1', userId: 'u3' })).resolves.toBeUndefined();
    expect(h.calls.at(-1)).toMatchObject({
      fn: 'remove_space_member',
      args: { p_space_id: 's1', p_user_id: 'u3' },
    });
  });
});

describe('createInvite', () => {
  const base = { note: null, maxUses: 3, expiresAt: null, role: 'member' as const };

  it('không gắn không gian: bản 4 tham số (không gửi p_space_id)', async () => {
    h.results.create_invite = { data: 'AAAABBBBCCCC', error: null };
    await expect(createInvite(base)).resolves.toBe('AAAABBBBCCCC');
    expect(h.calls[0]?.args).not.toHaveProperty('p_space_id');
    expect(h.calls[0]?.args.p_note).toBeUndefined();
  });

  it('gắn không gian: lỗi RPC thành ApiError, kết quả sai dạng là invalid_input', async () => {
    h.results.create_invite = { data: null, error: { code: '42501', message: 'denied' } };
    await expect(createInvite({ ...base, spaceId: 's1' })).rejects.toMatchObject({
      code: 'forbidden',
    });
    h.results.create_invite = { data: 42, error: null };
    await expect(createInvite({ ...base, spaceId: 's1' })).rejects.toMatchObject({
      code: 'invalid_input',
    });
  });

  it('gắn không gian: bản 5 tham số, gửi đủ mọi tham số', async () => {
    h.results.create_invite = { data: 'DDDDEEEEFFFF', error: null };
    await expect(createInvite({ ...base, spaceId: 's1' })).resolves.toBe('DDDDEEEEFFFF');
    expect(h.calls[0]?.args).toEqual({
      p_note: null,
      p_max_uses: 3,
      p_expires_at: null,
      p_role: 'member',
      p_space_id: 's1',
    });
  });
});
