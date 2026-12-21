import { ArrowLeft, CircleCheck, CircleMinus, CircleX, Flag, Info, SearchX } from 'lucide-react';
import { useMemo } from 'react';
import { Badge, Button, EmptyState, cx } from '../../components/ui';
import { t } from '../../i18n/t';
import type { TranslationKey } from '../../i18n/vi';
import { correctAnswerLabel, pickedIds } from './answers';
import { displayOptions, type GradeResult, type Session, type Summary } from './engine';
import { OptionList } from './OptionList';
import { QuizText } from './QuizText';
import type { QuizQuestion } from './types';
import { BackToTop } from './BackToTop';
import { useChunkedList } from './useChunkedList';
import { REVIEW_FILTERS, type ReviewFilter } from './useQuizView';

export interface ReviewScreenProps {
  session: Session;
  summary: Summary;
  questionsById: ReadonlyMap<string, QuizQuestion>;
  filter: ReviewFilter;
  onFilter: (filter: ReviewFilter) => void;
  /** Luyện tập: luôn true; thi thử: theo cài đặt showExplanationInExam của quiz. */
  showExplanation: boolean;
  onBack: () => void;
}

const FILTER_KEY = {
  all: 'quiz.review.filter.all',
  wrong: 'quiz.review.filter.wrong',
  blank: 'quiz.review.filter.blank',
  flagged: 'quiz.review.filter.flagged',
  correct: 'quiz.review.filter.correct',
} as const;

const RESULT_BADGE: Record<
  GradeResult,
  { tone: 'success' | 'danger' | 'warning'; key: TranslationKey }
> = {
  correct: { tone: 'success', key: 'quiz.result.correct' },
  wrong: { tone: 'danger', key: 'quiz.result.wrong' },
  blank: { tone: 'warning', key: 'quiz.result.blank' },
};

function ResultIcon({ result }: { result: GradeResult }) {
  if (result === 'correct') return <CircleCheck className="size-3" aria-hidden="true" />;
  if (result === 'wrong') return <CircleX className="size-3" aria-hidden="true" />;
  return <CircleMinus className="size-3" aria-hidden="true" />;
}

/** Xem lại đáp án sau khi nộp (L16), lọc trên URL. */
export function ReviewScreen({
  session,
  summary,
  questionsById,
  filter,
  onFilter,
  showExplanation,
  onBack,
}: ReviewScreenProps) {
  const flagged = useMemo(() => new Set(session.flagged), [session.flagged]);
  const entries = useMemo(
    () =>
      session.questionOrder.flatMap((qid, index) => {
        const q = questionsById.get(qid);
        const result = summary.results[qid];
        return q && result ? [{ q, index, result }] : [];
      }),
    [session.questionOrder, questionsById, summary.results],
  );
  const counts: Record<ReviewFilter, number> = {
    all: entries.length,
    wrong: summary.wrong,
    blank: summary.blank,
    correct: summary.correct,
    flagged: entries.filter((e) => flagged.has(e.q.id)).length,
  };
  const shown = entries.filter((e) =>
    filter === 'all' ? true : filter === 'flagged' ? flagged.has(e.q.id) : e.result === filter,
  );
  const list = useChunkedList(shown.length, filter, 30);
  // Chỉ báo khi thật sự có giải thích bị ẩn, để người học khỏi tưởng quiz không có giải thích.
  const explanationsHidden = !showExplanation && entries.some((e) => Boolean(e.q.explanation_md));

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={onBack}
          icon={<ArrowLeft className="size-4" aria-hidden="true" />}
        >
          {t('quiz.review.back')}
        </Button>
        <h1 className="text-xl font-bold">{t('quiz.review.title')}</h1>
      </div>

      {explanationsHidden && (
        <p
          data-testid="quiz-explanations-hidden"
          className="flex items-start gap-2 rounded-xl border border-border bg-surface-2 p-3 text-sm text-muted"
        >
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('quiz.review.explanationHidden')}
        </p>
      )}

      <div
        role="group"
        aria-label={t('quiz.review.filterLabel')}
        className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0"
      >
        {REVIEW_FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => onFilter(f)}
            className={cx(
              'inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-4 text-sm font-medium transition-colors sm:h-9',
              filter === f
                ? 'border-accent bg-accent text-accent-fg'
                : 'border-border bg-surface text-text hover:bg-surface-2',
            )}
          >
            {t(FILTER_KEY[f])}
            <span className="tabular-nums opacity-80">{counts[f]}</span>
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={<SearchX className="size-6" aria-hidden="true" />}
          title={t('quiz.review.empty')}
        />
      ) : (
        <ol className="space-y-3">
          {shown.slice(0, list.limit).map(({ q, index, result }) => {
            const options = displayOptions(session, q);
            const choice = session.answers[q.id];
            const badge = RESULT_BADGE[result];
            return (
              <li
                key={q.id}
                className="space-y-3 rounded-2xl border border-border bg-surface p-4 [contain-intrinsic-size:auto_320px] [content-visibility:auto] sm:p-5"
              >
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-semibold">{t('quiz.grid.cell', { n: index + 1 })}</span>
                  <span className="text-muted">
                    {t('quiz.play.questionNumber', { n: q.number })}
                  </span>
                  <Badge tone={badge.tone} icon={<ResultIcon result={result} />}>
                    {t(badge.key)}
                  </Badge>
                  {flagged.has(q.id) && (
                    <Badge tone="warning" icon={<Flag className="size-3" aria-hidden="true" />}>
                      {t('quiz.grid.flagged')}
                    </Badge>
                  )}
                </div>
                <QuizText md={q.stem_md} variant="stem" className="font-medium" />
                {q.type === 'short_text' ? (
                  <dl className="space-y-1 text-sm">
                    <div className="flex gap-2">
                      <dt className="shrink-0 text-muted">{t('quiz.review.yourAnswer')}</dt>
                      <dd
                        className={cx(
                          'min-w-0 break-words whitespace-pre-wrap',
                          result === 'correct' ? 'text-success' : 'text-danger',
                        )}
                      >
                        {typeof choice === 'string' && choice.trim()
                          ? choice
                          : t('quiz.review.noAnswer')}
                      </dd>
                    </div>
                    <div className="flex gap-2">
                      <dt className="shrink-0 text-muted">{t('quiz.review.accepted')}</dt>
                      <dd className="min-w-0 break-words text-success">
                        {correctAnswerLabel(q, options)}
                      </dd>
                    </div>
                  </dl>
                ) : (
                  <OptionList
                    question={q}
                    options={options}
                    selected={pickedIds(q, choice)}
                    reveal
                    interactive={false}
                    markPicked
                  />
                )}
                {showExplanation && q.explanation_md && (
                  <div className="space-y-1 rounded-xl bg-surface-2 p-3">
                    <h3 className="text-sm font-semibold">{t('quiz.play.explanation')}</h3>
                    <QuizText md={q.explanation_md} />
                  </div>
                )}
              </li>
            );
          })}
        </ol>
      )}
      {list.hasMore && (
        <div key={list.limit} ref={list.sentinelRef} className="flex justify-center">
          <Button variant="secondary" onClick={list.showMore}>
            {t('quiz.list.more', { n: shown.length - list.limit })}
          </Button>
        </div>
      )}
      <BackToTop />
    </div>
  );
}
