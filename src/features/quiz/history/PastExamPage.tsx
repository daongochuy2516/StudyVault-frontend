import { ArrowLeft, FileX, History, Info, Lock, LogIn } from 'lucide-react';
import { useContext, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useNavigationType, useSearchParams } from 'react-router';
import { ApiError, errorMessage } from '../../../api/errors';
import {
  examResultKey,
  useExamReview,
  useMyExamHistory,
  usePastExamPaper,
  type ExamPaper,
  type ExamResult,
} from '../../../api/exams';
import { AuthContext, useAccountIdentity } from '../../../auth/AuthContext';
import { ButtonLink, EmptyState, LoadError, PageSkeleton } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';
import { summaryFromGrade, type Session } from '../engine';
import { ExamAssets, mergeAssets } from '../exam/ExamAssets';
import { gradeFromResult } from '../exam/examSession';
import { PaperReview } from '../paper/PaperReview';
import { withRevealedKey } from '../paper/paperSession';
import { ReviewScreen } from '../ReviewScreen';
import { useQuizParams } from '../useQuizView';
import { formatDuration } from '../util';
import { HISTORY_SEARCH, openedFromMe } from './links';
import { changedAnswerCount, pastExamSession } from './pastExam';
import { PastExamFlags, PastExamList, submittedLabel } from './PastExams';

interface PastExamPageProps {
  itemId: string;
  title: string;
  /** Phiên đang lưu trên máy: đang thi dở thì khoá; bài vừa làm thì có thứ tự phương án, câu đánh dấu. */
  session: Session | null;
}

/**
 * Bài đã nộp của tài khoản (D-75): `?view=history` là danh sách, thêm `&exam=<phiên>` là xem lại một
 * bài. Chỉ đọc, lấy từ server: không ghi gì vào bài lưu trên máy.
 */
export default function PastExamPage(props: PastExamPageProps) {
  const [params] = useSearchParams();
  const account = useAccountIdentity();
  const auth = useContext(AuthContext);
  const sessionId = params.get('exam');

  // Có đăng nhập mà chưa đọc được hồ sơ (mất mạng lúc mở trang): đừng bảo đăng nhập lại.
  if (!account && auth?.user && !auth.isAnonymous && !auth.profile) {
    if (auth.status === 'loading' && navigator.onLine) return <PageSkeleton variant="detail" />;
    return (
      <Shell title={props.title}>
        <LoadError message={t('error.network')} onRetry={() => void auth.refreshProfile()} />
      </Shell>
    );
  }
  if (!account) {
    return (
      <Shell title={props.title}>
        <EmptyState
          icon={<LogIn className="size-6" aria-hidden="true" />}
          title={t('examGrading.history.signInTitle')}
          body={t('examGrading.history.signInBody')}
        />
      </Shell>
    );
  }
  if (!sessionId) return <ExamHistory {...props} />;
  return <PastExam key={sessionId} {...props} sessionId={sessionId} />;
}

function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return (
    <ButtonLink
      to={to}
      variant="ghost"
      size="sm"
      icon={<ArrowLeft className="size-4" aria-hidden="true" />}
    >
      {children}
    </ButtonLink>
  );
}

function Notice({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 text-sm text-muted">
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0">{children}</span>
    </p>
  );
}

/** Nút về danh sách của quiz. Mở từ /me thì không vẽ: đường dẫn đầu trang đã đưa về /me. */
function BackToList() {
  const [params] = useSearchParams();
  if (openedFromMe(params)) return null;
  return (
    <div className="-ml-2">
      <BackLink to={HISTORY_SEARCH}>{t('examGrading.history.title')}</BackLink>
    </div>
  );
}

/** Khung của danh sách và các màn báo (lỗi, khoá…). `inList`: đang ở một bài, nút về danh sách. */
function Shell({
  title,
  inList = false,
  children,
}: {
  title: string;
  inList?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <header className="space-y-1">
        {inList ? (
          <BackToList />
        ) : (
          <div className="-ml-2">
            <BackLink to="?view=setup">{t('quiz.bank.back')}</BackLink>
          </div>
        )}
        <h1 className="text-xl font-semibold">{t('examGrading.history.title')}</h1>
        <p className="break-words text-muted">{title}</p>
      </header>
      {children}
    </div>
  );
}

function ExamHistory({ itemId, title }: Omit<PastExamPageProps, 'session'>) {
  const query = useMyExamHistory(itemId);
  let body: ReactNode;
  if (query.data) {
    const { sessions, total } = query.data;
    body =
      sessions.length === 0 ? (
        <EmptyState
          icon={<History className="size-6" aria-hidden="true" />}
          title={t('examGrading.history.empty')}
          body={t('examGrading.history.emptyBody')}
        />
      ) : (
        <>
          <PastExamList exams={sessions} />
          {total > sessions.length && (
            <p className="text-sm text-muted">
              {t('examGrading.history.partial', {
                shown: formatCount(sessions.length),
                total: formatCount(total),
              })}
            </p>
          )}
        </>
      );
  } else if (query.isError || query.fetchStatus === 'paused') {
    body = (
      <LoadError
        message={query.isError ? errorMessage(query.error) : t('error.network')}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  } else {
    body = <PageSkeleton variant="list" />;
  }
  return <Shell title={title}>{body}</Shell>;
}

/** Đang thi dở quiz này trên máy: xem lại bài cũ là lộ đáp án, như Kho đáp án (`bankMode`). */
function examOpen(saved: Session | null): boolean {
  return saved?.config.mode === 'exam' && saved.finishedAt === null;
}

function PastExam({
  itemId,
  title,
  session,
  sessionId,
}: PastExamPageProps & { sessionId: string }) {
  if (examOpen(session)) {
    return (
      <Shell title={title} inList>
        <EmptyState
          icon={<Lock className="size-6" aria-hidden="true" />}
          title={t('quiz.bank.lockedTitle')}
          body={t('examGrading.history.lockedBody')}
          action={<ButtonLink to="?view=play">{t('quiz.resume.continue')}</ButtonLink>}
        />
      </Shell>
    );
  }
  return <LoadPastExam itemId={itemId} title={title} sessionId={sessionId} session={session} />;
}

function isGone(error: unknown): boolean {
  return (
    error instanceof ApiError && (error.code === 'not_found' || error.code === 'not_submitted')
  );
}

function LoadPastExam({
  itemId,
  title,
  sessionId,
  session,
}: PastExamPageProps & { sessionId: string }) {
  const paper = usePastExamPaper(sessionId);
  const review = useExamReview(sessionId);
  // Kiểm trước cả dữ liệu còn trong cache: bài vừa bị xoá / vừa mất quyền xem thì không hiện nữa.
  if (
    isGone(paper.error) ||
    isGone(review.error) ||
    (review.data && review.data.quiz_id !== itemId)
  ) {
    return (
      <Shell title={title} inList>
        <EmptyState
          icon={<FileX className="size-6" aria-hidden="true" />}
          title={t('examGrading.history.goneTitle')}
          body={t('examGrading.history.goneBody')}
        />
      </Shell>
    );
  }
  if (paper.data && review.data) {
    return <PastExamReview title={title} paper={paper.data} result={review.data} own={session} />;
  }
  const error = paper.error ?? review.error;
  if (error || paper.fetchStatus === 'paused' || review.fetchStatus === 'paused') {
    return (
      <Shell title={title} inList>
        <LoadError
          message={error ? errorMessage(error) : t('error.network')}
          onRetry={() => {
            if (!paper.data) void paper.refetch();
            if (!review.data) void review.refetch();
          }}
          retrying={paper.isFetching || review.isFetching}
        />
      </Shell>
    );
  }
  return <PageSkeleton variant="detail" />;
}

function PastExamReview({
  title,
  paper: quiz,
  result,
  own,
}: {
  title: string;
  paper: ExamPaper;
  result: ExamResult;
  own: Session | null;
}) {
  const params = useQuizParams();
  // Mở từ giữa một danh sách dài: về đầu trang (điểm, giờ nộp). Quay lại / Tới thì giữ chỗ cuộn.
  const opened = useRef(useNavigationType() !== 'POP');
  useLayoutEffect(() => {
    if (opened.current) window.scrollTo({ top: 0 });
  }, []);
  const session = useMemo(() => pastExamSession(result, own), [result, own]);
  const summary = useMemo(
    () => summaryFromGrade(gradeFromResult(result), session, quiz),
    [result, session, quiz],
  );
  const questionsById = useMemo(() => withRevealedKey(quiz, examResultKey(result)), [quiz, result]);
  const assets = useMemo(() => mergeAssets(quiz.assets, result.assets), [quiz, result]);
  const exam = useMemo(() => ({ session_id: result.session_id }), [result.session_id]);
  const removed = session.questionOrder.filter((id) => !questionsById.has(id)).length;
  const changed = changedAnswerCount(result, questionsById);

  const header = (
    <header className="space-y-3">
      <div className="space-y-1">
        <BackToList />
        <h1 className="text-xl font-semibold break-words">{title}</h1>
        <p className="text-sm text-muted">{submittedLabel(result.submitted_at)}</p>
      </div>
      <div
        data-testid="past-exam-score"
        className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-border bg-surface p-4"
      >
        <span className="text-3xl font-semibold tabular-nums">{summary.scorePct}%</span>
        <div className="min-w-0 space-y-0.5">
          <p>{t('quiz.result.summary', { correct: summary.correct, total: summary.total })}</p>
          <p className="text-sm text-muted">
            {t('examGrading.history.counts', { wrong: summary.wrong, blank: summary.blank })}
            {result.duration_s !== null && ` · ${formatDuration(result.duration_s)}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5 empty:hidden">
          <PastExamFlags exam={result} />
        </div>
      </div>
      {changed > 0 && (
        <Notice>{t('examGrading.history.changed', { n: formatCount(changed) })}</Notice>
      )}
      {removed > 0 && (
        <Notice>{t('examGrading.history.removed', { n: formatCount(removed) })}</Notice>
      )}
    </header>
  );

  return (
    <ExamAssets assets={assets} exam={exam}>
      {quiz.paper ? (
        <PaperReview
          quiz={quiz}
          paper={quiz.paper}
          title={title}
          session={session}
          questionsById={questionsById}
          summary={summary}
          exam={exam}
          header={header}
        />
      ) : (
        <ReviewScreen
          session={session}
          summary={summary}
          questionsById={questionsById}
          filter={params.filter}
          onFilter={(f) => params.setParam('filter', f === 'all' ? null : f)}
          detail={summary.detail}
          header={header}
          hideFlagged={session.flagged.length === 0}
        />
      )}
    </ExamAssets>
  );
}
