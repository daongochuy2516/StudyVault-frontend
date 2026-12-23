import {
  ArrowLeft,
  CalendarClock,
  Clock,
  CloudAlert,
  CloudCheck,
  EyeOff,
  ListChecks,
  RotateCcw,
  Timer,
  Undo2,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge, Button, ButtonLink, Spinner, cx } from '../../components/ui';
import { t } from '../../i18n/t';
import { formatCount } from '../../lib/format';
import { NextReview } from './DueReviewCard';
import { GuestRetentionNote } from './exam/GuestRetentionNote';
import type { Summary } from './engine';
import type { SyncState } from './progress/types';
import { formatDuration } from './util';

export interface ResultScreenProps {
  summary: Summary;
  mode: 'practice' | 'exam';
  backHref: string;
  /** Nhãn nút quay về; mặc định "Về không gian". */
  backLabel?: string;
  onRetryWrong: () => void;
  onRetryAll: () => void;
  onReview: () => void;
  onSetup: () => void;
  /** Tài khoản: trạng thái lưu lượt vừa nộp lên server. Khách: không truyền / 'idle'. */
  syncState?: SyncState;
  /**
   * Tài khoản (P6-12): lịch ôn của quiz sau khi lượt đã lưu. null / không truyền = không hiện
   * (khách, đang lưu, đang tải lại).
   */
  nextReview?: { due: number; nextDueAt: string | null } | null;
  /** Khách xem kết quả bài thi chấm trên máy chủ: báo kết quả chỉ giữ 12 giờ. */
  guestRetention?: boolean;
}

/** "Còn N câu đến hạn ôn" hoặc "Lần ôn tới: …" (P6-12). */
function ReviewLine({ due, nextDueAt }: { due: number; nextDueAt: string | null }) {
  if (due <= 0 && !nextDueAt) return null;
  return (
    <p
      data-testid="next-review"
      className="flex items-center justify-center gap-1.5 text-sm text-muted sm:justify-start"
    >
      <CalendarClock className="size-4 shrink-0 text-accent" aria-hidden="true" />
      {due > 0 ? (
        <span>{t('review.result.dueNow', { n: formatCount(due) })}</span>
      ) : (
        nextDueAt && <NextReview iso={nextDueAt} />
      )}
    </p>
  );
}

function SyncLine({ state }: { state: SyncState }) {
  if (state === 'idle') return null;
  const failed = state === 'error' || state === 'rejected';
  return (
    <p
      role="status"
      className={cx(
        'flex items-center justify-center gap-1.5 text-sm sm:justify-start',
        failed ? 'text-warning' : 'text-muted',
      )}
    >
      {state === 'saving' && <Spinner size="sm" />}
      {state === 'saved' && <CloudCheck className="size-4 text-success" aria-hidden="true" />}
      {failed && <CloudAlert className="size-4" aria-hidden="true" />}
      {t(`progress.sync.${state}`)}
    </p>
  );
}

function ScoreRing({ pct }: { pct: number }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative size-36 shrink-0">
      <svg viewBox="0 0 120 120" className="size-full -rotate-90" aria-hidden="true">
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="12" className="stroke-surface-2" />
        <circle
          cx="60"
          cy="60"
          r={r}
          fill="none"
          strokeWidth="12"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct / 100)}
          className={pct >= 50 ? 'stroke-success' : 'stroke-danger'}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-semibold tabular-nums">{pct}%</span>
        <span className="text-xs text-muted">{t('quiz.result.score')}</span>
      </div>
    </div>
  );
}

/** Ô số liệu: nhãn trên, số dưới. Màu chỉ nằm ở chấm cạnh nhãn (đúng / sai / bỏ trống), số giữ màu chữ. */
function Tile({ label, value, dot }: { label: string; value: ReactNode; dot?: string }) {
  return (
    <div className="space-y-1 rounded-xl border border-border bg-surface p-3">
      <div className="flex items-center gap-2 text-sm text-muted">
        {dot && <span className={cx('size-2 shrink-0 rounded-full', dot)} aria-hidden="true" />}
        {label}
      </div>
      <div className="text-2xl font-medium tabular-nums text-text">{value}</div>
    </div>
  );
}

/** Màn kết quả (L14, L15). */
export function ResultScreen({
  summary,
  mode,
  backHref,
  backLabel,
  onRetryWrong,
  onRetryAll,
  onReview,
  onSetup,
  syncState = 'idle',
  nextReview = null,
  guestRetention = false,
}: ResultScreenProps) {
  const retryCount = summary.wrong + summary.blank;
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <section
        aria-labelledby="quiz-result-title"
        className="space-y-5 rounded-2xl border border-border bg-surface p-5 sm:p-6"
      >
        <div className="flex flex-col items-center gap-5 sm:flex-row">
          <ScoreRing pct={summary.scorePct} />
          <div className="space-y-2 text-center sm:text-left">
            <h1 id="quiz-result-title" className="text-2xl font-semibold">
              {t('quiz.result.title')}
            </h1>
            <p className="text-muted">
              {t('quiz.result.summary', { correct: summary.correct, total: summary.total })}
            </p>
            <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
              <Badge tone="accent">
                {mode === 'exam' ? t('quiz.mode.exam') : t('quiz.mode.practice')}
              </Badge>
              {(summary.timedOut || summary.autoSubmitted) && (
                <span
                  data-tooltip={summary.autoSubmitted ? t('examGrading.fixed.autoHint') : undefined}
                >
                  <Badge tone="warning" icon={<Timer className="size-3" aria-hidden="true" />}>
                    {t('quiz.result.timedOut')}
                  </Badge>
                </span>
              )}
              {summary.late && (
                <span data-tooltip={t('examGrading.result.lateHint')}>
                  <Badge tone="warning">{t('examGrading.result.late')}</Badge>
                </span>
              )}
              {summary.timeUnverified && (
                <span data-tooltip={t('examGrading.result.unverifiedHint')}>
                  <Badge tone="neutral">{t('examGrading.result.unverified')}</Badge>
                </span>
              )}
            </div>
            <SyncLine state={syncState} />
            {nextReview && <ReviewLine due={nextReview.due} nextDueAt={nextReview.nextDueAt} />}
            {guestRetention && <GuestRetentionNote />}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          <Tile label={t('quiz.result.correct')} value={summary.correct} dot="bg-success" />
          <Tile label={t('quiz.result.wrong')} value={summary.wrong} dot="bg-danger" />
          <Tile label={t('quiz.result.blank')} value={summary.blank} dot="bg-warning" />
          <Tile
            label={t('quiz.result.duration')}
            value={
              <span className="inline-flex items-center gap-2">
                <Clock className="size-4 text-muted" aria-hidden="true" />
                {formatDuration(summary.durationSec)}
              </span>
            }
          />
        </div>
        {!summary.detail && (
          <p
            data-testid="quiz-result-no-detail"
            className="flex items-start gap-2 rounded-xl border border-border bg-surface-2 p-3 text-sm text-muted"
          >
            <EyeOff className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('examGrading.result.scoreOnly')}
          </p>
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          {summary.detail && (
            <Button
              onClick={onRetryWrong}
              disabled={retryCount === 0}
              icon={<Undo2 className="size-4" aria-hidden="true" />}
            >
              {t('quiz.result.retryWrong', { n: retryCount })}
            </Button>
          )}
          <Button
            variant={summary.detail ? 'secondary' : 'primary'}
            onClick={onRetryAll}
            icon={<RotateCcw className="size-4" aria-hidden="true" />}
          >
            {t('quiz.result.retryAll')}
          </Button>
          <Button
            variant="secondary"
            onClick={onReview}
            icon={<ListChecks className="size-4" aria-hidden="true" />}
          >
            {t('quiz.result.review')}
          </Button>
        </div>
      </section>

      {summary.perSection.length > 1 && (
        <section
          aria-labelledby="quiz-result-sections"
          className="space-y-3 rounded-2xl border border-border bg-surface p-5 sm:p-6"
        >
          <h2 id="quiz-result-sections" className="font-semibold">
            {t('quiz.result.bySection')}
          </h2>
          <ul className="space-y-3">
            {summary.perSection.map((s) => {
              const pct = s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0;
              return (
                <li key={s.sectionId} className="space-y-1">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="min-w-0 truncate">{s.title || t('quiz.untitledSection')}</span>
                    <span className="shrink-0 tabular-nums text-muted">
                      {t('quiz.result.sectionScore', { correct: s.correct, total: s.total })}
                    </span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-surface-2" aria-hidden="true">
                    <div className="h-full rounded-full bg-success" style={{ width: `${pct}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <Button variant="ghost" onClick={onSetup}>
          {t('quiz.result.newSetup')}
        </Button>
        <ButtonLink
          to={backHref}
          variant="ghost"
          icon={<ArrowLeft className="size-4" aria-hidden="true" />}
        >
          {backLabel ?? t('quiz.result.backToSpace')}
        </ButtonLink>
      </div>
    </div>
  );
}
