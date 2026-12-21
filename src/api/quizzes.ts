import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import type {
  ImportMode,
  ImportPayload,
  ImportResult,
  QuizData,
  QuizQuestion,
  QuizSettings,
} from '../features/quiz/types';
import type { Json } from '../lib/database.types';
import { markOfflineCopy, offlineCopyCachedAt } from '../lib/offline/copies';
import { db } from './client';
import { ApiError, fromPostgrest } from './errors';
import { queryKeys } from './keys';
import {
  isBrowserOffline,
  isNetworkError,
  isRevokedError,
  offlineCache,
  offlineIdentity,
} from './offline';
import type { SpaceAccess } from './spaces';

// Mọi jsonb từ RPC quiz đi qua zod trước khi dùng (CLAUDE.md). Hình dạng: src/features/quiz/types.ts,
// SQL: supabase/migrations/007_quizzes.sql.

const settingsSchema = z.object({
  modes: z.array(z.enum(['practice', 'exam'])).min(1),
  defaultTimeMin: z.number().int().nullable(),
  defaultCount: z.number().int().nullable(),
  showExplanationInExam: z.boolean(),
});

const sectionSchema = z.object({
  id: z.string(),
  key: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  sort_order: z.number(),
});

const questionSchema = z.object({
  id: z.string(),
  section_id: z.string(),
  number: z.number().int(),
  type: z.enum(['single', 'multiple', 'true_false', 'short_text']),
  stem_md: z.string(),
  options: z.array(z.object({ id: z.string(), md: z.string() })),
  answer: z.union([z.string(), z.array(z.string())]),
  explanation_md: z.string().nullable(),
  lock_options: z.boolean(),
  tags: z.array(z.string()),
  difficulty: z.union([z.literal(1), z.literal(2), z.literal(3)]).nullable(),
  source_ref: z.string().nullable(),
  sort_order: z.number(),
  flags: z.array(z.string()),
});

const quizSchema = z.object({
  item_id: z.string(),
  language: z.string(),
  settings: settingsSchema,
  question_count: z.number().int(),
  updated_at: z.string(),
  sections: z.array(sectionSchema),
  questions: z.array(questionSchema),
});

const importResultSchema = z.object({
  inserted: z.number().int(),
  updated: z.number().int(),
  deleted: z.number().int(),
  sections_created: z.number().int(),
});

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input', undefined, { cause: parsed.error });
  return parsed.data;
}

/** Cả quiz. Không xem được (nháp, không gian khoá…) → ApiError('not_found'). */
export async function getQuiz(itemId: string): Promise<QuizData> {
  const { data, error } = await db().rpc('get_quiz', { p_item_id: itemId });
  if (error) throw fromPostgrest(error);
  return parse(quizSchema, data);
}

/**
 * Ngữ cảnh để lưu quiz cho lúc mất mạng (P6-20, D-40): trang mục của người học truyền vào, trang
 * soạn / wizard thì không (không lưu, không đọc bản lưu).
 */
export interface OfflineQuizContext {
  spaceSlug: string;
  itemSlug: string;
  title: string;
  summary: string | null;
  isDraft: boolean;
  /** space_access lúc mở (reason 'ok'). */
  access: SpaceAccess;
}

async function saveOfflineQuiz(
  identity: string,
  quiz: QuizData,
  ctx: OfflineQuizContext,
): Promise<void> {
  if (ctx.access.reason !== 'ok' || !ctx.access.space) return;
  // Phiên đổi giữa lúc tải (đăng xuất / đổi tài khoản): không ghi dưới danh tính mới.
  if ((await offlineIdentity()) !== identity) return;
  await offlineCache().save({
    identity,
    itemId: quiz.item_id,
    itemSlug: ctx.itemSlug,
    spaceSlug: ctx.access.space.slug,
    title: ctx.title,
    summary: ctx.summary,
    isDraft: ctx.isDraft,
    quiz,
    quizUpdatedAt: quiz.updated_at,
    spaceAccess: ctx.access,
  });
}

/** Bản lưu offline của danh tính hiện tại, đã parse lại bằng zod; hỏng / không có → null. */
export async function readOfflineQuiz(itemId: string): Promise<QuizData | null> {
  try {
    const identity = await offlineIdentity();
    const rec = await offlineCache().readQuiz(identity, itemId);
    if (!rec) return null;
    const parsed = quizSchema.safeParse(rec.quiz);
    if (!parsed.success || parsed.data.item_id !== itemId) {
      await offlineCache().purgeQuiz(identity, itemId);
      return null;
    }
    markOfflineCopy(parsed.data, rec.cachedAt);
    return parsed.data;
  } catch {
    return null;
  }
}

/**
 * get_quiz có bản lưu: thành công → ghi bản lưu; server từ chối (không còn quyền / mục) → xoá;
 * lỗi mạng mà chưa có dữ liệu trong bộ nhớ → đọc bản lưu của cùng danh tính.
 * Trình duyệt báo offline thì không gọi mạng: supabase-js sẽ chờ làm mới token hết hạn (~25 s).
 */
export async function getQuizWithOfflineCopy(
  itemId: string,
  ctx: OfflineQuizContext,
  hasData: () => boolean = () => false,
): Promise<QuizData> {
  if (isBrowserOffline()) {
    // Đã có dữ liệu (bản lưu hoặc bản online): ném lỗi để TanStack giữ nguyên dữ liệu đang có.
    const copy = hasData() ? null : await readOfflineQuiz(itemId);
    if (copy) return copy;
    throw new ApiError('network');
  }
  const identity = await offlineIdentity();
  try {
    const quiz = await getQuiz(itemId);
    void saveOfflineQuiz(identity, quiz, ctx).catch(() => undefined);
    return quiz;
  } catch (error) {
    if (isRevokedError(error)) {
      await offlineCache()
        .purgeQuiz(identity, itemId)
        .catch(() => undefined);
    } else if (isNetworkError(error) && !hasData()) {
      const copy = await readOfflineQuiz(itemId);
      if (copy) return copy;
    }
    throw error;
  }
}

/** Đang hiện bản lưu offline: cứ chừng này lại thử lấy bản mới từ server. */
export const OFFLINE_COPY_RECHECK_MS = 30_000;

export function useQuiz(itemId: string | undefined, offline?: OfflineQuizContext) {
  const queryClient = useQueryClient();
  const queryKey = queryKeys.quizzes.detail(itemId ?? '');
  return useQuery({
    queryKey,
    queryFn: offline
      ? () =>
          getQuizWithOfflineCopy(
            itemId!,
            offline,
            () => queryClient.getQueryData(queryKey) !== undefined,
          )
      : () => getQuiz(itemId!),
    enabled: Boolean(itemId),
    staleTime: 60_000,
    // Có bản lưu: vẫn chạy khi trình duyệt báo offline (để rơi về IndexedDB thay vì treo), và
    // không structural sharing để bản lưu (đánh dấu bằng markOfflineCopy) không bị thay bằng object cũ.
    // Đang hiện bản lưu: luôn cũ (có mạng lại / mở lại là tải ngay) và hỏi lại server mỗi 30 giây
    // (server chết mà trình duyệt vẫn báo online thì không có sự kiện 'online' nào).
    ...(offline
      ? {
          networkMode: 'always' as const,
          // networkMode 'always' làm mặc định refetchOnReconnect thành false: bật lại.
          refetchOnReconnect: true,
          structuralSharing: false,
          staleTime: (q: { state: { data: QuizData | undefined } }) =>
            offlineCopyCachedAt(q.state.data) !== null ? 0 : 60_000,
          refetchInterval: (q: { state: { data: QuizData | undefined } }) =>
            offlineCopyCachedAt(q.state.data) !== null ? OFFLINE_COPY_RECHECK_MS : false,
        }
      : {}),
  });
}

/** SVQF v1 để tải về (jsonb, kiểm hình dạng tối thiểu). */
export async function exportQuiz(itemId: string): Promise<Record<string, unknown>> {
  const { data, error } = await db().rpc('export_quiz', { p_item_id: itemId });
  if (error) throw fromPostgrest(error);
  return parse(
    z.looseObject({ format: z.literal('studyvault.quiz'), version: z.literal(1) }),
    data,
  ) as Record<string, unknown>;
}

/**
 * Nguồn của lần nhập (06 §4 `quizzes.source`). Gửi trong `p_payload.source`; import_quiz (008)
 * gộp các khoá hợp lệ vào `{ format, version, importedAt }`, khoá lạ / giá trị sai bị bỏ qua.
 */
export interface ImportSource {
  via: 'ai-paste' | 'file' | 'legacy';
  template?: string;
  templateVersion?: number;
}

export async function importQuiz(
  itemId: string,
  payload: ImportPayload,
  mode: ImportMode,
  source?: ImportSource,
): Promise<ImportResult> {
  const body = source ? { ...payload, source } : payload;
  const { data, error } = await db().rpc('import_quiz', {
    p_item_id: itemId,
    p_payload: body as unknown as Json,
    p_mode: mode,
  });
  if (error) throw fromPostgrest(error);
  return parse(importResultSchema, data);
}

export async function saveQuizSettings(
  itemId: string,
  settings: Partial<QuizSettings>,
): Promise<QuizSettings> {
  const { data, error } = await db().rpc('save_quiz_settings', {
    p_item_id: itemId,
    p_settings: settings as unknown as Json,
  });
  if (error) throw fromPostgrest(error);
  return parse(settingsSchema, data);
}

export interface SectionInput {
  id?: string;
  key?: string;
  title: string;
  description?: string | null;
}

export async function saveSection(itemId: string, section: SectionInput): Promise<string> {
  const { data, error } = await db().rpc('save_section', {
    p_item_id: itemId,
    p_section: section as unknown as Json,
  });
  if (error) throw fromPostgrest(error);
  return data;
}

export async function deleteSection(sectionId: string): Promise<void> {
  const { error } = await db().rpc('delete_section', { p_section_id: sectionId });
  if (error) throw fromPostgrest(error);
}

export async function reorderSections(itemId: string, ids: string[]): Promise<void> {
  const { error } = await db().rpc('reorder_sections', { p_item_id: itemId, p_ids: ids });
  if (error) throw fromPostgrest(error);
}

/** Câu gửi lên save_question: không có id = tạo mới; number null = đánh số tiếp. */
export type QuestionInput = Partial<Omit<QuizQuestion, 'id' | 'sort_order' | 'number'>> & {
  id?: string;
  section_id: string;
  number?: number | null;
};

export async function saveQuestion(question: QuestionInput): Promise<string> {
  const { data, error } = await db().rpc('save_question', {
    p_question: question as unknown as Json,
  });
  if (error) throw fromPostgrest(error);
  return data;
}

export async function deleteQuestions(ids: string[]): Promise<number> {
  const { data, error } = await db().rpc('delete_questions', { p_ids: ids });
  if (error) throw fromPostgrest(error);
  return data;
}

export async function moveQuestions(ids: string[], sectionId: string): Promise<number> {
  const { data, error } = await db().rpc('move_questions', {
    p_ids: ids,
    p_section_id: sectionId,
  });
  if (error) throw fromPostgrest(error);
  return data;
}

export async function reorderQuestions(sectionId: string, ids: string[]): Promise<void> {
  const { error } = await db().rpc('reorder_questions', { p_section_id: sectionId, p_ids: ids });
  if (error) throw fromPostgrest(error);
}

export async function setQuestionTags(
  ids: string[],
  add: string[],
  remove: string[],
): Promise<number> {
  const { data, error } = await db().rpc('set_question_tags', {
    p_ids: ids,
    p_add: add,
    p_remove: remove,
  });
  if (error) throw fromPostgrest(error);
  return data;
}

export async function clearQuestionFlags(ids: string[]): Promise<number> {
  const { data, error } = await db().rpc('clear_question_flags', { p_ids: ids });
  if (error) throw fromPostgrest(error);
  return data;
}

/**
 * Mọi thao tác ghi của trang soạn quiz. Xong thì tải lại quiz đó, danh sách mục (số câu,
 * updated_at) và trang chủ (số mục không đổi nhưng giữ đồng bộ với items).
 */
export function useQuizMutations(itemId: string) {
  const queryClient = useQueryClient();
  const invalidate = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.quizzes.detail(itemId) }),
      queryClient.invalidateQueries({ queryKey: queryKeys.items.all }),
    ]);
  const opts = { onSettled: invalidate };
  return {
    importQuiz: useMutation({
      mutationFn: (v: { payload: ImportPayload; mode: ImportMode }) =>
        importQuiz(itemId, v.payload, v.mode),
      ...opts,
    }),
    saveSettings: useMutation({
      mutationFn: (s: Partial<QuizSettings>) => saveQuizSettings(itemId, s),
      ...opts,
    }),
    saveSection: useMutation({ mutationFn: (s: SectionInput) => saveSection(itemId, s), ...opts }),
    deleteSection: useMutation({ mutationFn: deleteSection, ...opts }),
    reorderSections: useMutation({
      mutationFn: (ids: string[]) => reorderSections(itemId, ids),
      ...opts,
    }),
    saveQuestion: useMutation({ mutationFn: saveQuestion, ...opts }),
    deleteQuestions: useMutation({ mutationFn: deleteQuestions, ...opts }),
    moveQuestions: useMutation({
      mutationFn: (v: { ids: string[]; sectionId: string }) => moveQuestions(v.ids, v.sectionId),
      ...opts,
    }),
    reorderQuestions: useMutation({
      mutationFn: (v: { sectionId: string; ids: string[] }) => reorderQuestions(v.sectionId, v.ids),
      ...opts,
    }),
    setTags: useMutation({
      mutationFn: (v: { ids: string[]; add: string[]; remove: string[] }) =>
        setQuestionTags(v.ids, v.add, v.remove),
      ...opts,
    }),
    clearFlags: useMutation({ mutationFn: clearQuestionFlags, ...opts }),
    exportQuiz: useMutation({ mutationFn: () => exportQuiz(itemId) }),
  };
}

export interface ImportQuizVars {
  itemId: string;
  payload: ImportPayload;
  mode: ImportMode;
  source?: ImportSource;
}

/** Nhập vào một quiz chọn lúc gọi (wizard "Nhập bằng AI": đích có thể vừa được tạo). */
export function useImportQuiz() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (v: ImportQuizVars) => importQuiz(v.itemId, v.payload, v.mode, v.source),
    onSettled: (_data, _error, v) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.quizzes.detail(v.itemId) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.items.all }),
      ]),
  });
}
