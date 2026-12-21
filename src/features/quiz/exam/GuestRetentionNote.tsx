import { Clock } from 'lucide-react';
import { t } from '../../../i18n/t';

/**
 * Khách xem kết quả / xem lại bài thi chấm trên máy chủ: server xoá phiên khách 12 giờ sau khi tạo
 * (prune_exam_data, 023), bản trên máy cũng hết hạn theo (revealStore). Dòng nhỏ, không chặn gì.
 */
export function GuestRetentionNote() {
  return (
    <p data-testid="exam-guest-retention" className="flex items-start gap-1.5 text-sm text-muted">
      <Clock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      {t('examGrading.guestRetention')}
    </p>
  );
}
