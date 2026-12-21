// Bản nháp của trình nhập đề PDF: cùng hình dạng và cùng cách kiểm (zod) với bản nháp wizard "Nhập
// bằng AI" (import/draft.ts: tuỳ chọn mẫu, các lô đã dán, chỉnh sửa tại chỗ, đích), nhưng lưu dưới khoá
// riêng để hai trình nhập không đè bản nháp của nhau. File PDF KHÔNG BAO GIỜ vào localStorage (có thể
// vài chục MB): tải lại trang thì chọn lại file, các lô đã dán vẫn còn.
import { useCallback, useEffect, useRef, useState } from 'react';
import { browserStorage, type StorageLike } from '../../quiz/engine';
import {
  DRAFT_KEY_PREFIX,
  clearDraft,
  draftKey,
  emptyDraft,
  loadDraft,
  saveDraft,
  type DraftScope,
  type WizardDraft,
} from '../import/draft';

export const PAPER_DRAFT_PREFIX = 'sv:paper-import:v1:';

/** Khoá localStorage của bản nháp đề PDF theo phạm vi (?item= / ?space= / mới). */
export function paperDraftKey(scope: DraftScope): string {
  return PAPER_DRAFT_PREFIX + draftKey(scope).slice(DRAFT_KEY_PREFIX.length);
}

/** Storage đổi khoá của wizard sang khoá của trình nhập đề PDF (dùng lại load/save/clear của draft.ts). */
export function paperStorage(base: StorageLike | null): StorageLike | null {
  if (!base) return null;
  const map = (key: string) =>
    key.startsWith(DRAFT_KEY_PREFIX)
      ? PAPER_DRAFT_PREFIX + key.slice(DRAFT_KEY_PREFIX.length)
      : key;
  return {
    get length() {
      return base.length;
    },
    key: (index) => base.key(index),
    getItem: (key) => base.getItem(map(key)),
    setItem: (key, value) => base.setItem(map(key), value),
    removeItem: (key) => base.removeItem(map(key)),
  };
}

export const PAPER_TEMPLATE_ID = 'pdf-exam-key';

/**
 * Bản nháp đã lưu có tuỳ chọn prompt thì gắn lại mẫu pdf-exam-key: draft.ts chỉ nhận mẫu bộ câu hỏi /
 * bài học (getTemplate) nên đọc lên thành null, bản nháp chỉ có tuỳ chọn bị coi là trống và bị xoá ở
 * lần ghi sau.
 */
export function withPaperTemplate(draft: WizardDraft): WizardDraft {
  return draft.templateId === null && Object.keys(draft.options).length > 0
    ? { ...draft, templateId: PAPER_TEMPLATE_ID }
    : draft;
}

/**
 * Bản nháp đề PDF của một phạm vi, tự ghi xuống localStorage mỗi khi đổi (như useWizardDraft). Cha đổi
 * `key` theo phạm vi để hook khởi tạo lại. `saveFailed` = trình duyệt chặn / hết chỗ.
 */
export function usePaperDraft(scope: DraftScope, storage: StorageLike | null = browserStorage()) {
  const [store] = useState(() => paperStorage(storage));
  const [draft, setDraft] = useState<WizardDraft>(() => withPaperTemplate(loadDraft(store, scope)));
  const [saveFailed, setSaveFailed] = useState(false);
  const scopeRef = useRef(scope);
  const skipSave = useRef(true);

  useEffect(() => {
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    setSaveFailed(!saveDraft(store, scopeRef.current, draft));
  }, [store, draft]);

  const update = useCallback((fn: (d: WizardDraft) => WizardDraft) => setDraft(fn), []);

  const clear = useCallback(() => {
    clearDraft(store, scopeRef.current);
    skipSave.current = true;
    setDraft(emptyDraft(scopeRef.current));
    setSaveFailed(false);
  }, [store]);

  /** Xoá bản nháp đã lưu mà không vẽ lại (vừa lưu xong). */
  const discardStored = useCallback(() => {
    skipSave.current = true;
    clearDraft(store, scopeRef.current);
  }, [store]);

  return { draft, update, clear, discardStored, saveFailed };
}
