import { CloudOff, FileQuestion, Inbox } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ApiError, errorKey } from '../../api/errors';
import { useMyDueQuestions, useMyReviewStatus, type ReviewStatus } from '../../api/progress';
import { useQuiz, type OfflineQuizContext } from '../../api/quizzes';
import { useAccountIdentity } from '../../auth/AuthContext';
import { EmptyState, LoadError, PageSkeleton, useNotify } from '../../components/ui';
import { t } from '../../i18n/t';
import { formatDate, formatTime } from '../../lib/format';
import { offlineCopyCachedAt } from '../../lib/offline/copies';
import { AnswerBank } from './AnswerBank';
import { BankLocked } from './BankLocked';
import { bankLocked, explanationsShown } from './explanations';
import {
  buildSession,
  clearSession,
  finish,
  GUEST_OWNER,
  liveStats,
  loadSession,
  newlyGraded,
  randomSeed,
  restoreSession,
  saveSession,
  setPrefs,
  summarize,
  wrongIds,
  type Session,
  type SessionConfig,
  type StorageLike,
} from './engine';
import { AccountDataDialog } from './AccountDataDialog';
import { GuestDataDialog } from './GuestDataDialog';
import { PlayScreen } from './PlayScreen';
import { ResultScreen } from './ResultScreen';
import { ReviewScreen } from './ReviewScreen';
import { draftToConfig, draftToPrefs, initialDraft, onlyIdsConfig, type SetupDraft } from './setup';
import { SetupScreen } from './SetupScreen';
import { useAccountProgressStore } from './progress/account';
import { useLocalProgressStore } from './progress/local';
import type { ProgressStore } from './progress/types';
import { quizStorage, useGuestProgress, type GuestProgressStore } from './storage';
import type { QuizData } from './types';
import { initialReviewFilter, useQuizParams, type QuizView } from './useQuizView';
import { isDialogOpen } from './util';

export interface QuizPageProps {
  itemId: string;
  title: string;
  summary: string | null;
  isDraft: boolean;
  /** Trang không gian (nút "Về không gian" ở màn kết quả). */
  backHref: string;
}

/**
 * Phiên đã lưu, đối chiếu với quiz hiện tại (quiz có thể đã bị sửa). Hỏng / rỗng → xoá.
 * Phiên lưu từ trước Phase 5 chưa có attemptId: gán và lưu ngay, để các lần ghi từng câu sau
 * khi tải lại trang vẫn thuộc cùng một lượt.
 */
function loadInitialSession(quiz: QuizData, storage: StorageLike, owner: string): Session | null {
  const saved = loadSession(storage, quiz.item_id, owner);
  if (!saved) return null;
  const session = restoreSession(saved, quiz);
  if (!session) {
    clearSession(storage, quiz.item_id, owner);
    return null;
  }
  if (session.attemptId) return session;
  const withId = { ...session, attemptId: crypto.randomUUID() };
  saveSession(storage, withId, undefined, owner);
  return withId;
}

/** Màn nào thật sự hiện được với phiên đang có (URL lạ / thiếu phiên thì về màn hợp lý). */
function resolveView(requested: QuizView | null, session: Session | null): QuizView {
  const view = requested ?? 'setup';
  const open = session !== null && session.finishedAt === null;
  const done = session !== null && session.finishedAt !== null;
  if (view === 'play' && !open) return done ? 'result' : 'setup';
  // Phiên mới vừa tạo từ màn kết quả (Làm lại…): URL còn ghi result một nhịp, đừng đẩy về setup.
  if ((view === 'result' || view === 'review') && !done) return open ? 'play' : 'setup';
  return view;
}

export interface QuizPlayerProps extends QuizPageProps {
  quiz: QuizData;
  /**
   * Kho lưu phiên dở / tiến độ; mặc định localStorage. Xem trước dữ liệu chưa lưu (wizard nhập)
   * truyền kho trong bộ nhớ để không ghi vào dữ liệu làm bài thật. Cố định suốt vòng đời component.
   */
  storage?: StorageLike;
  /** Nhãn nút quay về ở màn kết quả; mặc định "Về không gian". */
  backLabel?: string;
  /**
   * Tài khoản đang đăng nhập (is_account): tiến độ ghi lên server. null / không truyền = khách,
   * lưu trên trình duyệt như Phase 2. Có `storage` (xem trước) thì luôn lưu cục bộ.
   */
  account?: { userId: string } | null;
}

/** Trình làm quiz với dữ liệu đã có sẵn (trang mục quiz, hoặc xem trước trong wizard nhập). */
export function QuizPlayer({ storage: storageProp, account = null, ...props }: QuizPlayerProps) {
  const [storage] = useState(() => storageProp ?? quizStorage());
  // Tuỳ chọn Thiết lập và phiên dở luôn ở trên máy, kể cả với tài khoản.
  const guest = useGuestProgress(storage);
  // Hai component riêng thay vì gọi cả hai hook: khách không cần QueryClientProvider.
  // Đổi tài khoản thì QuizPage đổi key nên trình làm bài dựng lại từ đầu.
  if (account !== null && storageProp === undefined) {
    return (
      <AccountQuizPlayer
        {...props}
        storage={storage}
        guest={guest}
        owner={account.userId}
        account={account}
      />
    );
  }
  return <LocalQuizPlayer {...props} storage={storage} guest={guest} owner={GUEST_OWNER} />;
}

interface QuizPlayerCoreProps extends Omit<QuizPlayerProps, 'storage' | 'account'> {
  storage: StorageLike;
  guest: GuestProgressStore;
  /** Chủ của phiên dở trên máy: uid tài khoản hoặc GUEST_OWNER (phiên người khác không mở lại). */
  owner: string;
}

/** Ôn tập ngắt quãng của tài khoản (P6-12, 013_srs). Khách / xem trước: không có. */
interface SrsState {
  /** Id câu đến hạn (my_due_questions); null = đang tải / lỗi. */
  dueIds: readonly string[] | null;
  dueFailed: boolean;
  reloadDue: () => void;
  /** my_review_status; null = chưa có. */
  status: ReviewStatus | null;
  /** false khi đang tải lại (số liệu có thể cũ so với lượt vừa nộp). */
  statusFresh: boolean;
}

function LocalQuizPlayer(props: QuizPlayerCoreProps) {
  const progress = useLocalProgressStore(props.itemId, props.guest);
  return <QuizPlayerCore {...props} progress={progress} />;
}

function AccountQuizPlayer({
  account,
  ...props
}: QuizPlayerCoreProps & { account: { userId: string } }) {
  const progress = useAccountProgressStore(props.itemId, account);
  const due = useMyDueQuestions(props.itemId, true);
  const status = useMyReviewStatus(props.itemId, true);
  const { refetch: refetchDue } = due;
  const reloadDue = useCallback(() => void refetchDue(), [refetchDue]);
  const srs = useMemo<SrsState>(
    () => ({
      dueIds: due.data ?? null,
      dueFailed: due.data === undefined && due.isError,
      reloadDue,
      status: status.data ?? null,
      statusFresh: !status.isFetching,
    }),
    [due.data, due.isError, reloadDue, status.data, status.isFetching],
  );
  return <QuizPlayerCore {...props} progress={progress} srs={srs} />;
}

function QuizPlayerCore({
  quiz,
  itemId,
  title,
  summary,
  isDraft,
  backHref,
  backLabel,
  storage,
  guest: store,
  owner,
  progress,
  srs = null,
}: QuizPlayerCoreProps & { progress: ProgressStore; srs?: SrsState | null }) {
  const notify = useNotify();
  const params = useQuizParams();
  const { setView } = params;

  const questionsById = useMemo(
    () => new Map(quiz.questions.map((q) => [q.id, q])),
    [quiz.questions],
  );
  const sectionTitles = useMemo(
    () => new Map(quiz.sections.map((s) => [s.id, s.title || t('quiz.untitledSection')])),
    [quiz.sections],
  );

  const [session, setSession] = useState<Session | null>(() =>
    loadInitialSession(quiz, storage, owner),
  );
  const sessionRef = useRef(session);
  const [draft, setDraft] = useState<SetupDraft>(() => initialDraft(quiz, store.progress.prefs));
  const [dataOpen, setDataOpen] = useState(false);
  const [bankFocus, setBankFocus] = useState(0);

  const view = resolveView(params.requestedView, session);

  // URL ghi màn không hiện được (phiên đã xoá, link cũ…): sửa lại URL cho khớp màn đang hiện.
  useEffect(() => {
    if (params.rawView !== null && params.rawView !== view) setView(view, { replace: true });
  }, [params.rawView, view, setView]);

  const commit = useCallback(
    (next: Session | null) => {
      sessionRef.current = next;
      setSession(next);
      if (next) saveSession(storage, next, undefined, owner);
      else clearSession(storage, itemId, owner);
    },
    [itemId, owner, storage],
  );

  // Quiz tải lại có nội dung khác (người soạn vừa sửa) trong lúc trang đang mở: đối chiếu phiên
  // như lúc mở lại trang, để câu bị xoá không làm màn làm bài trống.
  const shownQuiz = useRef(quiz);
  useEffect(() => {
    if (shownQuiz.current === quiz) return;
    shownQuiz.current = quiz;
    const current = sessionRef.current;
    if (!current) return;
    const now = Date.now();
    commit(restoreSession({ version: current.version, savedAt: now, session: current }, quiz, now));
  }, [quiz, commit]);

  const update = useCallback(
    (fn: (s: Session) => Session) => {
      const current = sessionRef.current;
      if (!current) return;
      const next = fn(current);
      if (next === current) return;
      commit(next);
      // L22: luyện tập ghi câu sai / bỏ câu đúng ngay khi chấm, đóng trang giữa chừng không mất.
      // Khách: cùng kho với phiên (xem trước trong wizard dùng kho trong bộ nhớ); tài khoản: lên
      // server. Lúc nộp bài finishNow ghi lại cả phiên, chạy lại vẫn cho cùng kết quả.
      const graded = newlyGraded(current, next, questionsById);
      if (graded.correctIds.length > 0 || graded.wrongIds.length > 0) {
        progress.recordGraded(next, graded);
      }
      // Đánh dấu lưu lâu dài (chỉ tài khoản; khách: đánh dấu sống trong phiên).
      if (progress.supportsFlags && next.flagged !== current.flagged) {
        const before = new Set(current.flagged);
        const after = new Set(next.flagged);
        for (const id of next.flagged) if (!before.has(id)) progress.setFlag(id, true);
        for (const id of current.flagged) if (!after.has(id)) progress.setFlag(id, false);
      }
    },
    [commit, questionsById, progress],
  );

  function start(config: SessionConfig) {
    const built = buildSession(quiz, config, randomSeed());
    if (built.questionOrder.length === 0) {
      notify.info(t('quiz.setup.plannedNone'));
      return;
    }
    const inSession = new Set(built.questionOrder);
    commit({
      ...built,
      attemptId: crypto.randomUUID(),
      // Tài khoản: phiên mới mang sẵn các câu đã đánh dấu từ trước.
      flagged: progress.supportsFlags ? progress.flaggedIds.filter((id) => inSession.has(id)) : [],
    });
    setView('play');
  }

  const savedWrong = useMemo(
    () => progress.wrongIds.filter((id) => questionsById.has(id)),
    [progress.wrongIds, questionsById],
  );
  const savedFlagged = useMemo(
    () => progress.flaggedIds.filter((id) => questionsById.has(id)),
    [progress.flaggedIds, questionsById],
  );
  // Câu đến hạn còn trong quiz (quiz có thể vừa bị sửa); null = đang tải / lỗi.
  const srsDueIds = srs?.dueIds ?? null;
  const dueIds = useMemo(
    () => (srsDueIds ? srsDueIds.filter((id) => questionsById.has(id)) : null),
    [srsDueIds, questionsById],
  );
  // Hộp thoại "Dữ liệu của tôi" của khách quản lý dữ liệu trên máy này (trùng savedWrong).
  const localWrongCount = useMemo(
    () => wrongIds(store.progress, itemId).filter((id) => questionsById.has(id)).length,
    [store.progress, itemId, questionsById],
  );

  const finishNow = useCallback(
    (timedOut: boolean) => {
      const current = sessionRef.current;
      if (!current || current.finishedAt !== null) return;
      const done = finish(current, Date.now(), timedOut);
      commit(done);
      const result = summarize(done, quiz);
      progress.recordFinished(done, result);
      if (timedOut) notify.info(t('quiz.play.timeUp'));
      setView('result', { replace: true });
    },
    [commit, quiz, progress, notify, setView],
  );

  const result = useMemo(
    () => (session && session.finishedAt !== null ? summarize(session, quiz) : null),
    [session, quiz],
  );

  // Ctrl / Cmd + K ngoài màn làm bài: mở Kho đáp án và đưa focus vào ô tìm (L19).
  // Màn làm bài tự xử lý (mở danh sách câu), không lộ đáp án giữa giờ thi.
  useEffect(() => {
    if (view === 'play') return;
    function onKey(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k' || e.isComposing) return;
      if (isDialogOpen()) return;
      e.preventDefault();
      if (view !== 'bank') setView('bank');
      setBankFocus((n) => n + 1);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [view, setView]);

  const openBank = () => {
    setBankFocus(0);
    setView('bank');
  };

  let content: ReactNode = null;
  if (view === 'play' && session) {
    content = (
      <PlayScreen
        quiz={quiz}
        title={title}
        session={session}
        questionsById={questionsById}
        sectionTitles={sectionTitles}
        onChange={update}
        onFinish={finishNow}
        onExit={() => setView('setup')}
      />
    );
  } else if (view === 'result' && session && result) {
    content = (
      <ResultScreen
        summary={result}
        mode={session.config.mode}
        backHref={backHref}
        backLabel={backLabel}
        onRetryWrong={() =>
          start({
            ...session.config,
            sectionIds: [],
            range: null,
            count: null,
            onlyQuestionIds: [...result.wrongIds, ...result.blankIds],
          })
        }
        onRetryAll={() => start(session.config)}
        onReview={() => {
          const filter = initialReviewFilter(result);
          setView('review', filter === 'all' ? {} : { extra: { filter } });
        }}
        onSetup={() => setView('setup')}
        syncState={progress.syncState}
        nextReview={
          srs?.status && srs.statusFresh && progress.syncState === 'saved'
            ? { due: srs.status.due, nextDueAt: srs.status.next_due_at }
            : null
        }
      />
    );
  } else if (view === 'review' && session && result) {
    content = (
      <ReviewScreen
        session={session}
        summary={result}
        questionsById={questionsById}
        filter={params.filter}
        onFilter={(f) => params.setParam('filter', f === 'all' ? null : f)}
        // Luyện tập luôn hiện giải thích; thi thử chỉ khi người soạn bật showExplanationInExam.
        showExplanation={explanationsShown(session, quiz)}
        onBack={() => setView('result')}
      />
    );
  } else if (view === 'bank' && bankLocked(session)) {
    // Đang thi thử dở: kho đáp án lộ đáp án và giải thích, khoá cho tới khi nộp hoặc bỏ bài.
    content = <BankLocked onResume={() => setView('play')} onBack={() => setView('setup')} />;
  } else if (view === 'bank') {
    content = (
      <AnswerBank
        quiz={quiz}
        sectionTitles={sectionTitles}
        display={params.display}
        onDisplay={(d) => params.setParam('display', d === 'full' ? null : d)}
        query={params.query}
        onQuery={(q) => params.setParam('q', q)}
        onBack={() => setView('setup')}
        focusSignal={bankFocus}
      />
    );
  } else {
    const open = session && session.finishedAt === null ? session : null;
    content = (
      <SetupScreen
        quiz={quiz}
        title={title}
        summary={summary}
        isDraft={isDraft}
        draft={draft}
        onDraft={setDraft}
        onStart={() => {
          store.update((p) => setPrefs(p, draftToPrefs(draft)));
          start(draftToConfig(draft, quiz));
        }}
        wrongCount={savedWrong.length}
        onRetrySaved={() => start(onlyIdsConfig(draft, quiz, savedWrong))}
        wrongSynced={progress.kind === 'account'}
        progressReady={progress.ready}
        progressFailed={!progress.ready && progress.error !== null}
        onRetryProgress={progress.reload}
        flaggedCount={progress.supportsFlags ? savedFlagged.length : 0}
        onRetryFlagged={() => start(onlyIdsConfig(draft, quiz, savedFlagged))}
        dueReview={
          srs
            ? {
                ids: dueIds,
                failed: srs.dueFailed,
                onRetry: srs.reloadDue,
                nextDueAt: srs.status?.next_due_at ?? null,
                highlighted: params.preset === 'due',
                onStart: () => {
                  if (dueIds && dueIds.length > 0) start(onlyIdsConfig(draft, quiz, dueIds));
                },
              }
            : undefined
        }
        resume={
          open
            ? {
                mode: open.config.mode,
                answered: liveStats(open, quiz).answered,
                total: open.questionOrder.length,
              }
            : null
        }
        onResume={() => setView('play')}
        onDiscard={() => commit(null)}
        onOpenBank={openBank}
        onOpenData={() => setDataOpen(true)}
      />
    );
  }

  return (
    <>
      {content}
      {progress.kind === 'account' ? (
        <AccountDataDialog
          open={dataOpen}
          onClose={() => setDataOpen(false)}
          itemId={itemId}
          wrongCount={savedWrong.length}
          progress={progress}
          store={store}
          onPrefsReset={() => setDraft(initialDraft(quiz, null))}
        />
      ) : (
        <GuestDataDialog
          open={dataOpen}
          onClose={() => setDataOpen(false)}
          itemId={itemId}
          wrongCount={localWrongCount}
          store={store}
          storage={storage}
          onCleared={() => {
            sessionRef.current = null;
            setSession(null);
          }}
          onPrefsReset={() => setDraft(initialDraft(quiz, null))}
        />
      )}
    </>
  );
}

/** Dải báo đang làm bằng bản lưu offline (P6-20): mất mạng, quiz lấy từ IndexedDB. */
function OfflineCopyBanner({ cachedAt }: { cachedAt: number }) {
  const at = new Date(cachedAt);
  return (
    <p
      role="status"
      className="mx-auto mb-4 flex max-w-3xl items-start gap-2 rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm text-muted print:hidden"
    >
      <CloudOff className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
      <span>
        {t('pwa.offline.banner', { time: formatTime(at), date: formatDate(at.toISOString()) })}
      </span>
    </p>
  );
}

export interface QuizPageEntryProps extends QuizPageProps {
  /** Lưu quiz để làm lại khi mất mạng (trang mục của người học, P6-20). */
  offline?: OfflineQuizContext;
}

/** Trình làm quiz của người học (/s/:space/:item, mục loại quiz). Tải lười từ ItemPage. */
export default function QuizPage({ offline, ...props }: QuizPageEntryProps) {
  const query = useQuiz(props.itemId, offline);
  const account = useAccountIdentity();
  const cachedAt = offlineCopyCachedAt(query.data);

  if (query.isPending) return <PageSkeleton variant="detail" />;
  // Tải lại nền lỗi (mất mạng) mà đã có dữ liệu: giữ bài đang làm, không thay bằng màn lỗi.
  if (query.data === undefined) {
    if (query.error instanceof ApiError && query.error.code === 'not_found') {
      return (
        <EmptyState
          icon={<FileQuestion className="size-6" aria-hidden="true" />}
          title={t('quiz.notFound')}
          body={t('quiz.notFoundBody')}
        />
      );
    }
    return (
      <LoadError
        message={errorKey(query.error) === 'error.unknown' ? undefined : t(errorKey(query.error))}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  }
  if (query.data.questions.length === 0) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <h1 className="text-2xl font-bold">{props.title}</h1>
        <EmptyState
          icon={<Inbox className="size-6" aria-hidden="true" />}
          title={t('quiz.empty')}
          body={t('quiz.emptyBody')}
        />
      </div>
    );
  }
  return (
    <>
      {cachedAt !== null && <OfflineCopyBanner cachedAt={cachedAt} />}
      <QuizPlayer
        key={`${props.itemId}:${account?.userId ?? 'guest'}`}
        quiz={query.data}
        account={account}
        {...props}
      />
    </>
  );
}
