import { ArrowLeft, Info, Inbox, LogOut, Send } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import { z } from 'zod';
import { useAssetUrls } from '../../../api/assets';
import { errorKey } from '../../../api/errors';
import { classifyExamError, newExamSecret, startExam } from '../../../api/exams';
import type { ExamSignContext } from '../../../api/files';
import type { PdfPageRequest } from '../../../components/pdf/PdfViewer';
import { MarkdownAssetsProvider } from '../../../components/markdown/assets';
import {
  Button,
  ConfirmDialog,
  EmptyState,
  IconButton,
  useMediaQuery,
  useNotify,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';
import {
  buildSession,
  clearSession,
  finish,
  GUEST_OWNER,
  liveStats,
  newlyGraded,
  randomSeed,
  restoreSession,
  saveSession,
  summarize,
  summaryFromGrade,
  withoutDetail,
  type Session,
  type SessionConfig,
  type StorageLike,
} from '../engine';
import {
  clearPendingStart,
  dealOptions,
  loadPendingStart,
  pendingSetup,
  savePendingStart,
  useExamPaper,
  withExamPaper,
} from '../exam/examPaper';
import {
  applyExamStart,
  examStartInput,
  isServerExam,
  isStrictOpen,
  newerSavedExam,
  serverRemainingMs,
  withGrade,
} from '../exam/examSession';
import { GradingPanel, rateLimitedMessage } from '../exam/GradingPanel';
import { GuestRetentionNote } from '../exam/GuestRetentionNote';
import { PaperPending } from '../exam/PaperPending';
import { UnsavedNotice } from '../exam/UnsavedNotice';
import { useExamClock } from '../exam/useExamClock';
import { useExamGrader } from '../exam/useExamGrader';
import { useSessionReveal, type RevealAsset } from '../exam/useReveals';
import { quizPolicy, reviewDetail } from '../policy';
import { useAccountProgressStore } from '../progress/account';
import { useLocalProgressStore } from '../progress/local';
import type { ProgressStore } from '../progress/types';
import { QuizTimer } from '../QuizTimer';
import { ResultScreen } from '../ResultScreen';
import { fixedTimeMin, withFixedTime } from '../setup';
import type { SubmittedExamState } from '../SetupScreen';
import { quizStorage, useGuestProgress } from '../storage';
import {
  isKeyed,
  type PlayerQuestion,
  type PlayerQuiz,
  type QuizData,
  type QuizMode,
} from '../types';
import { useQuizParams } from '../useQuizView';
import { AnswerSheet } from './AnswerSheet';
import { PaperLayout } from './PaperLayout';
import { PaperPdf } from './PaperPdf';
import { PaperSetup } from './PaperSetup';
import {
  hasUngradedExam,
  loadPaperSession,
  paperConfig,
  parsePane,
  resolvePaperView,
  retryConfig,
  withRevealedKey,
  type PaperPane,
} from './paperSession';

/** Từ đây trở lên PDF và phiếu trả lời nằm cạnh nhau (khớp `lg:` của PaperLayout). */
export const PAPER_SPLIT_QUERY = '(min-width: 64rem)';

export interface PaperExamPageProps {
  itemId: string;
  title: string;
  summary: string | null;
  isDraft: boolean;
  backHref: string;
  /** get_quiz_content của trang người học, có `paper` (D-53) hoặc `has_paper` khi chưa giao đề (D-74). */
  quiz: PlayerQuiz;
  /** Tài khoản đang đăng nhập (is_account); null = khách. */
  account: { userId: string } | null;
  /** Người xem sửa được quiz (được luyện tập cả đề chỉ thi). */
  canEdit: boolean;
}

/** Quiz có đáp án của mọi câu (practice / edit), không phải phiếu thi. */
function isKeyedQuiz(quiz: PlayerQuiz): quiz is QuizData {
  return quiz.answers_included !== false && quiz.questions.every(isKeyed);
}

function mergeAssets(...lists: (readonly RevealAsset[] | undefined)[]): RevealAsset[] {
  const byName = new Map<string, RevealAsset>();
  for (const list of lists) for (const a of list ?? []) byName.set(a.name, a);
  return [...byName.values()];
}

/** Nguồn URL ảnh `asset:` (lời giải được mở có thể có ảnh). Luôn bọc để khỏi dựng lại cả màn. */
function PaperAssets({
  assets,
  exam,
  children,
}: {
  assets: readonly RevealAsset[];
  exam: ExamSignContext | null;
  children: ReactNode;
}) {
  const signed = useAssetUrls(assets, { exam });
  return (
    <MarkdownAssetsProvider resolve={signed.resolve} pending={signed.pending}>
      {children}
    </MarkdownAssetsProvider>
  );
}

/**
 * Đề thi PDF phía người học (D-53): PDF cạnh phiếu trả lời. Cấu hình cố định (không trộn, không chọn
 * phần / số câu), chấm bài thi trên máy chủ như trình làm quiz thường (start_exam / submit_exam qua
 * useExamGrader), luyện tập trên đề chỉ khi quiz cho luyện tập. Phiên lưu trên máy sau mỗi lần tô.
 */
export function PaperExamPage({ account, ...props }: PaperExamPageProps) {
  const [storage] = useState(() => quizStorage());
  const guest = useGuestProgress(storage);
  if (account !== null) {
    return <AccountPaper {...props} storage={storage} account={account} />;
  }
  return <LocalPaper {...props} storage={storage} guest={guest} />;
}

export default PaperExamPage;

/** Giờ đã chọn ở lần bấm Bắt đầu chưa có phản hồi. */
const pendingSetupSchema = z.object({ timeMin: z.number().nullable() });

type CoreProps = Omit<PaperExamPageProps, 'account'> & { storage: StorageLike };

function LocalPaper({
  guest,
  ...props
}: CoreProps & { guest: ReturnType<typeof useGuestProgress> }) {
  const progress = useLocalProgressStore(props.itemId, guest);
  return <PaperCore {...props} owner={GUEST_OWNER} progress={progress} />;
}

function AccountPaper({ account, ...props }: CoreProps & { account: { userId: string } }) {
  const progress = useAccountProgressStore(props.itemId, account);
  return <PaperCore {...props} owner={account.userId} progress={progress} />;
}

function PaperCore({
  quiz: sheet,
  itemId,
  title,
  summary,
  isDraft,
  backHref,
  canEdit,
  storage,
  owner,
  progress,
}: CoreProps & { owner: string; progress: ProgressStore }) {
  const notify = useNotify();
  const params = useQuizParams();
  const { setView, setParam } = params;
  const [searchParams] = useSearchParams();
  const split = useMediaQuery(PAPER_SPLIT_QUERY, false);
  const isAccount = progress.kind === 'account';

  const keyed = isKeyedQuiz(sheet);
  const policy = useMemo(() => quizPolicy(sheet.settings, { canEdit }), [sheet.settings, canEdit]);
  const examAccountsOnly = !isAccount && policy.accountsOnly && !canEdit;
  const rights = useMemo(
    () => ({ practice: policy.practice && keyed, exam: policy.exam && !examAccountsOnly }),
    [policy.practice, policy.exam, keyed, examAccountsOnly],
  );
  const [session, setSession] = useState<Session | null>(() =>
    loadPaperSession(sheet, storage, owner, { keyed, guest: !isAccount }),
  );
  const sessionRef = useRef(session);
  const [timeMin, setTimeMin] = useState<number | null>(() => {
    const pending = pendingSetupSchema.safeParse(pendingSetup(storage, sheet, owner));
    return pending.success ? pending.data.timeMin : sheet.settings.defaultTimeMin;
  });
  const [starting, setStarting] = useState(false);
  /** Mất mạng lúc bấm Bắt đầu: báo cạnh nút (toast ở góc che đúng nút phải bấm lại). */
  const [startError, setStartError] = useState<string | null>(null);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [pageRequest, setPageRequest] = useState<PdfPageRequest | null>(null);
  const [unseenGrade, setUnseenGrade] = useState<string | null>(null);

  const view = resolvePaperView(params.requestedView, session);
  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  });
  useEffect(() => {
    if (params.rawView !== null && params.rawView !== view) setView(view, { replace: true });
  }, [params.rawView, view, setView]);

  const pane: PaperPane = parsePane(
    searchParams.get('pane'),
    view === 'review' ? 'sheet' : 'paper',
  );
  const onPane = useCallback((p: PaperPane) => setParam('pane', p), [setParam]);

  /** Lần cuối tab này đọc / ghi phiên; bản lưu mới hơn là của tab khác. */
  const [loadedAt] = useState(() => Date.now());
  const savedAtRef = useRef(loadedAt);
  const commit = useCallback(
    (next: Session | null) => {
      sessionRef.current = next;
      setSession(next);
      const now = Date.now();
      savedAtRef.current = now;
      if (next) saveSession(storage, next, now, owner);
      else clearSession(storage, itemId, owner);
    },
    [itemId, owner, storage],
  );

  // Đề chỉ thi: `sheet` không có đề, `quiz` là sheet đã điền đề của phiên đang có (D-74).
  const examPaper = useExamPaper({
    quiz: sheet,
    session,
    storage,
    owner,
    view,
    onOpened: useCallback(
      (attemptId, opened) => {
        const current = sessionRef.current;
        if (current?.attemptId === attemptId) commit(applyExamStart(current, opened));
      },
      [commit],
    ),
  });
  const { quiz, put: putPaper } = examPaper;
  const questionsById = useMemo(
    () => new Map<string, PlayerQuestion>(quiz.questions.map((q) => [q.id, q])),
    [quiz.questions],
  );

  /** Theo bản lưu mới hơn của tab khác (chỉ đọc, không ghi lại, kẻo hai tab dội nhau). */
  const adoptSaved = useCallback(() => {
    const saved = newerSavedExam(storage, sessionRef.current, owner, savedAtRef.current);
    if (!saved) return;
    savedAtRef.current = saved.savedAt;
    const next = restoreSession(saved, quiz, Date.now());
    if (!next) return;
    sessionRef.current = next;
    setSession(next);
  }, [storage, owner, quiz]);

  // Người soạn sửa đề trong lúc trang đang mở, hoặc đề của phiên vừa tới: đối chiếu phiên với quiz mới như lúc mở lại trang.
  const shownQuiz = useRef({ quiz, sheet });
  useEffect(() => {
    const shown = shownQuiz.current;
    if (shown.quiz === quiz) return;
    shownQuiz.current = { quiz, sheet };
    adoptSaved();
    const current = sessionRef.current;
    if (!current) return;
    const now = Date.now();
    const next = restoreSession(
      { version: current.version, savedAt: now, session: current },
      quiz,
      now,
    );
    if (shown.sheet !== sheet) {
      commit(next);
      return;
    }
    // Chỉ có đề của phiên thay đổi: không ghi lại bản lưu, kẻo đè bản mới hơn của tab khác.
    sessionRef.current = next;
    setSession(next);
  }, [quiz, sheet, commit, adoptSaved]);

  // Mỗi lần tô / gõ: lưu phiên ngay (đóng trang không mất); luyện tập ghi câu vừa chấm (L22).
  const update = useCallback(
    (fn: (s: Session) => Session) => {
      const current = sessionRef.current;
      if (!current) return;
      const next = fn(current);
      if (next === current) return;
      commit(next);
      const graded = newlyGraded(current, next, questionsById);
      if (graded.correctIds.length > 0 || graded.wrongIds.length > 0) {
        progress.recordGraded(next, graded);
      }
    },
    [commit, questionsById, progress],
  );

  const onPage = useCallback(
    (page: number) => {
      setPageRequest((prev) => ({ page, nonce: (prev?.nonce ?? 0) + 1 }));
      // Dưới 1024px đề và phiếu không cùng hiện: chuyển sang ô đề.
      if (!split) setParam('pane', 'paper');
    },
    [split, setParam],
  );

  async function start(requested: SessionConfig) {
    if (starting) return;
    setStartError(null);
    // Bài thi cố định thời gian đang chạy trên server: làm nốt, không ghi đè bằng phiên khác.
    if (isStrictOpen(sessionRef.current)) {
      notify.info(t('examGrading.fixed.blocksStart'));
      setView('play');
      return;
    }
    const config = withFixedTime(requested, quiz.settings);
    if (hasUngradedExam(sessionRef.current)) {
      notify.info(t('examGrading.pendingBlocksStart'));
      setView('result');
      return;
    }
    const built = buildSession(quiz, config, randomSeed());
    if (built.questionOrder.length === 0) {
      notify.info(t('quiz.setup.plannedNone'));
      return;
    }
    let next: Session = { ...built, attemptId: crypto.randomUUID() };
    if (config.mode === 'exam') {
      next = {
        ...next,
        exam: { status: 'open', ...(isAccount ? {} : { secret: newExamSecret() }) },
      };
      const hidden = sheet.paper_hidden === true;
      // Chỉ bắt đầu được khi có mạng: server giữ giờ (cố định thời gian) hoặc giữ đề (quiz chỉ thi).
      const needsServer = hidden || fixedTimeMin(quiz.settings) !== null;
      const startKey = JSON.stringify([config, quiz.updated_at]);
      const lost = needsServer ? loadPendingStart(storage, itemId, owner, startKey) : null;
      if (lost) next = lost;
      // Có mạng: mở phiên trên server ngay. Mất mạng: đề cả hai làm trên máy, server tạo muộn lúc nộp.
      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        setStarting(true);
        // Server có thể mở phiên mà phản hồi không về: lần bấm sau dùng lại khoá, nhận đúng phiên đó.
        if (needsServer)
          savePendingStart(storage, owner, {
            key: startKey,
            session: next,
            quizAt: quiz.updated_at,
            setup: { timeMin },
          });
        try {
          const opened = await startExam({ ...examStartInput(next), paper: hidden });
          clearPendingStart(storage, itemId, owner);
          // Lần bấm trước đã mở phiên mà mất phản hồi, nay phiên đó quá hạn: mở bài mới.
          if (lost && (opened.submitted || (serverRemainingMs(opened) ?? 1) <= 0))
            return await start(requested);
          // Dùng lại lần bấm trước: bài không giới hạn giờ tính giờ từ lúc nhận được đề.
          next = applyExamStart(lost ? { ...next, startedAt: Date.now() } : next, opened);
          if (opened.content) {
            next = dealOptions(next, withExamPaper(sheet, opened.content));
            putPaper(next.attemptId!, opened.content);
          }
          if (opened.submitted) {
            next = { ...finish(next), exam: { ...next.exam!, status: 'pending' } };
          }
        } catch (error) {
          const cls = classifyExamError(error);
          if (cls.kind === 'rate_limited') {
            notify.error(rateLimitedMessage(cls.retryAfterS, !isAccount, 'start'));
            return;
          }
          if (cls.kind !== 'network') {
            clearPendingStart(storage, itemId, owner);
            notify.error(t(errorKey(error)));
            return;
          }
          if (needsServer) {
            setStartError(
              t(hidden ? 'examGrading.paper.startLost' : 'examGrading.fixed.startLost'),
            );
            return;
          }
        } finally {
          setStarting(false);
        }
      } else if (needsServer) {
        setStartError(t(hidden ? 'examGrading.paper.needOnline' : 'examGrading.fixed.needOnline'));
        return;
      }
    }
    commit(next);
    // Bài mới: mở ở ô đề (dưới 1024px), trang đầu.
    setView(next.finishedAt !== null ? 'result' : 'play', { extra: { pane: 'paper' } });
  }

  const startMode = (mode: QuizMode) => void start(paperConfig(mode, timeMin));

  // ---- Chấm trên máy chủ ------------------------------------------------------------------------

  const reveal = useSessionReveal({
    session,
    quizId: itemId,
    active: view === 'result' || view === 'review',
    commit,
  });
  const { setResult } = reveal;

  const onGraded = useCallback(
    (current: Session, result: Parameters<typeof withGrade>[1]) => {
      const next = withGrade(current, result);
      commit(next);
      setResult(result, next.exam?.secret);
      const graded = summaryFromGrade(next.exam!.grade!, next, quiz);
      progress.recordExamGraded(next, policy.tracksWrong ? graded : withoutDetail(graded));
      if (viewRef.current !== 'result' && viewRef.current !== 'review') {
        setUnseenGrade(next.attemptId ?? null);
        notify.success(t('examGrading.gradedNotice'));
      }
    },
    [commit, setResult, quiz, progress, policy.tracksWrong, notify],
  );

  const pendingExam = isServerExam(session) && session.exam.status === 'pending';
  const grader = useExamGrader({ sessionRef, commit, onGraded, pending: pendingExam });

  const finishNow = useCallback(
    (timedOut: boolean) => {
      const current = sessionRef.current;
      if (!current || current.finishedAt !== null) return;
      setConfirmSubmit(false);
      const done = finish(current, Date.now(), timedOut);
      if (isServerExam(done)) {
        commit({ ...done, exam: { ...done.exam, status: 'pending' } });
      } else if (isKeyedQuiz(quiz)) {
        commit(done);
        const local = summarize(done, quiz);
        progress.recordFinished(
          done,
          reviewDetail(policy, done.config.mode) === 'full' ? local : withoutDetail(local),
        );
      } else {
        commit(done);
      }
      if (timedOut) notify.info(t('quiz.play.timeUp'));
      setView('result', { replace: true });
    },
    [commit, quiz, progress, policy, notify, setView],
  );

  const clock = useExamClock({ sessionRef, session, commit, finish: finishNow, adoptSaved });

  const result = useMemo(() => {
    if (!session || session.finishedAt === null) return null;
    if (isServerExam(session)) {
      const grade = session.exam.grade;
      return session.exam.status === 'graded' && grade
        ? summaryFromGrade(grade, session, quiz)
        : null;
    }
    if (!isKeyedQuiz(quiz)) return null;
    const local = summarize(session, quiz);
    return reviewDetail(policy, session.config.mode) === 'full' ? local : withoutDetail(local);
  }, [session, quiz, policy]);

  const reviewQuestions = useMemo(
    () =>
      result?.detail && isServerExam(session) ? withRevealedKey(quiz, reveal.key) : questionsById,
    [result?.detail, session, quiz, reveal.key, questionsById],
  );

  const sessionExam = isServerExam(session) ? session.exam : null;
  const assetList = useMemo(
    () =>
      mergeAssets(quiz.assets, view === 'result' || view === 'review' ? reveal.assets : undefined),
    [quiz.assets, view, reveal.assets],
  );
  const signContext = useMemo<ExamSignContext | null>(() => {
    if ((quiz.paper_hidden || view === 'result' || view === 'review') && sessionExam?.sessionId) {
      return sessionExam.secret
        ? { session_id: sessionExam.sessionId, secret: sessionExam.secret }
        : { session_id: sessionExam.sessionId };
    }
    return null;
  }, [view, sessionExam, quiz.paper_hidden]);

  const stats = useMemo(() => (session ? liveStats(session, quiz) : null), [session, quiz]);
  const paper = quiz.paper;

  let content: ReactNode;
  if (quiz.questions.length === 0) {
    content = (
      <div className="space-y-4">
        <h1 className="text-2xl font-semibold break-words">{title}</h1>
        <EmptyState
          icon={<Inbox className="size-6" aria-hidden="true" />}
          title={t('paperExam.setup.noQuestions')}
          body={t('paperExam.setup.noQuestionsBody')}
        />
        {paper && <PaperPdf paper={paper} title={title} />}
      </div>
    );
  } else if (!paper && (view === 'play' || view === 'review')) {
    content = (
      <PaperPending
        paper={examPaper}
        timer={
          view === 'play' && session && session.config.timeLimitSec !== null ? (
            <QuizTimer session={session} onTimeUp={clock.onTimeUp} />
          ) : undefined
        }
        onBack={() => setView(view === 'review' ? 'result' : 'setup')}
        onDiscard={
          view === 'play'
            ? () => {
                commit(null);
                setView('setup');
              }
            : undefined
        }
      />
    );
  } else if (view === 'play' && paper && session && stats) {
    const practice = session.config.mode === 'practice';
    const unanswered = stats.total - stats.answered;
    content = (
      <PaperLayout
        pane={pane}
        onPane={onPane}
        answered={stats.answered}
        total={stats.total}
        header={clock.unsaved ? <UnsavedNotice /> : undefined}
        pdf={<PaperPdf paper={paper} title={title} exam={signContext} pageRequest={pageRequest} />}
        sheet={
          <AnswerSheet
            quiz={quiz}
            session={session}
            questionsById={questionsById}
            mode="play"
            onChange={update}
            onPage={onPage}
          />
        }
        footer={
          <div
            data-testid="paper-bar"
            className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 -mx-4 flex items-center gap-2 border-t border-border bg-bg/95 px-4 py-2 backdrop-blur sm:bottom-0 sm:mx-0 sm:rounded-t-xl sm:border sm:border-b-0 sm:pb-[calc(0.5rem+env(safe-area-inset-bottom))]"
          >
            <IconButton
              label={t('quiz.play.exit')}
              icon={<LogOut className="size-4" aria-hidden="true" />}
              onClick={() => setConfirmExit(true)}
              className="size-11 sm:size-9"
            />
            <QuizTimer session={session} onTimeUp={clock.onTimeUp} />
            <p className="min-w-0 flex-1 truncate text-sm text-muted" aria-live="off">
              {practice
                ? t('quiz.play.statsPractice', {
                    correct: stats.correct,
                    wrong: stats.wrong,
                    answered: stats.answered,
                    total: stats.total,
                  })
                : t('paperExam.bar.answered', {
                    answered: formatCount(stats.answered),
                    total: formatCount(stats.total),
                  })}
            </p>
            <Button
              onClick={() => {
                if (!practice || unanswered > 0) setConfirmSubmit(true);
                else finishNow(false);
              }}
              icon={<Send className="size-4" aria-hidden="true" />}
            >
              {practice ? t('quiz.play.end') : t('quiz.play.submit')}
            </Button>
          </div>
        }
      />
    );
  } else if (view === 'result' && session && !result && isServerExam(session)) {
    content = (
      <GradingPanel
        guest={!isAccount}
        state={grader.state}
        failure={session.exam.status === 'failed' ? (session.exam.failure ?? 'unknown') : null}
        answered={stats?.answered ?? 0}
        total={session.questionOrder.length}
        onRetry={() => {
          const current = sessionRef.current;
          if (isServerExam(current) && current.exam.status === 'failed') {
            const { failure: _failure, ...exam } = current.exam;
            commit({ ...current, exam: { ...exam, status: 'pending' } });
          } else {
            grader.retry();
          }
        }}
        onDiscard={() => {
          commit(null);
          setView('setup');
        }}
        onSetup={() => setView('setup')}
      />
    );
  } else if (view === 'result' && session && result) {
    content = (
      <ResultScreen
        summary={result}
        mode={session.config.mode}
        backHref={backHref}
        onRetryWrong={() =>
          void start(retryConfig(session.config, [...result.wrongIds, ...result.blankIds]))
        }
        onRetryAll={() => void start(paperConfig(session.config.mode, timeMin))}
        onReview={() => setView('review', { extra: { pane: 'sheet' } })}
        onSetup={() => setView('setup')}
        syncState={isServerExam(session) ? (isAccount ? 'saved' : 'idle') : progress.syncState}
        guestRetention={isServerExam(session) && !isAccount}
      />
    );
  } else if (view === 'review' && paper && session && result && stats) {
    content = (
      <PaperLayout
        pane={pane}
        onPane={onPane}
        answered={stats.answered}
        total={stats.total}
        header={
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setView('result')}
                icon={<ArrowLeft className="size-4" aria-hidden="true" />}
              >
                {t('paperExam.review.back')}
              </Button>
              <h1 className="text-xl font-semibold">{t('paperExam.review.title')}</h1>
            </div>
            {isServerExam(session) && !isAccount && <GuestRetentionNote />}
            {!result.detail && (
              <p
                data-testid="quiz-explanations-hidden"
                className="flex items-start gap-2 rounded-xl border border-border bg-surface-2 p-3 text-sm text-muted"
              >
                <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {t('examGrading.review.choicesOnly')}
              </p>
            )}
          </div>
        }
        pdf={<PaperPdf paper={paper} title={title} exam={signContext} pageRequest={pageRequest} />}
        sheet={
          <AnswerSheet
            quiz={quiz}
            session={session}
            questionsById={reviewQuestions}
            mode="review"
            results={result.detail ? result.results : null}
            onPage={onPage}
          />
        }
      />
    );
  } else {
    const open = session && session.finishedAt === null ? session : null;
    let submittedExam: SubmittedExamState | null = null;
    if (isServerExam(session) && session.finishedAt !== null) {
      if (session.exam.status === 'pending') submittedExam = 'pending';
      else if (session.exam.status === 'failed') submittedExam = 'failed';
      else if (unseenGrade !== null && unseenGrade === session.attemptId) submittedExam = 'graded';
    }
    content = (
      <PaperSetup
        quiz={quiz}
        title={title}
        summary={summary}
        isDraft={isDraft}
        rights={rights}
        examAccountsOnly={examAccountsOnly}
        timeMin={timeMin}
        onTimeMin={setTimeMin}
        starting={starting}
        startError={startError}
        onStart={startMode}
        resume={
          open && stats
            ? {
                mode: open.config.mode,
                answered: stats.answered,
                total: stats.total,
                strict: isStrictOpen(open),
              }
            : null
        }
        onResume={() => setView('play')}
        onDiscard={() => commit(null)}
        submittedExam={submittedExam}
        onOpenSubmitted={() => setView('result')}
      />
    );
  }

  const unanswered = stats ? stats.total - stats.answered : 0;
  const practice = session?.config.mode === 'practice';

  return (
    <>
      <PaperAssets assets={assetList} exam={signContext}>
        {content}
      </PaperAssets>
      <ConfirmDialog
        open={confirmExit}
        onClose={() => setConfirmExit(false)}
        title={t('quiz.play.exitTitle')}
        message={t(isStrictOpen(session) ? 'examGrading.fixed.exitBody' : 'quiz.play.exitBody')}
        confirmLabel={t('quiz.play.exitConfirm')}
        onConfirm={() => {
          setConfirmExit(false);
          setView('setup');
        }}
      />
      <ConfirmDialog
        open={confirmSubmit}
        onClose={() => setConfirmSubmit(false)}
        title={practice ? t('quiz.play.endTitle') : t('quiz.play.submitTitle')}
        message={
          unanswered > 0
            ? t('quiz.play.submitUnanswered', { n: unanswered })
            : t('quiz.play.submitBody')
        }
        confirmLabel={practice ? t('quiz.play.end') : t('quiz.play.submit')}
        onConfirm={() => finishNow(false)}
      />
    </>
  );
}
