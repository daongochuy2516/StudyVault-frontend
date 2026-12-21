import { CircleCheck } from 'lucide-react';
import type { SpaceItemProgress } from '../../api/progress';
import { Badge } from '../../components/ui';
import { t } from '../../i18n/t';
import { formatCount } from '../../lib/format';

/**
 * Tiến độ của tôi trên một mục ở trang không gian (P5-09): quiz = điểm tốt nhất, câu sai còn lại,
 * số câu đã làm; bài học = % đã đọc hoặc "Đã xong". Không có gì để hiện thì không vẽ.
 */
export function ItemProgressBadge({ progress }: { progress: SpaceItemProgress }) {
  if (progress.type === 'lesson') {
    if (progress.completed_at !== null) {
      return (
        <span className="mt-1 flex flex-wrap gap-1.5">
          <Badge tone="success" icon={<CircleCheck className="size-3" aria-hidden="true" />}>
            {t('progress.space.done')}
          </Badge>
        </span>
      );
    }
    if (progress.ratio === null) return null;
    return (
      <span className="mt-1 flex flex-wrap gap-1.5">
        <Badge tone="accent">
          {t('progress.space.read', { pct: Math.round(progress.ratio * 100) })}
        </Badge>
      </span>
    );
  }

  const seen = Math.min(progress.seen_count, progress.question_count);
  return (
    <span className="mt-1 flex flex-wrap gap-1.5">
      {progress.best_score_pct !== null && (
        <Badge tone="success">{t('progress.space.best', { pct: progress.best_score_pct })}</Badge>
      )}
      {progress.wrong_remaining > 0 && (
        <Badge tone="danger">
          {t('progress.space.wrong', { n: formatCount(progress.wrong_remaining) })}
        </Badge>
      )}
      {progress.question_count > 0 && seen > 0 && (
        <Badge>
          {t('progress.space.seen', {
            done: formatCount(seen),
            total: formatCount(progress.question_count),
          })}
        </Badge>
      )}
    </span>
  );
}
