import {
  hashKey,
  matchQuery,
  useMutation,
  useQuery,
  useQueryClient,
  type Query,
  type QueryClient,
} from '@tanstack/react-query';
import { useEffect } from 'react';
import { z } from 'zod';
import type { ImportMode, ImportPayload } from '../features/quiz/types';
import type { Database, Json } from '../lib/database.types';
import { db } from './client';
import { ApiError, fromPostgrest } from './errors';
import { queryKeys } from './keys';
import { buildSaveLessonPayload, type SaveLessonInput } from './lessons';
import type { ImportSource } from './quizzes';

// Lịch sử nhập + hoàn tác (012_import_history, D-37). RPC có kiểu sinh tự động (database.types.ts
// sau 012); mọi jsonb trả về vẫn qua zod.

/** Chế độ ghi của một lần nhập (import_runs.mode). */
export type ImportRunMode = 'append' | 'replace_section' | 'replace_all' | 'new_section' | 'lesson';

const runSourceSchema = z
  .looseObject({
    via: z.string().optional(),
    template: z.string().optional(),
    templateVersion: z.number().int().optional(),
    override: z.boolean().optional(),
  })
  .catch({});

const runStatsSchema = z
  .looseObject({
    inserted: z.number().int().optional(),
    updated: z.number().int().optional(),
    deleted: z.number().int().optional(),
    sections_created: z.number().int().optional(),
    body_chars: z.number().int().optional(),
    toc: z.number().int().optional(),
  })
  .catch({});

export const importRunSchema = z.object({
  id: z.string(),
  kind: z.enum(['quiz', 'lesson']),
  mode: z.enum(['append', 'replace_section', 'replace_all', 'new_section', 'lesson']),
  actor_id: z.string().nullable(),
  actor_name: z.string().nullable(),
  source: runSourceSchema,
  stats: runStatsSchema,
  inserted_count: z.number().int(),
  sections_created_count: z.number().int(),
  deleted_count: z.number().int(),
  snapshot_bytes: z.number().int(),
  undoable: z.boolean(),
  created_at: z.string(),
  undone_at: z.string().nullable(),
  undone_by: z.string().nullable(),
  undone_by_name: z.string().nullable(),
  latest: z.boolean(),
  stale: z.boolean(),
});
export type ImportRun = z.infer<typeof importRunSchema>;

const undoResultSchema = z.object({
  restored: z.number().int(),
  deleted: z.number().int(),
  reinserted: z.number().int(),
});
export type UndoResult = z.infer<typeof undoResultSchema>;

type Functions = Database['public']['Functions'];
type ImportFn = 'list_import_runs' | 'undo_import_run' | 'import_quiz' | 'save_lesson';

/** Gọi một RPC nhập liệu; kết quả qua zod ở nơi gọi nên trả `unknown`. Lỗi → ApiError. */
async function rpc<K extends ImportFn>(fn: K, args: Functions[K]['Args']): Promise<unknown> {
  const { data, error } = await db().rpc(fn, args);
  if (error) throw fromPostgrest(error);
  return data;
}

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input', undefined, { cause: parsed.error });
  return parsed.data;
}

/** 50 lần nhập gần nhất của mục (mới trước). Không sửa được mục → ApiError forbidden / not_found. */
export async function listImportRuns(itemId: string): Promise<ImportRun[]> {
  return parse(z.array(importRunSchema), await rpc('list_import_runs', { p_item_id: itemId }));
}

/**
 * Khoá cache của quiz / bài học mà lịch sử nhập theo dõi. Quiz: theo tiền tố `quizzes.detail(id)`,
 * gồm cả get_quiz_content (`quizzes.content(id, mode)`, trang soạn dùng chế độ `edit`, D-51).
 */
function itemDetailKey(itemId: string, kind: 'quiz' | 'lesson') {
  return kind === 'quiz' ? queryKeys.quizzes.detail(itemId) : queryKeys.lessons.detail(itemId);
}

/**
 * Quiz / bài học trong cache đổi `updated_at` (nhập file ở tab Xuất / Nhập, lưu ở trình soạn bài
 * học, …) thì đọc lại lịch sử: lần nhập mới hiện ra, nút Hoàn tác và nhãn "Đã sửa sau lần nhập" đúng
 * với server. Theo dõi cache thay vì sửa từng mutation ghi quiz / bài học.
 */
export function watchItemChanges(
  qc: QueryClient,
  itemId: string,
  kind: 'quiz' | 'lesson',
): () => void {
  const key = itemDetailKey(itemId, kind);
  const hash = hashKey(key);
  const prefix = kind === 'quiz';
  const matches = (query: Query) =>
    prefix ? matchQuery({ queryKey: key }, query) : query.queryHash === hash;
  const stamp = (data: unknown): unknown =>
    data && typeof data === 'object' ? (data as { updated_at?: unknown }).updated_at : undefined;
  let last = prefix
    ? qc
        .getQueriesData({ queryKey: key })
        .map(([, data]) => stamp(data))
        .find((v) => v !== undefined)
    : stamp(qc.getQueryData(key));
  return qc.getQueryCache().subscribe((event) => {
    if (event.type !== 'updated' || event.action.type !== 'success') return;
    if (!matches(event.query)) return;
    const next = stamp(event.query.state.data);
    if (next === last) return;
    last = next;
    void qc.invalidateQueries({ queryKey: queryKeys.imports.byItem(itemId) });
  });
}

export function useImportRuns(
  itemId: string | undefined,
  opts: { enabled?: boolean; kind?: 'quiz' | 'lesson' } = {},
) {
  const qc = useQueryClient();
  const { kind } = opts;
  useEffect(() => {
    if (!itemId || !kind) return;
    return watchItemChanges(qc, itemId, kind);
  }, [qc, itemId, kind]);
  return useQuery({
    queryKey: queryKeys.imports.byItem(itemId ?? ''),
    queryFn: () => listImportRuns(itemId!),
    enabled: Boolean(itemId) && (opts.enabled ?? true),
    staleTime: 0,
  });
}

/**
 * Hoàn tác một lần nhập (chỉ lần mới nhất chưa hoàn tác). `force` = vẫn hoàn tác khi mục đã đổi sau
 * lần nhập (ApiError 'stale' nếu không force).
 */
export async function undoImportRun(runId: string, force = false): Promise<UndoResult> {
  return parse(undoResultSchema, await rpc('undo_import_run', { p_run_id: runId, p_force: force }));
}

export interface UndoImportVars {
  runId: string;
  itemId: string;
  kind: 'quiz' | 'lesson';
  force?: boolean;
}

/**
 * Bài học sau hoàn tác. Trình soạn đang mở (có observer): chỉ đọc lại, giữ dữ liệu cũ tới khi có bản
 * mới (reset sẽ đẩy trang về khung xương, gỡ trình soạn và hộp thoại đang chờ); trang soạn tự dựng lại
 * qua onUndone. Không ai mở (wizard): bỏ khỏi cache để lần mở sau đọc bản đã hoàn tác, không dựng
 * trình soạn từ bản cũ.
 */
export function refreshLessonAfterUndo(qc: QueryClient, itemId: string): Promise<void> {
  const key = queryKeys.lessons.detail(itemId);
  const query = qc.getQueryCache().find({ queryKey: key, exact: true });
  if (query && query.getObserversCount() > 0) return qc.invalidateQueries({ queryKey: key });
  qc.removeQueries({ queryKey: key, exact: true });
  return Promise.resolve();
}

/** Hoàn tác qua useMutation; xong (kể cả lỗi) làm mới lịch sử, quiz / bài học, danh sách mục. */
export function useUndoImportRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (v: UndoImportVars) => undoImportRun(v.runId, v.force ?? false),
    onSettled: async (_r, _e, v) => {
      await Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.imports.byItem(v.itemId) }),
        qc.invalidateQueries({ queryKey: queryKeys.items.all }),
        qc.invalidateQueries({ queryKey: queryKeys.progress.quizStats(v.itemId) }),
        v.kind === 'quiz'
          ? qc.invalidateQueries({ queryKey: queryKeys.quizzes.detail(v.itemId) })
          : refreshLessonAfterUndo(qc, v.itemId),
      ]);
    },
  });
}

// ---- Nhập có trả run_id (wizard: "Đã lưu · Hoàn tác") -------------------------------------------

/** Nguồn gửi kèm lần nhập. `override` = prompt dùng bản admin sửa trong web. */
export interface ImportRunSource extends ImportSource {
  override?: boolean;
  /** Chế độ người dùng chọn ở wizard khi khác chế độ RPC (`new_section` gọi append). */
  saveMode?: 'new_section';
}

const importQuizResultSchema = z.object({
  inserted: z.number().int(),
  updated: z.number().int(),
  deleted: z.number().int(),
  sections_created: z.number().int(),
  run_id: z.string().optional(),
});
export type ImportQuizRunResult = z.infer<typeof importQuizResultSchema>;

export interface ImportQuizRunVars {
  itemId: string;
  payload: ImportPayload;
  mode: ImportMode;
  source: ImportRunSource;
}

/** Payload gửi import_quiz: xin thêm run_id (server 012 trở lên; server cũ bỏ qua khoá lạ). */
export function buildImportQuizPayload(payload: ImportPayload, source: ImportRunSource) {
  return { ...payload, source: { ...source, returnRunId: true } };
}

export async function importQuizWithRun(v: ImportQuizRunVars): Promise<ImportQuizRunResult> {
  return parse(
    importQuizResultSchema,
    await rpc('import_quiz', {
      p_item_id: v.itemId,
      p_payload: buildImportQuizPayload(v.payload, v.source) as unknown as Json,
      p_mode: v.mode,
    }),
  );
}

/** Như useImportQuiz (api/quizzes) nhưng trả run_id và làm mới lịch sử nhập. */
export function useImportQuizRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: importQuizWithRun,
    onSettled: (_d, _e, v) =>
      Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.quizzes.detail(v.itemId) }),
        qc.invalidateQueries({ queryKey: queryKeys.items.all }),
        qc.invalidateQueries({ queryKey: queryKeys.imports.byItem(v.itemId) }),
      ]),
  });
}

const lessonResultSchema = z.object({
  item_id: z.string(),
  updated_at: z.string(),
  run_id: z.string().optional(),
});
export type ImportLessonRunResult = z.infer<typeof lessonResultSchema>;

export interface ImportLessonRunVars {
  itemId: string;
  input: Omit<SaveLessonInput, 'source'>;
  source: ImportRunSource;
}

/** Payload gửi save_lesson khi nhập bằng AI: thay cả bài, không khoá lạc quan, xin run_id. */
export function buildImportLessonPayload(
  input: Omit<SaveLessonInput, 'source'>,
  source: ImportRunSource,
): Record<string, unknown> {
  const lessonSource: Record<string, unknown> = { ...source, returnRunId: true };
  delete lessonSource.saveMode;
  return { ...buildSaveLessonPayload(input, null), source: lessonSource };
}

export async function importLessonWithRun(v: ImportLessonRunVars): Promise<ImportLessonRunResult> {
  return parse(
    lessonResultSchema,
    await rpc('save_lesson', {
      p_item_id: v.itemId,
      p_lesson: buildImportLessonPayload(v.input, v.source) as unknown as Json,
    }),
  );
}

/** Như useImportLesson (api/lessons) nhưng trả run_id và làm mới lịch sử nhập. */
export function useImportLessonRun() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: importLessonWithRun,
    onSuccess: async (_r, { itemId }) => {
      void qc.invalidateQueries({ queryKey: queryKeys.items.all });
      void qc.invalidateQueries({ queryKey: queryKeys.spaces.home });
      void qc.invalidateQueries({ queryKey: queryKeys.imports.byItem(itemId) });
      // Trình soạn mở ngay sau đó và dựng từ cache: bỏ bản cũ (xem useImportLesson).
      await qc.resetQueries({ queryKey: queryKeys.lessons.detail(itemId) });
    },
  });
}
