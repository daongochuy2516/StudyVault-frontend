import { useState } from 'react';
import { errorMessage } from '../../api/errors';
import { useMyExamHistory } from '../../api/exams';
import { Button, LoadError } from '../../components/ui';
import { t } from '../../i18n/t';
import { formatCount } from '../../lib/format';
import { PastExamList } from '../quiz/history/PastExams';

const FIRST = 5;

/** Bài thi đã nộp gần đây ở mọi quiz (trang /me, D-75). Chưa nộp bài nào thì không vẽ. */
export function MyExamsSection() {
  const query = useMyExamHistory(null);
  const [all, setAll] = useState(false);
  if (!query.data && !query.isError) return null;
  const { sessions, total } = query.data ?? { sessions: [], total: 0 };
  if (query.data && sessions.length === 0) return null;
  return (
    <section aria-labelledby="me-exams" className="flex flex-col gap-3">
      <h2 id="me-exams" className="text-lg font-semibold text-text">
        {t('examGrading.history.meTitle')}
      </h2>
      {query.data ? (
        <PastExamList exams={all ? sessions : sessions.slice(0, FIRST)} showQuiz />
      ) : (
        <LoadError
          message={errorMessage(query.error)}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      )}
      {!all && sessions.length > FIRST && (
        <Button variant="secondary" className="self-start" onClick={() => setAll(true)}>
          {t('examGrading.history.more', { n: formatCount(sessions.length - FIRST) })}
        </Button>
      )}
      {all && total > sessions.length && (
        <p className="text-sm text-muted">
          {t('examGrading.history.partial', {
            shown: formatCount(sessions.length),
            total: formatCount(total),
          })}
        </p>
      )}
    </section>
  );
}
