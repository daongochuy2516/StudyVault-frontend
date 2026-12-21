import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { ApiError } from './errors';
import { DELETE_BATCH, type FileArea } from './files';
import { invokeFunction } from './functions';
import { queryKeys } from './keys';
import { callRpc } from './untyped';

// Thùng rác 30 ngày (015_trash, D-42). RPC chưa có trong database.types.ts: gọi qua callRpc,
// mọi kết quả đi qua zod. Xoá ở giao diện = chuyển vào thùng rác; xoá vĩnh viễn ở /admin/trash.

/** Số ngày giữ trong thùng rác (khớp trash_retention() ở 015). */
export const TRASH_DAYS = 30;

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input', undefined, { cause: parsed.error });
  return parsed.data;
}

const trashSpaceSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  visibility: z.string(),
  status: z.string(),
  deleted_at: z.string(),
  deleted_by: z.string().nullable(),
  deleted_by_name: z.string().nullable(),
  purge_at: z.string(),
  item_count: z.number(),
});

const trashItemSchema = z.object({
  id: z.string(),
  slug: z.string(),
  title: z.string(),
  type: z.string(),
  status: z.string(),
  space_id: z.string(),
  space_slug: z.string(),
  space_title: z.string(),
  deleted_at: z.string(),
  deleted_by: z.string().nullable(),
  deleted_by_name: z.string().nullable(),
  purge_at: z.string(),
  question_count: z.number().nullable(),
});

const trashListSchema = z.object({
  spaces: z.array(trashSpaceSchema),
  items: z.array(trashItemSchema),
});

export type TrashSpace = z.infer<typeof trashSpaceSchema>;
export type TrashItem = z.infer<typeof trashItemSchema>;
export type TrashList = z.infer<typeof trashListSchema>;

/** Thùng rác của người gọi: không gian quản lý được + mục của không gian (còn sống) sửa được. */
export async function listTrash(): Promise<TrashList> {
  return parse(trashListSchema, await callRpc('list_trash', {}));
}

export function useTrash(enabled = true) {
  return useQuery({ queryKey: queryKeys.trash.list, queryFn: listTrash, enabled });
}

const purgeAtSchema = z.string();

/** Chuyển mục vào thùng rác. Gọi lại khi đã ở thùng rác: không đổi gì. Trả purge_at. */
export async function trashItem(itemId: string): Promise<string> {
  return parse(purgeAtSchema, await callRpc('trash_item', { p_item_id: itemId }));
}

/** Chuyển không gian vào thùng rác (người quản lý). Trả purge_at. */
export async function trashSpace(spaceId: string): Promise<string> {
  return parse(purgeAtSchema, await callRpc('trash_space', { p_space_id: spaceId }));
}

const restoredItemSchema = z.object({ id: z.string(), slug: z.string(), space_id: z.string() });
const restoredSpaceSchema = z.object({ id: z.string(), slug: z.string() });

export type RestoredItem = z.infer<typeof restoredItemSchema>;
export type RestoredSpace = z.infer<typeof restoredSpaceSchema>;

/** Slug mới khi khôi phục: rỗng / trùng slug cũ = giữ nguyên (gửi null). */
export function restoreSlugArg(
  newSlug: string | null | undefined,
  current?: string,
): string | null {
  const s = (newSlug ?? '').trim().toLowerCase();
  if (s === '' || s === current) return null;
  return s;
}

/** Khôi phục mục, tuỳ chọn đổi slug. Không gian còn trong thùng rác → ApiError('space_in_trash'). */
export async function restoreItem(itemId: string, newSlug?: string | null): Promise<RestoredItem> {
  const data = await callRpc('restore_item', {
    p_item_id: itemId,
    p_new_slug: restoreSlugArg(newSlug),
  });
  return parse(restoredItemSchema, data);
}

export async function restoreSpace(
  spaceId: string,
  newSlug?: string | null,
): Promise<RestoredSpace> {
  const data = await callRpc('restore_space', {
    p_space_id: spaceId,
    p_new_slug: restoreSlugArg(newSlug),
  });
  return parse(restoredSpaceSchema, data);
}

const pathsSchema = z.array(z.string());

/** Xoá vĩnh viễn mục đã ở thùng rác. Trả đường dẫn R2 đã đưa vào hàng đợi dọn. */
export async function purgeItem(itemId: string): Promise<string[]> {
  return parse(pathsSchema, await callRpc('purge_item', { p_item_id: itemId }));
}

export async function purgeSpace(spaceId: string): Promise<string[]> {
  return parse(pathsSchema, await callRpc('purge_space', { p_space_id: spaceId }));
}

// ---- Hàng đợi dọn file R2 (chỉ admin) ------------------------------------------------------

const gcRowSchema = z.object({
  // bigint: PostgREST trả số (hoặc chuỗi nếu vượt Number.MAX_SAFE_INTEGER).
  id: z.union([z.number(), z.string()]).transform((v) => Number(v)),
  area: z.enum(['content', 'public']),
  path: z.string(),
});

export type GcRow = z.infer<typeof gcRowSchema>;

export async function claimStorageGc(limit = DELETE_BATCH): Promise<GcRow[]> {
  return parse(z.array(gcRowSchema), await callRpc('claim_storage_gc', { p_limit: limit }));
}

export async function ackStorageGc(ids: readonly number[]): Promise<number> {
  if (ids.length === 0) return 0;
  return parse(z.number(), await callRpc('ack_storage_gc', { p_ids: [...ids] }));
}

export interface DrainResult {
  /** Số file đã xoá trên R2 và bỏ khỏi hàng đợi. */
  deleted: number;
  /** Số file xoá lỗi (vẫn trong hàng đợi, nhận lại được sau 15 phút, tối đa 10 lần). */
  failed: number;
}

const deleteResultSchema = z.object({ deleted: z.number().int().nonnegative() });

/** Một lời gọi Edge Function `files` action `delete`. Trả số file nó báo đã xoá. */
async function deleteBatch(area: FileArea, paths: string[]): Promise<number> {
  const res = await invokeFunction<unknown>('files', { action: 'delete', area, paths });
  return parse(deleteResultSchema, res).deleted;
}

/** Edge Function từ chối hẳn đường dẫn này (403 không có quyền xoá, 400 đường dẫn sai). */
function isRejected(error: unknown): boolean {
  return error instanceof ApiError && (error.status === 403 || error.status === 400);
}

/**
 * Xoá một nhóm dòng cùng khu, trả id các dòng chắc chắn đã xoá trên R2.
 * Edge Function từ chối cả lô (403 / 400) khi chỉ một đường dẫn không hợp lệ, và trả 200 với
 * `deleted` nhỏ hơn số đường dẫn khi R2 lỗi một phần mà không nói đường dẫn nào. Hai trường hợp
 * đó thử lại từng đường dẫn: dòng xoá được thì xác nhận, dòng bị từ chối nằm lại hàng đợi (thành
 * dòng chết sau 10 lần nhận), lỗi khác (mạng, 401, 5xx) thì dừng nhóm này.
 */
async function deleteRows(area: FileArea, rows: readonly GcRow[]): Promise<number[]> {
  try {
    const n = await deleteBatch(
      area,
      rows.map((r) => r.path),
    );
    if (n >= rows.length) return rows.map((r) => r.id);
  } catch (e) {
    if (!isRejected(e)) return [];
  }
  if (rows.length === 1) return [];
  const done: number[] = [];
  for (const row of rows) {
    try {
      if ((await deleteBatch(area, [row.path])) >= 1) done.push(row.id);
    } catch (e) {
      if (!isRejected(e)) break;
    }
  }
  return done;
}

function chunk<T>(list: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/**
 * Dọn hàng đợi: nhận một lô, xoá trên R2 theo khu (Edge Function `files`), chỉ xác nhận dòng
 * đã xoá được. Dòng lỗi để nguyên (claim_storage_gc nhận lại sau 15 phút). Tối đa `maxRounds` lô.
 */
export async function drainStorageGc(
  opts: { batch?: number; maxRounds?: number } = {},
): Promise<DrainResult> {
  const batch = opts.batch ?? DELETE_BATCH;
  const maxRounds = opts.maxRounds ?? 5;
  let deleted = 0;
  let failed = 0;
  for (let round = 0; round < maxRounds; round++) {
    const rows = await claimStorageGc(batch);
    if (rows.length === 0) break;
    const done: number[] = [];
    const byArea = new Map<FileArea, GcRow[]>();
    for (const row of rows) byArea.set(row.area, [...(byArea.get(row.area) ?? []), row]);
    for (const [area, list] of byArea) {
      for (const part of chunk(list, DELETE_BATCH)) done.push(...(await deleteRows(area, part)));
    }
    if (done.length > 0) await ackStorageGc(done);
    deleted += done.length;
    failed += rows.length - done.length;
    // Lô cuối (ít hơn batch) hoặc lô lỗi hết: dừng, tránh vòng lặp với dòng đang chờ 15 phút.
    if (rows.length < batch || done.length === 0) break;
  }
  return { deleted, failed };
}

export function useDrainStorageGc() {
  return useMutation({ mutationFn: () => drainStorageGc() });
}

// ---- Mutation ------------------------------------------------------------------------------

/** Mọi key bị ảnh hưởng khi một mục / không gian vào hoặc ra khỏi thùng rác. */
export function invalidateTrashData(qc: QueryClient) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: queryKeys.trash.all }),
    qc.invalidateQueries({ queryKey: queryKeys.items.all }),
    qc.invalidateQueries({ queryKey: queryKeys.spaces.all }),
    qc.invalidateQueries({ queryKey: queryKeys.progress.all }),
  ]);
}

export function useTrashMutations() {
  const qc = useQueryClient();
  const invalidate = () => void invalidateTrashData(qc);
  return {
    restoreItem: useMutation({
      mutationFn: ({ id, slug }: { id: string; slug?: string | null }) => restoreItem(id, slug),
      onSuccess: invalidate,
    }),
    restoreSpace: useMutation({
      mutationFn: ({ id, slug }: { id: string; slug?: string | null }) => restoreSpace(id, slug),
      onSuccess: invalidate,
    }),
    purgeItem: useMutation({
      mutationFn: (id: string) => purgeItem(id),
      onSuccess: (_paths, id) => {
        void qc.invalidateQueries({ queryKey: queryKeys.trash.all });
        qc.removeQueries({ queryKey: queryKeys.items.detail(id) });
        qc.removeQueries({ queryKey: queryKeys.quizzes.detail(id) });
        qc.removeQueries({ queryKey: queryKeys.lessons.detail(id) });
        qc.removeQueries({ queryKey: queryKeys.itemFiles.detail(id) });
      },
    }),
    purgeSpace: useMutation({
      mutationFn: (id: string) => purgeSpace(id),
      onSuccess: (_paths, id) => {
        void qc.invalidateQueries({ queryKey: queryKeys.trash.all });
        void qc.invalidateQueries({ queryKey: queryKeys.spaces.admin });
        qc.removeQueries({ queryKey: queryKeys.spaces.detail(id) });
        qc.removeQueries({ queryKey: queryKeys.items.bySpace(id) });
      },
    }),
  };
}
