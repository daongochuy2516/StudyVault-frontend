import { useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { getTemplate, type TemplateId } from '../../../ai';
import { useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';

/** Phần bản nháp wizard cần để biết có đổi mẫu an toàn không. */
export interface TemplateParamDraft {
  templateId: TemplateId | null;
  batches: readonly unknown[];
}

/**
 * Đổi sang mẫu `id` có làm lẫn bản nháp cũ không: bản nháp đã có lô dán theo mẫu khác (hoặc dán thẳng
 * không chọn mẫu) thì lô cũ sẽ bị đọc theo mẫu mới và gộp với kết quả sắp dán.
 */
export function templateParamConflict(draft: TemplateParamDraft, id: TemplateId): boolean {
  return draft.batches.length > 0 && draft.templateId !== id;
}

/**
 * Wizard mở với `?template=<id>` (từ trang /admin/agent, D-54): chọn sẵn mẫu đó cho bản nháp rồi bỏ tham số
 * khỏi URL (để tải lại trang hay đổi mẫu sau đó không bị chọn lại). Id lạ / không phải mẫu wizard: chỉ bỏ
 * tham số. Bản nháp còn lô dán theo mẫu khác: không đổi mẫu, bỏ cả `?step=` (về bước 1, nơi thấy bản nháp
 * cũ và nút "Xoá nháp") và báo cho người dùng, thay vì lặng lẽ đọc lô cũ theo mẫu mới.
 */
export function useTemplateParam(draft: TemplateParamDraft, apply: (id: TemplateId) => void): void {
  const notify = useNotify();
  const [params, setParams] = useSearchParams();
  const raw = params.get('template');
  const latest = useRef({ draft, apply, notify });
  useEffect(() => {
    latest.current = { draft, apply, notify };
  });
  useEffect(() => {
    if (raw === null) return;
    const template = getTemplate(raw);
    const { draft: current, apply: applyTemplate, notify: toast } = latest.current;
    const conflict = template ? templateParamConflict(current, template.id) : false;
    if (template && !conflict) applyTemplate(template.id);
    if (template && conflict) {
      toast.info(
        t('onboarding.link.staleDraft', { n: current.batches.length, template: template.title }),
      );
    }
    setParams(
      (prev) => {
        const out = new URLSearchParams(prev);
        out.delete('template');
        if (conflict) out.delete('step');
        return out;
      },
      { replace: true },
    );
  }, [raw, setParams]);
}
