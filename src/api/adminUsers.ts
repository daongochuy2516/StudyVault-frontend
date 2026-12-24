import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { ApiError } from './errors';
import { invokeFunction } from './functions';
import { queryKeys } from './keys';

export type Role = 'member' | 'editor' | 'admin';

const userSchema = z.object({
  id: z.string(),
  email: z.string().nullable(),
  display_name: z.string(),
  role: z.enum(['member', 'editor', 'admin']),
  disabled: z.boolean(),
  created_at: z.string(),
  last_seen_at: z.string().nullable(),
  last_sign_in_at: z.string().nullable(),
  invite_code: z.string().nullable(),
  /** Đã xác nhận email chưa (D-70). Thiếu = Edge Function bản cũ, coi như đã xác nhận. */
  email_confirmed: z.boolean().optional(),
});
export type AdminUser = z.infer<typeof userSchema>;

export async function listUsers(): Promise<AdminUser[]> {
  const data = await invokeFunction<unknown>('admin-users', { action: 'list' });
  const parsed = z.object({ users: z.array(userSchema) }).safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input');
  return parsed.data.users;
}

export function useAdminUsers() {
  return useQuery({ queryKey: queryKeys.adminUsers, queryFn: listUsers });
}

export interface CreateUserInput {
  email: string;
  password: string;
  display_name: string;
  role: Role;
}

// ---- Mời qua email (P6-06, D-48) ---------------------------------------------------------------

const capabilitiesSchema = z.object({ smtp: z.boolean() });
export type AdminCapabilities = z.infer<typeof capabilitiesSchema>;

/** Server đã có SMTP chưa (env SMTP_CONFIGURED của Edge Function). Chưa: chỉ lấy được liên kết. */
export async function fetchCapabilities(): Promise<AdminCapabilities> {
  const data = await invokeFunction<unknown>('admin-users', { action: 'capabilities' });
  const parsed = capabilitiesSchema.safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input');
  return parsed.data;
}

export function useAdminCapabilities(enabled = true) {
  return useQuery({
    queryKey: queryKeys.adminCapabilities,
    queryFn: fetchCapabilities,
    enabled,
    staleTime: Infinity,
  });
}

export type LinkDelivery = 'email' | 'link';

const linkResultSchema = z.discriminatedUnion('delivery', [
  z.object({ delivery: z.literal('email') }),
  z.object({ delivery: z.literal('link'), link: z.url() }),
]);

const inviteResultSchema = z.intersection(
  linkResultSchema,
  z.object({ id: z.string(), email_error: z.string().optional() }),
);
export type InviteResult = z.infer<typeof inviteResultSchema>;
export type SendLinkResult = z.infer<typeof linkResultSchema>;

export interface InviteInput {
  email: string;
  display_name: string;
  role: Role;
  space_id: string | null;
  delivery: LinkDelivery;
}

export async function inviteUser(input: InviteInput): Promise<InviteResult> {
  const data = await invokeFunction<unknown>('admin-users', { action: 'invite', ...input });
  const parsed = inviteResultSchema.safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input');
  return parsed.data;
}

export async function sendWelcomeLink(input: {
  email: string;
  delivery: LinkDelivery;
}): Promise<SendLinkResult> {
  const data = await invokeFunction<unknown>('admin-users', { action: 'send-link', ...input });
  const parsed = linkResultSchema.safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input');
  return parsed.data;
}

export function useAdminUserMutations() {
  const qc = useQueryClient();
  const invalidate = () => qc.invalidateQueries({ queryKey: queryKeys.adminUsers });
  return {
    create: useMutation({
      mutationFn: (input: CreateUserInput) =>
        invokeFunction<{ id: string }>('admin-users', { action: 'create', ...input }),
      onSuccess: invalidate,
    }),
    update: useMutation({
      mutationFn: (input: { id: string; role?: Role; disabled?: boolean; display_name?: string }) =>
        invokeFunction('admin-users', { action: 'update', ...input }),
      onSuccess: invalidate,
    }),
    resetPassword: useMutation({
      mutationFn: (input: { id: string; password: string }) =>
        invokeFunction('admin-users', { action: 'reset-password', ...input }),
      // Đặt lại mật khẩu cũng xác nhận email (D-70): nhãn "Chưa xác nhận" phải mất.
      onSuccess: invalidate,
    }),
    confirmEmail: useMutation({
      mutationFn: (id: string) => invokeFunction('admin-users', { action: 'confirm-email', id }),
      onSuccess: invalidate,
    }),
    invite: useMutation({ mutationFn: inviteUser, onSuccess: invalidate }),
    sendLink: useMutation({ mutationFn: sendWelcomeLink }),
    remove: useMutation({
      mutationFn: (id: string) => invokeFunction('admin-users', { action: 'delete', id }),
      onSuccess: invalidate,
    }),
  };
}
