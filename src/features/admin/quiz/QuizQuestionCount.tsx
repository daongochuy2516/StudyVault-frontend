import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';

/** "12 câu" trên dòng mục quiz ở tab Mục. Số câu đi kèm danh sách mục (items.quizzes). */
export function QuizQuestionCount({ count }: { count: number | undefined }) {
  if (count === undefined) return null;
  return (
    <span className="text-xs text-muted">
      {t('admin.items.questionCount', { count: formatCount(count) })}
    </span>
  );
}
