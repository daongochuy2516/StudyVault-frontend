import { BookOpenText, CircleCheck, ClipboardList, Inbox, Trash2, Undo2 } from 'lucide-react';
import { Link } from 'react-router';
import type { ProgressOverview as Overview } from '../../api/progress';
import { Badge, EmptyState, IconButton } from '../../components/ui';
import { t } from '../../i18n/t';
import { formatCount, formatDate, formatRelative } from '../../lib/format';

export type OverviewQuiz = Overview['quizzes'][number];
export type OverviewLesson = Overview['lessons'][number];

export interface ProgressOverviewProps {
  data: Overview;
  /** true: trang /me của chính mình; false: admin xem tiến độ của người khác (/admin/users/:id). */
  self: boolean;
  /** Chỉ trang /me: xoá tiến độ của một quiz (nơi gọi hỏi xác nhận). */
  onDeleteQuiz?: (quiz: OverviewQuiz) => void;
}

const itemHref = (x: { space_slug: string; item_slug: string }) =>
  `/s/${x.space_slug}/${x.item_slug}`;

function When({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} data-tooltip={formatDate(iso)}>
      {formatRelative(iso)}
    </time>
  );
}

function QuizCard({
  quiz,
  self,
  onDelete,
}: {
  quiz: OverviewQuiz;
  self: boolean;
  onDelete?: (quiz: OverviewQuiz) => void;
}) {
  const href = itemHref(quiz);
  return (
    <li className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
          <ClipboardList className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <Link
            to={href}
            className="flex min-h-11 items-center font-medium break-words text-text underline-offset-2 hover:underline sm:block sm:min-h-0"
          >
            {quiz.title}
          </Link>
          <p className="truncate text-xs text-muted">{quiz.space_title}</p>
        </div>
        {self && onDelete && (
          <IconButton
            label={t('progress.quiz.deleteOne', { title: quiz.title })}
            variant="danger"
            icon={<Trash2 className="size-4" aria-hidden="true" />}
            onClick={() => onDelete(quiz)}
          />
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {quiz.attempts > 0 ? (
          <>
            {quiz.last_score_pct !== null && (
              <Badge tone="accent">{t('progress.quiz.last', { pct: quiz.last_score_pct })}</Badge>
            )}
            {quiz.best_score_pct !== null && (
              <Badge tone="success">{t('progress.quiz.best', { pct: quiz.best_score_pct })}</Badge>
            )}
            <Badge>{t('progress.quiz.attempts', { n: formatCount(quiz.attempts) })}</Badge>
          </>
        ) : (
          <Badge>{t('progress.quiz.noFinished')}</Badge>
        )}
        {quiz.flagged > 0 && (
          <Badge>{t('progress.quiz.flagged', { n: formatCount(quiz.flagged) })}</Badge>
        )}
      </div>

      <div className="flex flex-col gap-2 text-sm sm:flex-row sm:items-center sm:justify-between">
        <p className={quiz.wrong_remaining > 0 ? 'text-danger' : 'text-muted'}>
          {quiz.wrong_remaining > 0
            ? t('progress.quiz.wrongRemaining', { n: formatCount(quiz.wrong_remaining) })
            : t('progress.quiz.noWrong')}
          <span className="text-muted">
            {' · '}
            {t('progress.quiz.lastAt')} <When iso={quiz.last_activity_at} />
          </span>
        </p>
        {self && (
          <Link
            to={href}
            className="inline-flex h-11 w-fit items-center gap-1.5 rounded-lg px-3 text-sm font-medium text-accent transition-colors hover:bg-accent-soft sm:h-8 sm:px-2"
          >
            {quiz.wrong_remaining > 0 && <Undo2 className="size-4" aria-hidden="true" />}
            {quiz.wrong_remaining > 0 ? t('progress.quiz.retryWrong') : t('progress.quiz.open')}
            <span className="sr-only">: {quiz.title}</span>
          </Link>
        )}
      </div>
    </li>
  );
}

function LessonRow({ lesson }: { lesson: OverviewLesson }) {
  const ratio = lesson.position.ratio;
  const pct = ratio === undefined ? null : Math.round(ratio * 100);
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-4">
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
          <BookOpenText className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 flex-1">
          <Link
            to={itemHref(lesson)}
            className="flex min-h-11 items-center font-medium break-words text-text underline-offset-2 hover:underline sm:block sm:min-h-0"
          >
            {lesson.title}
          </Link>
          <p className="truncate text-xs text-muted">{lesson.space_title}</p>
        </div>
      </div>
      {pct !== null && (
        <div className="space-y-1">
          <div className="flex items-baseline justify-between gap-3 text-xs text-muted">
            <span>{t('progress.lesson.read', { pct })}</span>
            <When iso={lesson.updated_at} />
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
            <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
          </div>
        </div>
      )}
    </li>
  );
}

/**
 * Danh sách quiz đã làm và bài đang đọc dở (P5-07). Dùng chung cho /me và tab Tiến độ của admin
 * (P5-10b); chỉ /me có nút xoá / làm lại.
 */
export function ProgressOverview({ data, self, onDeleteQuiz }: ProgressOverviewProps) {
  const reading = data.lessons.filter((l) => l.completed_at === null);
  const doneCount = data.lessons.length - reading.length;

  if (!self && data.quizzes.length === 0 && data.lessons.length === 0) {
    return (
      <EmptyState
        icon={<Inbox className="size-6" aria-hidden="true" />}
        title={t('people.user.progressEmpty')}
      />
    );
  }

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="progress-quizzes" className="flex flex-col gap-3">
        <h2 id="progress-quizzes" className="text-lg font-semibold text-text">
          {t('progress.quizzes.title')}
        </h2>
        {data.quizzes.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="size-6" aria-hidden="true" />}
            title={self ? t('progress.quizzes.empty') : t('progress.quizzes.emptyOther')}
            body={self ? t('progress.quizzes.emptyBody') : undefined}
          />
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {data.quizzes.map((q) => (
              <QuizCard key={q.item_id} quiz={q} self={self} onDelete={onDeleteQuiz} />
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="progress-lessons" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="progress-lessons" className="text-lg font-semibold text-text">
            {t('progress.lessons.title')}
          </h2>
          {doneCount > 0 && (
            <p className="flex items-center gap-1 text-sm text-muted">
              <CircleCheck className="size-4 text-success" aria-hidden="true" />
              {t('progress.lessons.doneCount', { n: formatCount(doneCount) })}
            </p>
          )}
        </div>
        {reading.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-6 text-center text-sm text-muted">
            {t('progress.lessons.empty')}
          </p>
        ) : (
          <ul className="grid gap-3 lg:grid-cols-2">
            {reading.map((l) => (
              <LessonRow key={l.item_id} lesson={l} />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
