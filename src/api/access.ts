import { useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { ensureSession } from './auth';
import { db } from './client';
import { ApiError, fromPostgrest } from './errors';
import { queryKeys } from './keys';

const unlockSchema = z.object({
  ok: z.boolean(),
  reason: z.enum(['ok', 'wrong_password', 'rate_limited', 'not_found']),
  expires_at: z.string().optional(),
  retry_at: z.string().optional(),
  remaining: z.number().optional(),
});
export type UnlockResult = z.infer<typeof unlockSchema>;

/** Mở khoá không gian có mật khẩu (D-06): chưa có phiên thì tạo phiên ẩn danh trước. */
export async function unlockSpace(
  spaceId: string,
  password: string,
  captchaToken?: string,
): Promise<UnlockResult> {
  await ensureSession(captchaToken);
  const { data, error } = await db().rpc('unlock_space', {
    p_space_id: spaceId,
    p_password: password,
  });
  if (error) throw fromPostgrest(error);
  const parsed = unlockSchema.safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input', undefined, { cause: parsed.error });
  return parsed.data;
}

export function useUnlockSpace(slug: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      spaceId,
      password,
      captchaToken,
    }: {
      spaceId: string;
      password: string;
      captchaToken?: string;
    }) => unlockSpace(spaceId, password, captchaToken),
    onSuccess: (res) => {
      if (!res.ok) return;
      // slug = space.slug (chuẩn). Key access chuẩn hoá slug giống space_access() (keys.ts) và
      // SpaceGate chuyển URL về slug chuẩn, nên đây đúng là key trang khoá đang mở.
      void qc.invalidateQueries({ queryKey: queryKeys.spaces.access(slug) });
      void qc.invalidateQueries({ queryKey: queryKeys.items.all });
    },
  });
}
