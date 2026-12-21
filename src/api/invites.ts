import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import type { Tables } from '../lib/database.types';
import { db } from './client';
import { ApiError, fromPostgrest } from './errors';
import { queryKeys } from './keys';

const checkSchema = z.object({
  valid: z.boolean(),
  reason: z.enum(['ok', 'not_found', 'expired', 'used_up', 'revoked', 'signup_disabled']),
});
export type InviteCheck = z.infer<typeof checkSchema>;

/** Kiểm sớm ở /signup (không phải hàng rào: trigger handle_new_user mới là hàng rào). */
export async function checkInvite(code: string): Promise<InviteCheck> {
  const { data, error } = await db().rpc('check_invite', { p_code: code });
  if (error) throw fromPostgrest(error);
  const parsed = checkSchema.safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input');
  return parsed.data;
}

/** Báo sớm mã mời dùng được không (chỉ để hiển thị; lúc gửi form vẫn kiểm lại). */
export function useInviteCheck(code: string, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.inviteCheck(code),
    queryFn: () => checkInvite(code),
    enabled,
    retry: false,
    staleTime: 30_000,
  });
}

export type Invite = Tables<'invite_codes'> & {
  /** Không gian người đăng ký tự được thêm vào (011). Chưa có trong kiểu sinh tự động. */
  space_id?: string | null;
  invite_redemptions: {
    user_id: string;
    redeemed_at: string;
    profiles: { display_name: string; email: string | null } | null;
  }[];
};

export async function listInvites(): Promise<Invite[]> {
  const { data, error } = await db()
    .from('invite_codes')
    .select('*, invite_redemptions(user_id, redeemed_at, profiles(display_name, email))')
    .order('created_at', { ascending: false });
  if (error) throw fromPostgrest(error);
  return data as unknown as Invite[];
}

export function useInvites() {
  return useQuery({ queryKey: queryKeys.invites, queryFn: listInvites });
}

export interface CreateInviteInput {
  note: string | null;
  maxUses: number;
  expiresAt: string | null;
  role: 'member' | 'editor';
  /** Người đăng ký bằng mã tự vào không gian này (viewer). null / bỏ trống = không gắn. */
  spaceId?: string | null;
}

export async function createInvite(input: CreateInviteInput): Promise<string> {
  if (input.spaceId) {
    // Bản 5 tham số (011): mọi tham số bắt buộc nên phải gửi đủ, kể cả ghi chú null.
    // Kiểu sinh tự động ghi tham số là string, nhưng hàm SQL nhận null (= không ghi chú / không hạn).
    const { data, error } = await db().rpc('create_invite', {
      p_note: input.note as string,
      p_max_uses: input.maxUses,
      p_expires_at: input.expiresAt as string,
      p_role: input.role,
      p_space_id: input.spaceId,
    });
    if (error) throw fromPostgrest(error);
    const parsed = z.string().safeParse(data);
    if (!parsed.success) throw new ApiError('invalid_input', undefined, { cause: parsed.error });
    return parsed.data;
  }
  // Không gắn không gian: bản 4 tham số (chạy cả trước và sau 011).
  const { data, error } = await db().rpc('create_invite', {
    p_note: input.note ?? undefined,
    p_max_uses: input.maxUses,
    // null = không hạn (hàm SQL nhận null).
    p_expires_at: input.expiresAt as string,
    p_role: input.role,
  });
  if (error) throw fromPostgrest(error);
  return data;
}

export async function revokeInvite(code: string) {
  const { error } = await db().rpc('revoke_invite', { p_code: code });
  if (error) throw fromPostgrest(error);
}

/** Trạng thái hiển thị của một mã. */
export function inviteStatus(
  i: Pick<Invite, 'revoked_at' | 'expires_at' | 'used_count' | 'max_uses'>,
) {
  if (i.revoked_at) return 'revoked' as const;
  if (i.expires_at && new Date(i.expires_at) <= new Date()) return 'expired' as const;
  if (i.used_count >= i.max_uses) return 'used_up' as const;
  return 'active' as const;
}

export function inviteLink(code: string): string {
  return `${window.location.origin}/signup?code=${encodeURIComponent(code)}`;
}

export function useInviteMutations() {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: queryKeys.invites });
  return {
    create: useMutation({ mutationFn: createInvite, onSuccess: invalidate }),
    revoke: useMutation({ mutationFn: revokeInvite, onSuccess: invalidate }),
  };
}
