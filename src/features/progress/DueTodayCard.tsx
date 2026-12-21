import { CalendarCheck, CalendarClock, CloudAlert, RotateCw } from 'lucide-react';
import { Link } from 'react-router';
import { useMyDueSummary, type DueQuiz } from '../../api/progress';
import { Badge, Button, ButtonLink, Spinner } from '../../components/ui';
import { t } from '../../i18n/t';
import { formatCount } from '../../lib/format';

/** Link mở màn Thiết lập của quiz với thẻ "Ôn tập đến hạn" được làm nổi (P6-12). */
export const dueHref = (q: Pick<DueQuiz, 'space_slug' | 'item_slug'>) =>
  `/s/${q.space_slug}/${q.item_slug}?preset=due`;

/** Thẻ "Hôm nay cần ôn" ở /me: quiz còn câu đến hạn (my_due_summary), quá hạn lâu nhất trước. */
export function DueTodayCard() {
  const query = useMyDueSummary();
  const list = query.data ?? [];
  // Tổng do server tính trên mọi quiz đến hạn (danh sách chỉ có ≤ 50 quiz quá hạn lâu nhất).
  const total = list[0]?.total_due ?? 0;
  const quizzes = Math.max(list[0]?.total_quizzes ?? 0, list.length);

  let body;
  if (query.isPending) {
    body = (
      <p className="flex items-center gap-2 text-sm text-muted" role="status">
        <Spinner size="sm" />
        {t('ui.loading')}
      </p>
    );
  } else if (query.isError) {
    body = (
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center" role="alert">
        <p className="flex min-w-0 flex-1 items-start gap-2 text-sm text-warning">
          <CloudAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('review.me.failed')}
        </p>
        <Button
          variant="secondary"
          size="sm"
          onClick={() => void query.refetch()}
          loading={query.isFetching}
          icon={<RotateCw className="size-4" aria-hidden="true" />}
        >
          {t('review.me.retry')}
        </Button>
      </div>
    );
  } else if (list.length === 0) {
    body = (
      <p className="flex items-center gap-2 text-sm text-muted">
        <CalendarCheck className="size-4 shrink-0 text-success" aria-hidden="true" />
        {t('review.me.empty')}
      </p>
    );
  } else {
    body = (
      <>
        <p className="text-sm text-muted">
          {t('review.me.total', { n: formatCount(total), quizzes: formatCount(quizzes) })}
          {quizzes > list.length &&
            ` ${t('review.me.partial', { shown: formatCount(list.length) })}`}
        </p>
        <ul className="flex flex-col divide-y divide-border">
          {list.map((q) => (
            <li key={q.quiz_id} className="flex items-center gap-3 py-2">
              <div className="min-w-0 flex-1">
                <Link
                  to={dueHref(q)}
                  className="flex min-h-11 items-center font-medium break-words text-text underline-offset-2 hover:underline sm:block sm:min-h-0"
                >
                  {q.title}
                </Link>
                <p className="truncate text-xs text-muted">{q.space_title}</p>
              </div>
              <Badge tone="accent">{t('review.me.count', { n: formatCount(q.due) })}</Badge>
              <ButtonLink
                to={dueHref(q)}
                variant="secondary"
                size="sm"
                aria-label={t('review.me.openLabel', { title: q.title })}
                className="shrink-0"
              >
                {t('review.me.open')}
              </ButtonLink>
            </li>
          ))}
        </ul>
      </>
    );
  }

  return (
    <section
      aria-labelledby="me-due"
      data-testid="due-today"
      className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
          <CalendarClock className="size-5" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 id="me-due" className="font-semibold text-text">
            {t('review.me.title')}
          </h2>
          <p className="text-sm text-muted">{t('review.me.body')}</p>
        </div>
      </div>
      {body}
    </section>
  );
}
