// Trình tự lưu một đề thi PDF (D-53; critique #12 của kế hoạch batch E). Thứ tự quan trọng:
//   1. quiz mới: tạo mục quiz nháp;
//   2. save_quiz_settings: chỉ thi (+ khách được thi hay không) TRƯỚC khi có đáp án, để không có lúc
//      nào đáp án nằm trong một quiz cho luyện tập (người xem lấy được đáp án qua get_quiz_content);
//   3. tải file PDF lên R2 rồi set_item_file (uploadItemFile);
//   4. import_quiz `replace_all` với bảng đáp án (nguồn: mẫu pdf-exam-key).
// Lỗi giữa chừng: lần thử sau đi tiếp từ chỗ dở (mục đã tạo được nhớ qua onItemCreated, file đã tải
// lên mục đó được nhớ qua onUploaded) mà không tạo thêm mục hay tải lại cùng file.
import type { ImportRunSource } from '../../../api/imports';
import type { PaperSettingsPatch } from '../../../api/quizPaper';
import type { ImportMode, ImportPayload } from '../../quiz/types';
import type { WizardTarget } from '../import/draft';

export type PaperSaveStage = 'create' | 'settings' | 'upload' | 'import';

export interface PaperSaveDeps {
  createItem: (v: { spaceId: string; title: string; slug: string }) => Promise<string>;
  saveSettings: (v: { itemId: string; patch: PaperSettingsPatch }) => Promise<unknown>;
  uploadPaper: (v: {
    itemId: string;
    spaceId: string;
    file: File;
    pageCount: number | null;
    onProgress?: (fraction: number) => void;
  }) => Promise<unknown>;
  importKey: (v: {
    itemId: string;
    payload: ImportPayload;
    mode: ImportMode;
    source: ImportRunSource;
  }) => Promise<{ inserted: number; updated: number; deleted: number; run_id?: string }>;
}

export interface PaperSaveInput {
  target: WizardTarget;
  /** Bảng đáp án đã gộp, số trang đã đánh lại theo file sẽ tải lên. */
  payload: ImportPayload;
  file: File;
  pageCount: number | null;
  /** Mở cho khách (chưa đăng nhập) thi. Mặc định của đề PDF: chỉ tài khoản (chủ dự án 2026-12-21). */
  guestsAllowed: boolean;
  source: ImportRunSource;
  /** File này đã được tải lên mục này ở lần thử trước. */
  uploaded?: { itemId: string; file: File } | null;
}

export interface PaperSaveHooks {
  onStage?: (stage: PaperSaveStage) => void;
  onUploadProgress?: (fraction: number) => void;
  /** Vừa tạo mục quiz: đích chuyển thành quiz có sẵn này (lần thử sau không tạo thêm). */
  onItemCreated?: (itemId: string, spaceId: string) => void;
  onUploaded?: (itemId: string, file: File) => void;
}

export interface PaperSaveResult {
  itemId: string;
  spaceId: string;
  inserted: number;
  updated: number;
  deleted: number;
  runId: string | undefined;
}

/** Cài đặt ghi cho quiz đề PDF: chỉ thi; khách chỉ khi người soạn mở (null = theo mặc định). */
export function paperSettingsPatch(guestsAllowed: boolean): PaperSettingsPatch {
  return { modes: ['exam'], examAccountsOnly: guestsAllowed ? false : null };
}

export async function runPaperSave(
  deps: PaperSaveDeps,
  input: PaperSaveInput,
  hooks: PaperSaveHooks = {},
): Promise<PaperSaveResult> {
  const { target } = input;
  const spaceId = target.spaceId;
  if (!spaceId) throw new Error('paper_save_no_space');
  let itemId = target.kind === 'existing' ? target.itemId : null;
  if (target.kind === 'new') {
    hooks.onStage?.('create');
    itemId = await deps.createItem({ spaceId, title: target.title.trim(), slug: target.slug });
    hooks.onItemCreated?.(itemId, spaceId);
  }
  if (!itemId) throw new Error('paper_save_no_item');

  hooks.onStage?.('settings');
  await deps.saveSettings({ itemId, patch: paperSettingsPatch(input.guestsAllowed) });

  const already = input.uploaded?.itemId === itemId && input.uploaded.file === input.file;
  if (!already) {
    hooks.onStage?.('upload');
    await deps.uploadPaper({
      itemId,
      spaceId,
      file: input.file,
      pageCount: input.pageCount,
      onProgress: hooks.onUploadProgress,
    });
    hooks.onUploaded?.(itemId, input.file);
  }

  hooks.onStage?.('import');
  const res = await deps.importKey({
    itemId,
    payload: input.payload,
    mode: 'replace_all',
    source: input.source,
  });
  return {
    itemId,
    spaceId,
    inserted: res.inserted,
    updated: res.updated,
    deleted: res.deleted,
    runId: res.run_id,
  };
}
