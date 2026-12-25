import {
  ArrowRight,
  CircleAlert,
  CircleCheck,
  FileText,
  GraduationCap,
  History,
  Hourglass,
  LockKeyhole,
  Server,
  Timer,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Badge, Button, cx } from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import { formatCount } from '../../../lib/format';
import { FixedTime } from '../FixedTime';
import { fixedTimeMin, timeChoices, type ModeRights } from '../setup';
import type { ResumeInfo, SubmittedExamState } from '../SetupScreen';
import type { PlayerQuiz, QuizMode } from '../types';

export interface PaperSetupProps {
  quiz: PlayerQuiz;
  title: string;
  summary: string | null;
  isDraft: boolean;
  rights: ModeRights;
  /** Khách gặp đề chỉ cho tài khoản thi. */
  examAccountsOnly: boolean;
  timeMin: number | null;
  onTimeMin: (min: number | null) => void;
  starting: boolean;
  /** Chưa bắt đầu được vì mất mạng: hiện ngay trên nút Bắt đầu thi. */
  startError: string | null;
  onStart: (mode: QuizMode) => void;
  resume: ResumeInfo | null;
  onResume: () => void;
  onDiscard: () => void;
  submittedExam: SubmittedExamState | null;
  onOpenSubmitted: () => void;
  /** Nút "Bài đã nộp" (PastExamsButton), chỉ tài khoản. */
  history?: ReactNode;
}

const SUBMITTED_COPY: Record<
  SubmittedExamState,
  { title: TranslationKey; body: TranslationKey; action: TranslationKey }
> = {
  pending: {
    title: 'examGrading.setup.pendingTitle',
    body: 'examGrading.setup.pendingBody',
    action: 'examGrading.setup.openPending',
  },
  failed: {
    title: 'examGrading.setup.failedTitle',
    body: 'examGrading.setup.failedBody',
    action: 'examGrading.setup.openPending',
  },
  graded: {
    title: 'examGrading.setup.gradedTitle',
    body: 'examGrading.setup.gradedBody',
    action: 'examGrading.setup.openResult',
  },
};

function Card({
  id,
  title,
  icon,
  children,
}: {
  id: string;
  title: string;
  icon: ReactNode;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={id}
      className="space-y-3 rounded-2xl border border-border bg-surface p-4 sm:p-5"
    >
      <h2 id={id} className="flex items-center gap-2 font-semibold">
        {icon}
        {title}
      </h2>
      {children}
    </section>
  );
}

/**
 * Màn bắt đầu của đề PDF: không có tuỳ chọn trộn / chọn phần / số câu (phiếu phải khớp giấy), chỉ
 * chọn giờ khi thi. Không hiện đề trước khi bắt đầu (giờ thi tính từ lúc bấm Bắt đầu).
 */
export function PaperSetup({
  quiz,
  title,
  summary,
  isDraft,
  rights,
  examAccountsOnly,
  timeMin,
  onTimeMin,
  starting,
  startError,
  onStart,
  resume,
  onResume,
  onDiscard,
  submittedExam,
  onOpenSubmitted,
  history,
}: PaperSetupProps) {
  const pages = quiz.paper?.page_count ?? quiz.paper_pages ?? null;
  const n = formatCount(quiz.questions.length);
  const examDesc = quiz.settings.showExplanationInExam
    ? t('quiz.mode.examDesc')
    : t('quiz.mode.examDescScoreOnly');
  const fixedMin = fixedTimeMin(quiz.settings);
  const submitted = submittedExam ? SUBMITTED_COPY[submittedExam] : null;
  // Bài thi đã nộp chưa có điểm: bài mới sẽ ghi đè nó trên máy, phải xem kết quả / bỏ bài trước.
  const blocked = submittedExam === 'pending' || submittedExam === 'failed';

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold break-words sm:text-3xl">{title}</h1>
          {isDraft && <Badge tone="warning">{t('space.draft')}</Badge>}
        </div>
        {summary && <p className="text-muted">{summary}</p>}
        <p className="text-sm text-muted">
          {pages !== null
            ? t('paperExam.setup.meta', { n, pages: formatCount(pages) })
            : t('paperExam.setup.metaNoPages', { n })}
        </p>
        <p className="flex items-start gap-2 rounded-xl border border-border bg-surface-2 p-3 text-sm text-muted">
          <FileText className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
          {t('paperExam.setup.howTo')}
        </p>
        {history}
      </header>

      {resume && (
        <section
          aria-labelledby="paper-resume-title"
          className="flex flex-col gap-3 rounded-2xl border border-accent bg-accent-soft p-4 sm:flex-row sm:items-center"
        >
          <History className="hidden size-6 shrink-0 text-accent sm:block" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h2 id="paper-resume-title" className="font-semibold">
              {t('quiz.resume.title')}
            </h2>
            <p className="text-sm text-muted">
              {t('quiz.resume.body', {
                mode: resume.mode === 'exam' ? t('quiz.mode.exam') : t('quiz.mode.practice'),
                answered: resume.answered,
                total: resume.total,
              })}
              {resume.strict && ` ${t('examGrading.fixed.resumeNote')}`}
            </p>
          </div>
          <div className="flex gap-2">
            {!resume.strict && (
              <Button variant="ghost" size="sm" onClick={onDiscard}>
                {t('quiz.resume.discard')}
              </Button>
            )}
            <Button size="sm" onClick={onResume}>
              {t('quiz.resume.continue')}
            </Button>
          </div>
        </section>
      )}

      {submitted && submittedExam && (
        <section
          aria-labelledby="paper-submitted-title"
          data-testid="submitted-exam"
          data-state={submittedExam}
          className={cx(
            'flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center',
            submittedExam === 'failed'
              ? 'border-danger bg-surface'
              : 'border-accent bg-accent-soft',
          )}
        >
          {submittedExam === 'failed' ? (
            <CircleAlert
              className="hidden size-6 shrink-0 text-danger sm:block"
              aria-hidden="true"
            />
          ) : submittedExam === 'graded' ? (
            <CircleCheck
              className="hidden size-6 shrink-0 text-accent sm:block"
              aria-hidden="true"
            />
          ) : (
            <Hourglass className="hidden size-6 shrink-0 text-accent sm:block" aria-hidden="true" />
          )}
          <div className="min-w-0 flex-1">
            <h2 id="paper-submitted-title" className="font-semibold">
              {t(submitted.title)}
            </h2>
            <p className="text-sm text-muted">{t(submitted.body)}</p>
          </div>
          <Button size="sm" onClick={onOpenSubmitted}>
            {t(submitted.action)}
          </Button>
        </section>
      )}

      {rights.exam && (
        <Card
          id="paper-exam-card"
          title={t('paperExam.setup.examTitle')}
          icon={<Timer className="size-5 text-accent" aria-hidden="true" />}
        >
          <p className="text-sm text-muted">{examDesc}</p>
          <p className="flex items-start gap-1.5 text-sm text-muted" data-testid="exam-server-hint">
            <Server className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
            {t(quiz.paper_hidden ? 'examGrading.paper.setupHint' : 'examGrading.setup.serverHint')}
          </p>
          <div className="space-y-2">
            <h3 id="paper-time-label" className="text-sm font-medium">
              {t('quiz.setup.time')}
            </h3>
            {fixedMin !== null ? (
              <FixedTime minutes={fixedMin} />
            ) : (
              <div role="group" aria-labelledby="paper-time-label" className="flex flex-wrap gap-2">
                {timeChoices(quiz).map((m) => (
                  <button
                    key={m ?? 'none'}
                    type="button"
                    aria-pressed={timeMin === m}
                    onClick={() => onTimeMin(m)}
                    className={cx(
                      'inline-flex h-11 items-center rounded-lg border px-4 text-sm font-medium transition-colors sm:h-9',
                      timeMin === m
                        ? 'border-accent bg-accent text-accent-fg'
                        : 'border-border bg-surface text-text hover:bg-surface-2',
                    )}
                  >
                    {m === null ? t('quiz.setup.timeNone') : t('quiz.setup.timeMin', { n: m })}
                  </button>
                ))}
              </div>
            )}
          </div>
          {startError && (
            <p role="alert" className="text-sm text-danger">
              {startError}
            </p>
          )}
          <Button onClick={() => onStart('exam')} disabled={blocked} loading={starting}>
            {t('paperExam.setup.startExam')}
            {!starting && <ArrowRight className="size-4" aria-hidden="true" />}
          </Button>
        </Card>
      )}

      {examAccountsOnly && (
        <p
          data-testid="exam-accounts-only"
          className="flex items-start gap-2 rounded-xl border border-border bg-surface-2 p-3 text-sm text-muted"
        >
          <LockKeyhole className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('examGrading.setup.accountsOnly')}
        </p>
      )}

      {rights.practice && (
        <Card
          id="paper-practice-card"
          title={t('paperExam.setup.practiceTitle')}
          icon={<GraduationCap className="size-5 text-accent" aria-hidden="true" />}
        >
          <p className="text-sm text-muted">{t('paperExam.setup.practiceDesc')}</p>
          <Button
            variant={rights.exam ? 'secondary' : 'primary'}
            onClick={() => onStart('practice')}
            disabled={blocked || starting}
          >
            {t('paperExam.setup.startPractice')}
            <ArrowRight className="size-4" aria-hidden="true" />
          </Button>
        </Card>
      )}
    </div>
  );
}
