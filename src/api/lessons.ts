import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { computeToc, readingMinutes, SVLF_LAYOUTS, type SvlfLayout } from '../formats/svlf';
import { ApiError, fromPostgrest } from './errors';
import { createDraftItem, type DraftItemInput } from './items';
import { queryKeys } from './keys';
import { callRpc, untypedDb } from './untyped';

// Bài học (009_lessons_files): get_lesson / save_lesson. jsonb trả về luôn qua zod.

export const lessonTocEntrySchema = z.object({
  depth: z.number().int().min(1).max(6),
  text: z.string(),
  slug: z.string(),
});
export type LessonTocEntry = z.infer<typeof lessonTocEntrySchema>;

export const lessonAssetSchema = z.object({
  id: z.string(),
  name: z.string(),
  item_id: z.string().nullable(),
  storage_path: z.string(),
  mime: z.string(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
});
/** Ảnh mà thân bài gọi tới (`asset:<name>`) và người gọi xem được. */
export type LessonAsset = z.infer<typeof lessonAssetSchema>;

const lessonSourceSchema = z.looseObject({
  format: z.string().optional(),
  version: z.number().optional(),
  importedAt: z.string().optional(),
  via: z.string().optional(),
  template: z.string().optional(),
  templateVersion: z.number().optional(),
});
export type LessonSource = z.infer<typeof lessonSourceSchema>;

export const lessonSchema = z.object({
  item_id: z.string(),
  space_id: z.string(),
  title: z.string(),
  summary: z.string().nullable(),
  body_md: z.string(),
  layout: z.enum(SVLF_LAYOUTS),
  tags: z.array(z.string()),
  toc: z.array(lessonTocEntrySchema),
  reading_minutes: z.number().int(),
  /** Chỉ người sửa được mới nhận; người học luôn null. */
  source: lessonSourceSchema.nullish().transform((v) => v ?? null),
  /** Chuỗi ISO của Postgres (độ chính xác micro giây): gửi lại NGUYÊN VẸN làm base_updated_at. */
  updated_at: z.string(),
  assets: z.array(lessonAssetSchema),
});
export type Lesson = z.infer<typeof lessonSchema>;

const saveResultSchema = z.object({
  item_id: z.string(),
  updated_at: z.string(),
  toc: z.array(lessonTocEntrySchema),
  reading_minutes: z.number().int(),
  tags: z.array(z.string()),
});
export type SaveLessonResult = z.infer<typeof saveResultSchema>;

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input', undefined, { cause: parsed.error });
  return parsed.data;
}

/** Bài học + ảnh nó gọi tới. Không có / không xem được → ApiError('not_found'). */
export async function getLesson(itemId: string): Promise<Lesson> {
  return parse(lessonSchema, await callRpc('get_lesson', { p_item_id: itemId }));
}

export function useLesson(itemId: string | undefined, opts: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: queryKeys.lessons.detail(itemId ?? ''),
    queryFn: () => getLesson(itemId!),
    enabled: Boolean(itemId) && (opts.enabled ?? true),
    staleTime: 60_000,
  });
}

/** Nguồn của lần nhập; server ghi `{ format: 'svlf', version: 1, importedAt }` + các khoá hợp lệ. */
export interface LessonSourceInput {
  via?: 'ai-paste' | 'file' | 'legacy' | 'editor';
  template?: string;
  templateVersion?: number;
}

/** Các khoá được gửi mới đổi. `title` / `summary` ghi vào items (front matter SVLF). */
export interface SaveLessonInput {
  /** Thiếu toc / reading_minutes thì tự tính bằng computeToc / readingMinutes của svlf.ts. */
  body_md?: string;
  toc?: readonly LessonTocEntry[];
  reading_minutes?: number;
  layout?: SvlfLayout;
  tags?: readonly string[];
  title?: string;
  summary?: string | null;
  /** null = xoá nguồn. */
  source?: LessonSourceInput | null;
}

/** Payload gửi save_lesson (tách ra để test). */
export function buildSaveLessonPayload(
  input: SaveLessonInput,
  baseUpdatedAt?: string | null,
): Record<string, unknown> {
  const payload: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(input)) if (v !== undefined) payload[k] = v;
  if (input.body_md !== undefined) {
    payload.toc = input.toc ?? computeToc(input.body_md);
    payload.reading_minutes = input.reading_minutes ?? readingMinutes(input.body_md);
  }
  if (baseUpdatedAt) payload.base_updated_at = baseUpdatedAt;
  return payload;
}

/**
 * Lưu bài học. `baseUpdatedAt` = updated_at đã đọc (khoá lạc quan): khác bản hiện tại trên server
 * → ApiError('edit_conflict'), không ghi gì. Không truyền / null = ghi đè không kiểm.
 */
export async function saveLesson(
  itemId: string,
  input: SaveLessonInput,
  baseUpdatedAt?: string | null,
): Promise<SaveLessonResult> {
  const data = await callRpc('save_lesson', {
    p_item_id: itemId,
    p_lesson: buildSaveLessonPayload(input, baseUpdatedAt),
  });
  return parse(saveResultSchema, data);
}

export function isEditConflict(error: unknown): boolean {
  return error instanceof ApiError && error.code === 'edit_conflict';
}

/** Ghi kết quả lưu vào cache get_lesson để lần lưu sau dùng đúng updated_at mới. */
function mergeSaved(qc: QueryClient, itemId: string, input: SaveLessonInput, r: SaveLessonResult) {
  qc.setQueryData<Lesson>(queryKeys.lessons.detail(itemId), (prev) => {
    if (!prev) return prev;
    return {
      ...prev,
      ...(input.body_md !== undefined && { body_md: input.body_md }),
      ...(input.layout !== undefined && { layout: input.layout }),
      ...(input.title !== undefined && { title: input.title.trim() }),
      ...(input.summary !== undefined && { summary: input.summary?.trim() || null }),
      // Server lọc khoá lạ và tự đặt importedAt; bản trong cache chỉ gần đúng tới lần tải sau.
      ...(input.source !== undefined && {
        source: input.source && {
          format: 'svlf',
          version: 1,
          importedAt: new Date().toISOString(),
          ...input.source,
        },
      }),
      updated_at: r.updated_at,
      toc: r.toc,
      reading_minutes: r.reading_minutes,
      tags: r.tags,
    };
  });
}

export interface SaveLessonVars extends SaveLessonInput {
  /**
   * updated_at làm mốc khoá lạc quan. Bỏ trống = lấy từ cache useLesson(itemId) lúc lần lưu này
   * thực sự chạy (sau lần lưu trước, nên lưu liên tiếp không tự xung đột).
   */
  baseUpdatedAt?: string;
  /** true = ghi đè bản trên server (sau khi người dùng chọn "Ghi đè" ở hộp xung đột). */
  force?: boolean;
}

/**
 * Lưu bài học qua useMutation. Các lần lưu cùng bài chạy tuần tự (mutation scope). Thành công:
 * cập nhật cache get_lesson (updated_at, toc, reading_minutes, tags, các trường đã gửi), làm mới
 * danh sách mục khi đổi title / summary. Xung đột: lỗi `edit_conflict` (isEditConflict), cache
 * giữ nguyên; giao diện cho chọn tải lại (refetch useLesson) hoặc lưu lại với `force: true`.
 */
export function useSaveLesson(itemId: string) {
  const qc = useQueryClient();
  return useMutation({
    scope: { id: `save-lesson:${itemId}` },
    mutationFn: async ({ baseUpdatedAt, force, ...input }: SaveLessonVars) => {
      const base = force
        ? null
        : (baseUpdatedAt ??
          qc.getQueryData<Lesson>(queryKeys.lessons.detail(itemId))?.updated_at ??
          null);
      const result = await saveLesson(itemId, input, base);
      mergeSaved(qc, itemId, input, result);
      return result;
    },
    onSuccess: (_r, vars) => {
      if (vars.title !== undefined || vars.summary !== undefined)
        void qc.invalidateQueries({ queryKey: queryKeys.items.all });
    },
  });
}

// ---- Tạo mục bài học, thân bài theo không gian ------------------------------------------------

/** Tạo mục bài học nháp ở cuối không gian (dòng lessons do trigger items_create_lesson tạo). */
export function createLessonItem(spaceId: string, input: DraftItemInput): Promise<string> {
  return createDraftItem(spaceId, 'lesson', input);
}

export function useCreateLessonItem(spaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: DraftItemInput) => createLessonItem(spaceId, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.items.all });
      void qc.invalidateQueries({ queryKey: queryKeys.spaces.home });
      void qc.invalidateQueries({ queryKey: queryKeys.lessons.bySpace(spaceId) });
    },
  });
}

const lessonBodyRowSchema = z.object({
  item_id: z.string(),
  body_md: z.string(),
  items: z
    .union([z.object({ title: z.string() }), z.array(z.object({ title: z.string() }))])
    .nullable(),
});

/** Thân bài của một bài học trong không gian (để tìm nơi đang gọi `asset:<tên>`). */
export interface SpaceLessonBody {
  item_id: string;
  title: string;
  body_md: string;
}

/** Thân bài mọi bài học (chưa xoá) của không gian mà người gọi xem được (RLS). */
export async function listSpaceLessonBodies(spaceId: string): Promise<SpaceLessonBody[]> {
  const { data, error } = await untypedDb()
    .from('lessons')
    .select('item_id, body_md, items!inner(title, space_id, deleted_at)')
    .eq('items.space_id', spaceId)
    .is('items.deleted_at', null);
  if (error) throw fromPostgrest(error);
  return parse(z.array(lessonBodyRowSchema), data ?? []).map((row) => {
    const item = Array.isArray(row.items) ? row.items[0] : row.items;
    return { item_id: row.item_id, body_md: row.body_md, title: item?.title ?? '' };
  });
}

export function useSpaceLessonBodies(
  spaceId: string | undefined,
  opts: { enabled?: boolean } = {},
) {
  return useQuery({
    queryKey: queryKeys.lessons.bySpace(spaceId ?? ''),
    queryFn: () => listSpaceLessonBodies(spaceId!),
    enabled: Boolean(spaceId) && (opts.enabled ?? true),
    // Đọc lại mỗi lần mở hộp đổi tên / xoá: bài có thể vừa được lưu ở tab khác.
    staleTime: 0,
  });
}

/**
 * Ghi cả bài từ wizard "Nhập bằng AI" (P4-21): thay toàn bộ thân bài + front matter, không kiểm
 * khoá lạc quan (người dùng đã xác nhận thay). Xong thì làm mới bài, danh sách mục.
 */
export function useImportLesson() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ itemId, input }: { itemId: string; input: SaveLessonInput }) =>
      saveLesson(itemId, input, null),
    onSuccess: async (_r, { itemId }) => {
      void qc.invalidateQueries({ queryKey: queryKeys.items.all });
      void qc.invalidateQueries({ queryKey: queryKeys.spaces.home });
      // Đợi xong rồi mới trả: wizard mở trình soạn ngay sau đó, mà trình soạn dựng từ cache. Bước
      // Lưu có thể đã đọc bài (rỗng) trước lúc ghi; reset bỏ bản cũ + huỷ lượt đọc đang chạy, để
      // trình soạn không mở bằng thân bài rỗng (bắt được ở e2e P4-33).
      await qc.resetQueries({ queryKey: queryKeys.lessons.detail(itemId) });
    },
  });
}
