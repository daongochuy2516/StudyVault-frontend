import { ArrowLeft, CircleCheck, CircleMinus, CircleX, Flag, Info, SearchX } from 'lucide-react';
import { useMemo, type ReactNode } from 'react';
import { Badge, Button, EmptyState, ScrollArea, cx } from '../../components/ui';
import { t } from '../../i18n/t';
import type { TranslationKey } from '../../i18n/vi';
import { correctAnswerLabel, pickedIds } from './answers';
import { displayOptions, isBlank, type GradeResult, type Session, type Summary } from './engine';
import { OptionList } from './OptionList';
import { QuizText } from './QuizText';
import { isKeyed, type PlayerQuestion } from './types';
import { BackToTop } from './BackToTop';
import { GuestRetentionNote } from './exam/GuestRetentionNote';
import { useChunkedList } from './useChunkedList';
import { REVIEW_FILTERS, type ReviewFilter } from './useQuizView';

export interface ReviewScreenProps {
  session: Session;
  summary: Summary;
  /** Câu theo id; bài thi chấm trên máy chủ: đã điền đáp án được mở. */
  questionsById: ReadonlyMap<string, PlayerQuestion>;
  filter: ReviewFilter;
  onFilter: (filter: ReviewFilter) => void;
  /**
   * Có đúng / sai, đáp án, lời giải không (luyện tập: luôn; thi thử: công tắc showExplanationInExam
   * bật). Tắt: chỉ lựa chọn của người học, không huy hiệu đúng / sai, không đáp án (D-51).
   */
  detail: boolean;
  /** Nút quay về của tiêu đề mặc định. */
  onBack?: () => void;
  /** Khách xem lại bài thi chấm trên máy chủ: báo kết quả chỉ giữ 12 giờ. */
  guestRetention?: boolean;
  /** Thay tiêu đề mặc định (mở từ danh sách bài đã nộp). */
  header?: ReactNode;
  /** Bài mở lại từ server không có câu đánh dấu (chỉ lưu trên máy đã làm bài): bỏ bộ lọc đó. */
  hideFlagged?: boolean;
}

/** Công tắc tắt: chỉ lọc được theo dữ liệu của chính người học. */
/** Bộ lọc khi không có đúng / sai từng câu (công tắc tắt). */
export const CHOICE_FILTERS: readonly ReviewFilter[] = ['all', 'blank', 'flagged'];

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
  detail,
  onBack,
  guestRetention = false,
  header,
  hideFlagged = false,
}: ReviewScreenProps) {
  const flagged = useMemo(() => new Set(session.flagged), [session.flagged]);
  const entries = useMemo(
    () =>
      session.questionOrder.flatMap((qid, index) => {
        const q = questionsById.get(qid);
        if (!q) return [];
        if (!detail) {
          const own: GradeResult | null = isBlank(session.answers[qid]) ? 'blank' : null;
          return [{ q, index, result: own }];
        }
        const result = summary.results[qid];
        return result ? [{ q, index, result: result as GradeResult | null }] : [];
      }),
    [session.questionOrder, session.answers, questionsById, summary.results, detail],
  );
  const filters = (detail ? REVIEW_FILTERS : CHOICE_FILTERS).filter(
    (f) => !(hideFlagged && f === 'flagged'),
  );
  const active = filters.includes(filter) ? filter : 'all';
  const counts: Record<ReviewFilter, number> = {
    all: entries.length,
    // Đếm câu đang hiện, không lấy số của server: câu đã bị gỡ khỏi quiz vẫn tính điểm ở đó.
    wrong: entries.filter((e) => e.result === 'wrong').length,
    blank: entries.filter((e) => e.result === 'blank').length,
    correct: entries.filter((e) => e.result === 'correct').length,
    flagged: entries.filter((e) => flagged.has(e.q.id)).length,
  };
  const shown = entries.filter((e) =>
    active === 'all' ? true : active === 'flagged' ? flagged.has(e.q.id) : e.result === active,
  );
  const list = useChunkedList(shown.length, active, 30);
  // Công tắc tắt: báo rõ là chỉ có lựa chọn của mình (không đúng / sai, không đáp án).
  const choicesOnly = !detail;

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {header ?? (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={onBack}
            icon={<ArrowLeft className="size-4" aria-hidden="true" />}
          >
            {t('quiz.review.back')}
          </Button>
          <h1 className="text-xl font-semibold">{t('quiz.review.title')}</h1>
        </div>
      )}

      {guestRetention && <GuestRetentionNote />}

      {choicesOnly && (
        <p
          data-testid="quiz-explanations-hidden"
          className="flex items-start gap-2 rounded-xl border border-border bg-surface-2 p-3 text-sm text-muted"
        >
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('examGrading.review.choicesOnly')}
        </p>
      )}

      <ScrollArea
        axis="x"
        role="group"
        aria-label={t('quiz.review.filterLabel')}
        rootClassName="-mx-4 sm:mx-0"
        className="flex gap-2 overflow-x-auto px-4 pb-1 sm:flex-wrap sm:px-0"
      >
        {filters.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={active === f}
            onClick={() => onFilter(f)}
            className={cx(
              'inline-flex h-11 shrink-0 items-center gap-1.5 rounded-lg border px-4 text-sm font-medium transition-colors sm:h-9',
              active === f
                ? 'border-accent bg-accent text-accent-fg'
                : 'border-border bg-surface text-text hover:bg-surface-2',
            )}
          >
            {t(FILTER_KEY[f])}
            <span className="tabular-nums opacity-80">{counts[f]}</span>
          </button>
        ))}
      </ScrollArea>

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
            const badge = detail && result ? RESULT_BADGE[result] : null;
            const keyed = detail && isKeyed(q) ? q : null;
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
                  {badge && result && (
                    <Badge tone={badge.tone} icon={<ResultIcon result={result} />}>
                      {t(badge.key)}
                    </Badge>
                  )}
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
                          !keyed
                            ? 'text-text'
                            : result === 'correct'
                              ? 'text-success'
                              : 'text-danger',
                        )}
                      >
                        {typeof choice === 'string' && choice.trim()
                          ? choice
                          : t('quiz.review.noAnswer')}
                      </dd>
                    </div>
                    {keyed && (
                      <div className="flex gap-2">
                        <dt className="shrink-0 text-muted">{t('quiz.review.accepted')}</dt>
                        <dd className="min-w-0 break-words text-success">
                          {correctAnswerLabel(keyed, options)}
                        </dd>
                      </div>
                    )}
                  </dl>
                ) : (
                  <OptionList
                    question={q}
                    options={options}
                    selected={pickedIds(q, choice)}
                    reveal={detail}
                    interactive={false}
                    markPicked
                  />
                )}
                {detail && q.explanation_md && (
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
