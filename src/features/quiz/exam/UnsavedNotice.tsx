import { CloudOff } from 'lucide-react';
import { t } from '../../../i18n/t';

/** Bài thi cố định thời gian: câu trả lời mới chưa lưu được lên server (mất mạng). */
export function UnsavedNotice() {
  return (
    <p
      role="status"
      data-testid="exam-unsaved"
      className="flex items-start gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-text"
    >
      <CloudOff className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
      {t('examGrading.fixed.unsaved')}
    </p>
  );
}
