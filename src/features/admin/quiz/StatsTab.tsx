import { ChartNoAxesColumn } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import { errorMessage } from '../../../api/errors';
import { useQuizStats, type QuizStats } from '../../../api/progress';
import { useAuth } from '../../../auth/AuthContext';
import {
  Button,
  DESKTOP_QUERY,
  EmptyState,
  LoadError,
  PageSkeleton,
  ScrollArea,
  useMediaQuery,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatCount, formatDate, formatRelative } from '../../../lib/format';
import type { QuizData } from '../../quiz/types';
import { plainPreview } from './quizEditorMeta';

type TopWrong = QuizStats['top_wrong'][number];
type Taker = QuizStats['takers'][number];

const pctText = (v: number | null) => (v === null ? t('progress.stats.dash') : `${v}%`);

/** Ô 375px chỉ rộng ~85px chữ: `shortLabel` thay nhãn dài để không xuống dòng giữa cụm từ. */
function Tile({
  label,
  shortLabel,
  value,
}: {
  label: string;
  shortLabel?: string;
  value: ReactNode;
}) {
  return (
    <div className="rounded-xl border border-border bg-surface p-3 sm:p-4">
      <div className="text-2xl font-semibold tabular-nums text-text">{value}</div>
      {shortLabel ? (
        <div className="text-sm text-muted">
          <span className="sm:hidden">{shortLabel}</span>
          <span className="hidden sm:inline">{label}</span>
        </div>
      ) : (
        <div className="text-sm text-muted">{label}</div>
      )}
    </div>
  );
}

/** Server trả tới 500 người làm: hiện từng trang để danh sách thẻ trên điện thoại không dài vô tận. */
const TAKERS_PAGE = 20;

function When({ iso }: { iso: string | null }) {
  if (!iso) return <span className="text-muted">{t('progress.stats.dash')}</span>;
  return (
    <time dateTime={iso} data-tooltip={formatDate(iso)}>
      {formatRelative(iso)}
    </time>
  );
}

/** Mở câu ở tab Câu hỏi (lọc đúng phần + số câu). */
function QuestionLink({ row }: { row: TopWrong }) {
  return (
    <Link
      to={{ search: `?section=${encodeURIComponent(row.section_id)}&q=${row.number}` }}
      className="inline-flex min-h-11 min-w-11 items-center font-medium text-accent underline-offset-2 hover:underline sm:min-h-0 sm:min-w-0"
    >
      {t('progress.stats.question', { n: row.number })}
    </Link>
  );
}

function TopWrongList({
  rows,
  sectionTitles,
  desktop,
}: {
  rows: TopWrong[];
  sectionTitles: ReadonlyMap<string, string>;
  desktop: boolean;
}) {
  if (desktop) {
    return (
      <ScrollArea axis="x" className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-surface-2 text-xs text-muted">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">
                {t('progress.stats.col.question')}
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                {t('progress.stats.col.section')}
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                {t('progress.stats.col.stem')}
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                {t('progress.stats.col.wrongCount')}
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                {t('progress.stats.col.stillWrong')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => (
              <tr key={r.question_id}>
                <td className="px-4 py-3 whitespace-nowrap">
                  <QuestionLink row={r} />
                </td>
                <td className="px-4 py-3 text-muted">{sectionTitles.get(r.section_id) ?? ''}</td>
                <td className="max-w-md px-4 py-3 text-text">{plainPreview(r.stem_md, 120)}</td>
                <td className="px-4 py-3 whitespace-nowrap tabular-nums text-danger">
                  {t('progress.stats.wrongCell', { wrong: r.wrong, seen: r.seen })}
                </td>
                <td className="px-4 py-3 whitespace-nowrap tabular-nums text-muted">
                  {t('progress.stats.stillWrong', { n: r.users_wrong_remaining })}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollArea>
    );
  }
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.question_id} className="rounded-xl border border-border bg-surface p-4">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <QuestionLink row={r} />
            <span className="text-xs text-muted">{sectionTitles.get(r.section_id) ?? ''}</span>
          </div>
          <p className="mt-1 text-sm break-words text-text">{plainPreview(r.stem_md, 120)}</p>
          <p className="mt-2 flex flex-wrap gap-x-3 text-xs tabular-nums">
            <span className="text-danger">
              {t('progress.stats.wrongCell', { wrong: r.wrong, seen: r.seen })}
            </span>
            <span className="text-muted">
              {t('progress.stats.stillWrong', { n: r.users_wrong_remaining })}
            </span>
          </p>
        </li>
      ))}
    </ul>
  );
}

function takerHref(id: string) {
  return `/admin/users/${id}?tab=progress`;
}

function TakerName({ taker }: { taker: Taker }) {
  return (
    <div className="min-w-0">
      <Link
        to={takerHref(taker.user_id)}
        className="inline-flex min-h-11 items-center font-medium break-words text-accent underline-offset-2 hover:underline sm:min-h-0"
      >
        {taker.display_name}
      </Link>
      {taker.email && <div className="text-xs break-all text-muted">{taker.email}</div>}
    </div>
  );
}

function TakersList({ rows, desktop }: { rows: Taker[]; desktop: boolean }) {
  const [shown, setShown] = useState(TAKERS_PAGE);
  const visible = rows.slice(0, shown);
  const rest = rows.length - visible.length;
  return (
    <>
      <TakersRows rows={visible} desktop={desktop} />
      {rest > 0 && (
        <Button
          variant="secondary"
          className="self-start"
          onClick={() => setShown((n) => n + TAKERS_PAGE)}
        >
          {t('progress.stats.takersMore', { n: formatCount(rest) })}
        </Button>
      )}
    </>
  );
}

function TakersRows({ rows, desktop }: { rows: Taker[]; desktop: boolean }) {
  if (desktop) {
    return (
      <ScrollArea axis="x" className="overflow-x-auto rounded-xl border border-border bg-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-border bg-surface-2 text-xs text-muted">
            <tr>
              <th scope="col" className="px-4 py-3 font-medium">
                {t('progress.stats.col.name')}
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                {t('progress.stats.col.attempts')}
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                {t('progress.stats.col.last')}
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                {t('progress.stats.col.best')}
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                {t('progress.stats.col.wrong')}
              </th>
              <th scope="col" className="px-4 py-3 font-medium">
                {t('progress.stats.col.lastAt')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {rows.map((r) => (
              <tr key={r.user_id}>
                <td className="px-4 py-3">
                  <TakerName taker={r} />
                </td>
                <td className="px-4 py-3 tabular-nums">{formatCount(r.attempts)}</td>
                <td className="px-4 py-3 tabular-nums">{pctText(r.last_score_pct)}</td>
                <td className="px-4 py-3 tabular-nums">{pctText(r.best_score_pct)}</td>
                <td className="px-4 py-3 tabular-nums">{formatCount(r.wrong_remaining)}</td>
                <td className="px-4 py-3 whitespace-nowrap text-muted">
                  <When iso={r.last_activity_at} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollArea>
    );
  }
  return (
    <ul className="space-y-3">
      {rows.map((r) => (
        <li key={r.user_id} className="rounded-xl border border-border bg-surface p-4">
          <TakerName taker={r} />
          <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
            <dt className="text-muted">{t('progress.stats.col.attempts')}</dt>
            <dd className="tabular-nums">{formatCount(r.attempts)}</dd>
            <dt className="text-muted">{t('progress.stats.col.last')}</dt>
            <dd className="tabular-nums">{pctText(r.last_score_pct)}</dd>
            <dt className="text-muted">{t('progress.stats.col.best')}</dt>
            <dd className="tabular-nums">{pctText(r.best_score_pct)}</dd>
            <dt className="text-muted">{t('progress.stats.col.wrong')}</dt>
            <dd className="tabular-nums">{formatCount(r.wrong_remaining)}</dd>
            <dt className="text-muted">{t('progress.stats.col.lastAt')}</dt>
            <dd>
              <When iso={r.last_activity_at} />
            </dd>
          </dl>
        </li>
      ))}
    </ul>
  );
}

/**
 * Tab Thống kê của trang soạn quiz (P5-10, P5-10b): số lượt, số người, điểm trung bình, tối đa 20
 * câu sai nhiều nhất, và "Ai đã làm" (server chỉ trả danh sách này cho admin, D-20).
 */
export function StatsTab({ quiz }: { quiz: QuizData }) {
  const query = useQuizStats(quiz.item_id, true);
  // Người soạn không phải admin: server luôn trả takers rỗng (D-20), không phải "chưa ai làm".
  const { isAdmin } = useAuth();
  const desktop = useMediaQuery(DESKTOP_QUERY, true);
  const sectionTitles = new Map(
    quiz.sections.map((s) => [s.id, s.title || t('quiz.untitledSection')]),
  );

  if (query.isPending) return <PageSkeleton variant="list" />;
  if (query.isError) {
    return (
      <LoadError
        message={errorMessage(query.error)}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  }
  const stats = query.data;
  if (stats.attempts === 0 && stats.top_wrong.length === 0 && stats.takers.length === 0) {
    return (
      <EmptyState
        icon={<ChartNoAxesColumn className="size-6" aria-hidden="true" />}
        title={t('progress.stats.none')}
        body={t('progress.stats.noneBody')}
      />
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-3 gap-2 sm:gap-3">
        <Tile label={t('progress.stats.attempts')} value={formatCount(stats.attempts)} />
        <Tile label={t('progress.stats.users')} value={formatCount(stats.users)} />
        <Tile
          label={t('progress.stats.avg')}
          shortLabel={t('progress.stats.avgShort')}
          value={pctText(stats.avg_score_pct)}
        />
      </div>
      {stats.exam_flags && (stats.exam_flags.late > 0 || stats.exam_flags.time_unverified > 0) && (
        <p className="text-sm text-muted">
          {t('progress.stats.examFlags', {
            late: stats.exam_flags.late,
            unverified: stats.exam_flags.time_unverified,
          })}
        </p>
      )}

      <section aria-labelledby="stats-top-wrong" className="flex flex-col gap-3">
        <h3 id="stats-top-wrong" className="font-semibold text-text">
          {t('progress.stats.topWrong')}
        </h3>
        {stats.top_wrong.length === 0 ? (
          <p className="text-sm text-muted">{t('progress.stats.topWrongEmpty')}</p>
        ) : (
          <TopWrongList rows={stats.top_wrong} sectionTitles={sectionTitles} desktop={desktop} />
        )}
      </section>

      <section aria-labelledby="stats-takers" className="flex flex-col gap-3">
        <h3 id="stats-takers" className="font-semibold text-text">
          {t('progress.stats.takers')}
        </h3>
        {!isAdmin ? (
          <p className="text-sm text-muted">{t('progress.stats.takersAdminOnly')}</p>
        ) : stats.takers.length === 0 ? (
          <p className="text-sm text-muted">{t('progress.stats.takersEmpty')}</p>
        ) : (
          <TakersList rows={stats.takers} desktop={desktop} />
        )}
      </section>
    </div>
  );
}
