import { useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { ApiError } from './errors';
import type { FileCopyPair } from './files';
import { queryKeys } from './keys';
import { callRpc } from './untyped';

// Nhân bản mục / không gian (018_duplicate, D-44). RPC chép dòng trong một transaction và trả các
// cặp file R2 cần chép; client chép bằng copyFiles (Edge Function `files` action `copy`) sau đó.
// Chưa có trong database.types.ts: gọi qua callRpc, kết quả đi qua zod.
// Quyền (025_fork_toggle, D-55): người quản lý không gian nguồn, hoặc người sửa được khi không gian
// bật "Cho phép nhân bản" (`can_duplicate_space`, xem SpaceRights.canDuplicate). Người sửa được nhưng
// công tắc tắt nhận `forbidden` kèm detail `duplicate_disabled`.

const pairSchema = z.object({
  from: z.string(),
  to: z.string(),
  area: z.enum(['content', 'public']),
});

const itemResultSchema = z.object({
  item_id: z.string(),
  space_id: z.string(),
  slug: z.string(),
  file_copies: z.array(pairSchema),
});

const spaceResultSchema = z.object({
  space_id: z.string(),
  slug: z.string(),
  item_count: z.number(),
  file_copies: z.array(pairSchema),
});

export type DuplicateItemResult = z.infer<typeof itemResultSchema>;
export type DuplicateSpaceResult = z.infer<typeof spaceResultSchema>;
export type { FileCopyPair };

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input', undefined, { cause: parsed.error });
  return parsed.data;
}

/** Hậu tố slug / tiêu đề gợi ý cho bản sao (server dùng cùng mặc định khi gửi null). */
export const COPY_SLUG_SUFFIX = '-ban-sao';

/** Slug gợi ý `<slug>-ban-sao`, cắt cho vừa `max` ký tự. */
export function copySlug(slug: string, max: number): string {
  const base = slug.slice(0, Math.max(1, max - COPY_SLUG_SUFFIX.length)).replace(/-+$/, '');
  return `${base}${COPY_SLUG_SUFFIX}`;
}

export interface DuplicateItemVars {
  itemId: string;
  /** Không gian đích (có thể là chính không gian của mục). */
  targetSpaceId: string;
  slug: string;
  title: string;
}

export async function duplicateItem(v: DuplicateItemVars): Promise<DuplicateItemResult> {
  const data = await callRpc('duplicate_item', {
    p_item_id: v.itemId,
    p_target_space_id: v.targetSpaceId,
    p_slug: v.slug,
    p_title: v.title,
  });
  return parse(itemResultSchema, data);
}

export interface DuplicateSpaceVars {
  spaceId: string;
  slug: string;
  title: string;
}

export async function duplicateSpace(v: DuplicateSpaceVars): Promise<DuplicateSpaceResult> {
  const data = await callRpc('duplicate_space', {
    p_space_id: v.spaceId,
    p_slug: v.slug,
    p_title: v.title,
  });
  return parse(spaceResultSchema, data);
}

/** Server từ chối vì không gian nguồn tắt "Cho phép nhân bản" (025_fork_toggle). */
export function isDuplicateDisabled(error: unknown): boolean {
  return (
    error instanceof ApiError && error.code === 'forbidden' && error.detail === 'duplicate_disabled'
  );
}

/**
 * Bị từ chối duplicate_disabled = quyền nhân bản đã cache (SpaceRights, cột allow_duplicate trong
 * danh sách không gian) cũ: hỏi lại để nút nhân bản ẩn đi.
 */
function refreshRightsOnRefusal(qc: ReturnType<typeof useQueryClient>, error: unknown) {
  if (isDuplicateDisabled(error)) void qc.invalidateQueries({ queryKey: queryKeys.spaces.all });
}

/** Nhân bản mục: làm mới danh sách mục, ảnh, bài học của không gian đích. */
export function useDuplicateItem() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: duplicateItem,
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: queryKeys.items.bySpace(r.space_id) });
      void qc.invalidateQueries({ queryKey: queryKeys.assets.bySpace(r.space_id) });
      void qc.invalidateQueries({ queryKey: queryKeys.lessons.bySpace(r.space_id) });
    },
    onError: (error) => refreshRightsOnRefusal(qc, error),
  });
}

/** Nhân bản không gian: làm mới mọi danh sách không gian. */
export function useDuplicateSpace() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: duplicateSpace,
    onSuccess: () => void qc.invalidateQueries({ queryKey: queryKeys.spaces.all }),
    onError: (error) => refreshRightsOnRefusal(qc, error),
  });
}
