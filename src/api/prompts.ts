import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import type { PromptOverride } from '../ai/overrides';
import { ApiError, fromPostgrest } from './errors';
import { queryKeys } from './keys';
import { untypedDb } from './untyped';

// Mẫu prompt admin sửa trong web (bảng prompt_overrides, 012_import_history, D-37). Đọc: admin và
// biên tập viên (can_create_space; thành viên đọc được 0 dòng = dùng mẫu trong code); ghi: chỉ admin
// (RLS). Bảng chưa có trong database.types.ts: client không
// kiểu, dữ liệu qua zod.

const COLUMNS = 'template_id, body, based_on_version, updated_at, updated_by';

const rowSchema = z.object({
  template_id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  body: z.string().min(1).max(50_000),
  based_on_version: z.number().int().min(1),
  updated_at: z.string(),
  updated_by: z.string().nullable(),
});

function toOverride(row: z.infer<typeof rowSchema>): PromptOverride {
  return {
    templateId: row.template_id,
    body: row.body,
    basedOnVersion: row.based_on_version,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by,
  };
}

/** Dòng hỏng (sai hình dạng) bị bỏ qua từng dòng, không làm hỏng cả danh sách. */
export function parseOverrides(data: unknown): PromptOverride[] {
  if (!Array.isArray(data)) throw new ApiError('invalid_input');
  return data.flatMap((row) => {
    const parsed = rowSchema.safeParse(row);
    return parsed.success ? [toOverride(parsed.data)] : [];
  });
}

export async function listPromptOverrides(): Promise<PromptOverride[]> {
  const { data, error } = await untypedDb()
    .from('prompt_overrides')
    .select(COLUMNS)
    .order('template_id');
  if (error) throw fromPostgrest(error);
  return parseOverrides(data ?? []);
}

/**
 * Bản ghi đè hiện có. Wizard / Claude Skill coi lỗi (chưa chạy 012, không có quyền) như "không có bản
 * ghi đè" (dùng mẫu trong code), nên không thử lại nhiều lần.
 */
export function usePromptOverrides(opts: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: queryKeys.prompts.overrides,
    queryFn: listPromptOverrides,
    enabled: opts.enabled ?? true,
    staleTime: 5 * 60_000,
    retry: 1,
  });
}

export interface SavePromptOverrideInput {
  templateId: string;
  body: string;
  basedOnVersion: number;
}

/** Ghi (thêm hoặc thay) bản ghi đè của một mẫu. Người sửa / thời điểm do server ghi. */
export async function savePromptOverride(input: SavePromptOverrideInput): Promise<PromptOverride> {
  const { data, error } = await untypedDb()
    .from('prompt_overrides')
    .upsert(
      {
        template_id: input.templateId,
        body: input.body,
        based_on_version: input.basedOnVersion,
      },
      { onConflict: 'template_id' },
    )
    .select(COLUMNS)
    .single();
  if (error) throw fromPostgrest(error);
  const parsed = rowSchema.safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input', undefined, { cause: parsed.error });
  return toOverride(parsed.data);
}

/** Xoá bản ghi đè: mẫu về bản trong code. */
export async function deletePromptOverride(templateId: string): Promise<void> {
  const { error } = await untypedDb()
    .from('prompt_overrides')
    .delete()
    .eq('template_id', templateId);
  if (error) throw fromPostgrest(error);
}

export function useSavePromptOverride() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: savePromptOverride,
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.prompts.all }),
  });
}

export function useDeletePromptOverride() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: deletePromptOverride,
    onSettled: () => qc.invalidateQueries({ queryKey: queryKeys.prompts.all }),
  });
}
