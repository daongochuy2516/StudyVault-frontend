import { useCallback, useEffect, useRef, useState } from 'react';
import { browserStorage } from '../../quiz/engine';
import {
  clearDraft,
  emptyDraft,
  loadDraft,
  saveDraft,
  type DraftScope,
  type WizardDraft,
} from './draft';

/**
 * Bản nháp wizard của một phạm vi, tự ghi xuống localStorage mỗi khi đổi. Cha đổi `key` theo phạm vi
 * để hook khởi tạo lại. `saveFailed` = trình duyệt chặn / hết chỗ (bản nháp quá lớn).
 */
export function useWizardDraft(scope: DraftScope) {
  const [draft, setDraft] = useState<WizardDraft>(() => loadDraft(browserStorage(), scope));
  const [saveFailed, setSaveFailed] = useState(false);
  const scopeRef = useRef(scope);
  const skipSave = useRef(true);

  useEffect(() => {
    // Lần đầu: vừa đọc ra, khỏi ghi lại.
    if (skipSave.current) {
      skipSave.current = false;
      return;
    }
    setSaveFailed(!saveDraft(browserStorage(), scopeRef.current, draft));
  }, [draft]);

  const update = useCallback((fn: (d: WizardDraft) => WizardDraft) => setDraft(fn), []);

  const clear = useCallback(() => {
    clearDraft(browserStorage(), scopeRef.current);
    skipSave.current = true;
    setDraft(emptyDraft(scopeRef.current));
    setSaveFailed(false);
  }, []);

  /** Xoá bản nháp đã lưu mà không vẽ lại (trang sắp rời đi sau khi lưu xong). */
  const discardStored = useCallback(() => {
    skipSave.current = true;
    clearDraft(browserStorage(), scopeRef.current);
  }, []);

  return { draft, update, clear, discardStored, saveFailed };
}
