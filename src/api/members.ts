import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { ApiError } from './errors';
import { queryKeys } from './keys';
import { callRpc } from './untyped';

// Thành viên không gian (011_editor_members). RPC chưa có trong database.types.ts: gọi qua
// callRpc, mọi kết quả jsonb đi qua zod.

export type MemberRole = 'viewer' | 'editor';

const memberSchema = z.object({
  user_id: z.string(),
  display_name: z.string(),
  /** Chỉ admin nhận email. */
  email: z.string().nullable().optional(),
  /** 'owner' = chủ không gian (quyền ngầm định, không gỡ được). */
  role: z.enum(['owner', 'editor', 'viewer']),
  /** Vai trò tài khoản (profiles.role). Chỉ admin nhận; người khác nhận null. */
  account_role: z.enum(['member', 'editor', 'admin']).nullable().optional(),
  /** Chỉ admin nhận; người khác nhận null. */
  disabled: z.boolean().nullable().optional(),
  created_at: z.string().nullable().optional(),
});

export type SpaceMember = z.infer<typeof memberSchema>;

const membersSchema = z.array(memberSchema);

export async function listSpaceMembers(spaceId: string): Promise<SpaceMember[]> {
  const data = await callRpc('list_space_members', { p_space_id: spaceId });
  const parsed = membersSchema.safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input', undefined, { cause: parsed.error });
  return parsed.data;
}

export function useSpaceMembers(spaceId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.spaces.members(spaceId),
    queryFn: () => listSpaceMembers(spaceId),
    enabled: enabled && spaceId !== '',
  });
}

const addResultSchema = z.object({
  status: z.enum(['added', 'updated', 'not_found', 'not_editor_account', 'is_owner']),
  user_id: z.string().optional(),
});

export type AddMemberResult = z.infer<typeof addResultSchema>;

export interface AddMemberInput {
  spaceId: string;
  email: string;
  role: MemberRole;
}

/** Thêm theo email (khớp đúng, không phân biệt hoa thường). Không tìm thấy… là kết quả, không ném. */
export async function addSpaceMember(input: AddMemberInput): Promise<AddMemberResult> {
  const data = await callRpc('add_space_member', {
    p_space_id: input.spaceId,
    p_email: input.email.trim(),
    p_role: input.role,
  });
  const parsed = addResultSchema.safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input', undefined, { cause: parsed.error });
  return parsed.data;
}

export async function setSpaceMemberRole(input: {
  spaceId: string;
  userId: string;
  role: MemberRole;
}): Promise<void> {
  await callRpc('set_space_member_role', {
    p_space_id: input.spaceId,
    p_user_id: input.userId,
    p_role: input.role,
  });
}

export async function removeSpaceMember(input: { spaceId: string; userId: string }): Promise<void> {
  await callRpc('remove_space_member', { p_space_id: input.spaceId, p_user_id: input.userId });
}

/** Mutation thành viên của một không gian: tự làm mới danh sách (và quyền, nếu người xem đổi). */
export function useMemberMutations(spaceId: string) {
  const qc = useQueryClient();
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: queryKeys.spaces.members(spaceId) });
    void qc.invalidateQueries({ queryKey: queryKeys.spaces.rights(spaceId) });
  };
  return {
    add: useMutation({ mutationFn: addSpaceMember, onSuccess: invalidate }),
    setRole: useMutation({ mutationFn: setSpaceMemberRole, onSuccess: invalidate }),
    // Gỡ hỏng vì người đó đã bị gỡ (not_found) cũng làm mới để danh sách khớp server.
    remove: useMutation({ mutationFn: removeSpaceMember, onSettled: invalidate }),
  };
}
