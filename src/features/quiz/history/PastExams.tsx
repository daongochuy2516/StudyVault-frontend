import { ChevronRight, History, Timer } from 'lucide-react';
import { Link } from 'react-router';
import { useMyExamHistory, type PastExam } from '../../../api/exams';
import { Badge, ButtonLink } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatCount, formatDate, formatTime } from '../../../lib/format';
import { formatDuration } from '../util';
import { HISTORY_SEARCH, pastExamHref } from './links';

/** Nút "Bài đã nộp (N)" ở màn Thiết lập; chưa nộp bài nào thì không vẽ. */
export function PastExamsButton({ itemId }: { itemId: string }) {
  const total = useMyExamHistory(itemId).data?.total ?? 0;
  if (total === 0) return null;
  return (
    <ButtonLink
      to={HISTORY_SEARCH}
      variant="secondary"
      size="sm"
      icon={<History className="size-4" aria-hidden="true" />}
    >
      {t('examGrading.history.open', { n: formatCount(total) })}
    </ButtonLink>
  );
}

export function submittedLabel(iso: string): string {
  return t('examGrading.history.submittedAt', {
    time: formatTime(new Date(iso)),
    date: formatDate(iso),
  });
}

/** Nhãn của bài nộp trễ / tự nộp khi hết giờ / làm lúc mất mạng. */
export function PastExamFlags({
  exam,
}: {
  exam: { late: boolean; auto_submitted?: boolean; time_unverified: boolean };
}) {
  return (
    <>
      {exam.auto_submitted && (
        <Badge tone="warning" icon={<Timer className="size-3" aria-hidden="true" />}>
          {t('quiz.result.timedOut')}
        </Badge>
      )}
      {exam.late && <Badge tone="warning">{t('examGrading.result.late')}</Badge>}
      {exam.time_unverified && <Badge>{t('examGrading.result.unverified')}</Badge>}
    </>
  );
}

/** Danh sách bài đã nộp, mỗi dòng là một link mở lại bài đó. */
export function PastExamList({
  exams,
  showQuiz = false,
}: {
  exams: readonly PastExam[];
  /** Danh sách của nhiều quiz (trang /me): ghi tên quiz và không gian. */
  showQuiz?: boolean;
}) {
  return (
    <ul className="divide-y divide-border overflow-hidden rounded-2xl border border-border bg-surface">
      {exams.map((exam) => (
        <li key={exam.session_id}>
          <Link
            to={pastExamHref(exam, showQuiz)}
            className="flex items-center gap-3 p-4 transition-colors hover:bg-surface-2 focus-visible:-outline-offset-2 sm:gap-4"
          >
            <span className="w-14 shrink-0 text-xl font-semibold tabular-nums text-text">
              {exam.score_pct}%
            </span>
            <span className="min-w-0 flex-1 space-y-1">
              {showQuiz && (
                <span className="block font-medium break-words text-text">{exam.title}</span>
              )}
              <span className={showQuiz ? 'block text-sm text-muted' : 'block text-text'}>
                {submittedLabel(exam.submitted_at)}
              </span>
              <span className="block text-sm text-muted">
                {t('quiz.result.sectionScore', {
                  correct: formatCount(exam.correct),
                  total: formatCount(exam.total),
                })}
                {exam.duration_s !== null && ` · ${formatDuration(exam.duration_s)}`}
                {showQuiz && ` · ${exam.space_title}`}
              </span>
              <span className="flex flex-wrap gap-1.5 empty:hidden">
                <PastExamFlags exam={exam} />
              </span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-muted" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
