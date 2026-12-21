import { useMutation, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import type { QuizMode } from '../features/quiz/types';
import { ApiError } from './errors';
import { deleteFilesQuietly } from './files';
import { setItemFile, uploadItemFile, type UploadItemFileInput } from './itemFiles';
import { queryKeys } from './keys';
import { callRpc } from './untyped';

// Đề thi PDF của quiz (024_quiz_paper_assets, D-53): file đề là dòng item_files của mục quiz (chỉ
// PDF). Gắn / thay bằng uploadItemFile (set_item_file nhận mục quiz), gỡ bằng remove_quiz_paper.

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input', undefined, { cause: parsed.error });
  return parsed.data;
}

/**
 * Bản vá cài đặt cho quiz đề PDF. `examAccountsOnly: null` = bỏ khoá đã lưu, quay về mặc định theo
 * chế độ (quiz chỉ thi → chỉ tài khoản, 023 quiz_guest_allowed); false = mở cho khách.
 */
export interface PaperSettingsPatch {
  modes: QuizMode[];
  examAccountsOnly: boolean | null;
}

/** save_quiz_settings với bản vá của đề PDF (gộp vào cài đặt cũ, 007). */
export async function savePaperSettings(itemId: string, patch: PaperSettingsPatch): Promise<void> {
  await callRpc('save_quiz_settings', { p_item_id: itemId, p_settings: patch });
}

const removeResultSchema = z.object({ previous_path: z.string().nullable() });

/**
 * Gỡ đề PDF khỏi quiz (remove_quiz_paper) rồi xoá file trên R2. Trả false khi file cũ chưa xoá
 * được (mồ côi, không ảnh hưởng người dùng).
 */
export async function removeQuizPaper(itemId: string): Promise<boolean> {
  const { previous_path } = parse(
    removeResultSchema,
    await callRpc('remove_quiz_paper', { p_item_id: itemId }),
  );
  return previous_path ? deleteFilesQuietly('content', [previous_path]) : true;
}

export type UploadQuizPaperInput = Omit<UploadItemFileInput, 'kind'>;

/** Gắn / thay file đề PDF của quiz (upload R2 → set_item_file → xoá file cũ). */
export function uploadQuizPaper(input: UploadQuizPaperInput) {
  return uploadItemFile({ ...input, kind: 'pdf' });
}

/** Làm mới quiz (mọi chế độ của get_quiz_content nằm dưới detail) và danh sách mục. */
function refresh(qc: ReturnType<typeof useQueryClient>, itemId: string) {
  return Promise.all([
    qc.invalidateQueries({ queryKey: queryKeys.quizzes.detail(itemId) }),
    qc.invalidateQueries({ queryKey: queryKeys.itemFiles.detail(itemId) }),
    qc.invalidateQueries({ queryKey: queryKeys.items.all }),
  ]);
}

/**
 * Thao tác ghi khi lưu một đề PDF mới (trình nhập /admin/import/paper): mục quiz có thể vừa được tạo
 * trong cùng lần lưu, nên itemId nằm trong biến.
 */
export function usePaperSaveMutations() {
  const qc = useQueryClient();
  return {
    saveSettings: useMutation({
      mutationFn: (v: { itemId: string; patch: PaperSettingsPatch }) =>
        savePaperSettings(v.itemId, v.patch),
      onSettled: (_d, _e, v) => refresh(qc, v.itemId),
    }),
    upload: useMutation({
      mutationFn: uploadQuizPaper,
      onSettled: (_d, _e, v) => refresh(qc, v.itemId),
    }),
  };
}

/** Thao tác trên đề PDF của một quiz có sẵn (tab Đề PDF của trang soạn). */
export function useQuizPaperMutations(itemId: string) {
  const qc = useQueryClient();
  const onSettled = () => refresh(qc, itemId);
  return {
    replace: useMutation({
      mutationFn: (v: Omit<UploadQuizPaperInput, 'itemId'>) => uploadQuizPaper({ ...v, itemId }),
      onSettled,
    }),
    remove: useMutation({ mutationFn: () => removeQuizPaper(itemId), onSettled }),
    setAllowDownload: useMutation({
      mutationFn: (allow: boolean) => setItemFile(itemId, { allow_download: allow }),
      onSettled,
    }),
  };
}
