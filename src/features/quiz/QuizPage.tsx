import { CloudOff, FileQuestion, Inbox } from 'lucide-react';
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { useSearchParams } from 'react-router';
import { useAssetUrls } from '../../api/assets';
import { ApiError, errorKey } from '../../api/errors';
import { classifyExamError, newExamSecret, startExam } from '../../api/exams';
import type { ExamSignContext } from '../../api/files';
import { useMyDueQuestions, useMyReviewStatus, type ReviewStatus } from '../../api/progress';
import {
  useLearnerQuiz,
  type LearnerContentMode,
  type OfflineQuizContext,
} from '../../api/quizzes';
import { useAccountIdentity } from '../../auth/AuthContext';
import { MarkdownAssetsProvider, useMarkdownAssets } from '../../components/markdown/assets';
import { EmptyState, LoadError, PageSkeleton, useNotify } from '../../components/ui';
import { t } from '../../i18n/t';
import { formatDate, formatTime } from '../../lib/format';
import { offlineCopyCachedAt } from '../../lib/offline/copies';
import { AnswerBank } from './AnswerBank';
import { BankLocked } from './BankLocked';
import { initialContentMode, writeModeHint } from './contentMode';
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
  summaryFromGrade,
  withoutDetail,
  wrongIds,
  type Session,
  type SessionConfig,
  type StorageLike,
} from './engine';
import {
  clearPendingStart,
  dealOptions,
  loadExamPaper,
  loadPendingStart,
  pendingSetup,
  savePendingStart,
  useExamPaper,
  withExamPaper,
} from './exam/examPaper';
import {
  applyExamStart,
  examStartInput,
  isServerExam,
  isStrictOpen,
  newerSavedExam,
  serverRemainingMs,
  withGrade,
} from './exam/examSession';
import { GradingPanel, rateLimitedMessage } from './exam/GradingPanel';
import { PaperPending } from './exam/PaperPending';
import { useExamClock } from './exam/useExamClock';
import { useExamGrader } from './exam/useExamGrader';
import { useBankReveals, useSessionReveal, type RevealAsset } from './exam/useReveals';
import { PastExamsButton } from './history/PastExams';
import { AccountDataDialog } from './AccountDataDialog';
import { GuestDataDialog } from './GuestDataDialog';
import { PlayScreen } from './PlayScreen';
import { QuizTimer } from './QuizTimer';
import { bankMode, quizPolicy, reviewDetail, type BankMode } from './policy';
import { ResultScreen } from './ResultScreen';
import { CHOICE_FILTERS, ReviewScreen } from './ReviewScreen';
import {
  draftToConfig,
  draftToPrefs,
  restoredDraft,
  fixedTimeMin,
  initialDraft,
  onlyIdsConfig,
  withFixedTime,
  type SetupDraft,
} from './setup';
import { SetupScreen, type SubmittedExamState } from './SetupScreen';
import { useAccountProgressStore } from './progress/account';
import { useLocalProgressStore } from './progress/local';
import type { ProgressStore } from './progress/types';
import { quizStorage, useGuestProgress, type GuestProgressStore } from './storage';
import {
  isKeyed,
  type AnswerKey,
  type PlayerQuestion,
  type PlayerQuiz,
  type QuizData,
  type QuizMode,
} from './types';
import { initialReviewFilter, useQuizParams, type QuizView } from './useQuizView';
import { isDialogOpen } from './util';

// Đề thi PDF (D-53): get_quiz_content có `paper` (hoặc `has_paper` khi chưa giao đề) thì trang người học là PDF cạnh phiếu trả lời (FD2).
const PaperExamPage = lazy(() => import('./paper/PaperExamPage'));
// Bài đã nộp (D-75): một màn của trình làm bài, để đồng hồ và việc gửi bài đang dở vẫn chạy.
const PastExamPage = lazy(() => import('./history/PastExamPage'));

export interface QuizPageProps {
  itemId: string;
  title: string;
  summary: string | null;
  isDraft: boolean;
  /** Trang không gian (nút "Về không gian" ở màn kết quả). */
  backHref: string;
}

/** Quiz có đáp án của mọi câu (bản practice / edit / xem trước), không phải phiếu thi. */
function isKeyedQuiz(quiz: PlayerQuiz): quiz is QuizData {
  return quiz.answers_included !== false && quiz.questions.every(isKeyed);
}

/**
 * Phiên đã lưu, đối chiếu với quiz hiện tại (quiz có thể đã bị sửa). Hỏng / rỗng / không còn làm
 * được (luyện tập mà quiz không còn đáp án, bài thi cũ chấm trên máy) → xoá. Phiên lưu từ trước
 * Phase 5 chưa có attemptId: gán và lưu ngay, để các lần ghi từng câu sau khi tải lại trang vẫn
 * thuộc cùng một lượt.
 */
function loadInitialSession(
  sheet: PlayerQuiz,
  storage: StorageLike,
  owner: string,
  opts: { keyed: boolean; serverExam: boolean; guest: boolean },
): Session | null {
  const saved = loadSession(storage, sheet.item_id, owner);
  if (!saved) return null;
  const paper = loadExamPaper(storage, sheet.item_id, owner, saved.session.attemptId);
  let session = restoreSession(saved, withExamPaper(sheet, paper));
  if (session && session.config.mode === 'practice' && !opts.keyed) {
    // Bản lưu offline không có đáp án: chưa làm tiếp được, nhưng đừng xoá phiên luyện tập dở chỉ vì
    // bản này. Bản online không đáp án nghĩa là quiz đã thành chỉ thi: xoá.
    if (offlineCopyCachedAt(sheet) !== null) return null;
    session = null;
  }
  if (session && session.config.mode === 'exam' && opts.serverExam && !session.exam) {
    // Bài thi lưu từ trước batch E (chấm trên máy): đã nộp thì bỏ (kết quả cũ có đáp án), đang
    // làm dở thì chuyển sang chấm trên máy chủ lúc nộp.
    session =
      session.finishedAt !== null
        ? null
        : {
            ...session,
            exam: { status: 'open', ...(opts.guest ? { secret: newExamSecret() } : {}) },
          };
  }
  if (session && session.exam && !opts.serverExam) session = null;
  if (!session) {
    clearSession(storage, sheet.item_id, owner);
    return null;
  }
  if (session.attemptId && session === saved.session) return session;
  const withId = session.attemptId ? session : { ...session, attemptId: crypto.randomUUID() };
  saveSession(storage, withId, undefined, owner);
  return withId;
}

/** Bài thi chấm trên máy chủ đã nộp mà chưa có điểm (đang chờ chấm hoặc bị từ chối). */
function hasUngradedExam(session: Session | null): boolean {
  return isServerExam(session) && session.finishedAt !== null && session.exam.status !== 'graded';
}

/** Màn nào thật sự hiện được với phiên đang có (URL lạ / thiếu phiên thì về màn hợp lý). */
function resolveView(
  requestedView: QuizView | null,
  session: Session | null,
  hasBank: boolean,
  hasHistory: boolean,
): QuizView {
  // Quiz chỉ thi không có kho đáp án (D-73): link cũ tới kho coi như không ghi màn.
  const requested =
    (requestedView === 'bank' && !hasBank) || (requestedView === 'history' && !hasHistory)
      ? null
      : requestedView;
  // Mở lại trang (không ghi màn) khi còn bài thi đã nộp chưa có điểm: tới màn chấm, đừng để bài
  // chờ chấm bị quên ở màn Thiết lập.
  if (requested === null && hasUngradedExam(session)) return 'result';
  const view = requested ?? 'setup';
  const open = session !== null && session.finishedAt === null;
  const done = session !== null && session.finishedAt !== null;
  if (view === 'play' && !open) return done ? 'result' : 'setup';
  // Phiên mới vừa tạo từ màn kết quả (Làm lại…): URL còn ghi result một nhịp, đừng đẩy về setup.
  if ((view === 'result' || view === 'review') && !done) return open ? 'play' : 'setup';
  // Bài thi chưa có điểm (đang chấm / bị từ chối): chưa có gì để xem lại.
  if (view === 'review' && isServerExam(session) && session.exam.status !== 'graded') {
    return 'result';
  }
  return view;
}

export interface QuizPlayerProps extends QuizPageProps {
  /** Quiz có đáp án (luyện tập, xem trước) hoặc quiz chỉ thi chưa giao đề (D-74). */
  quiz: PlayerQuiz;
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
  /**
   * Bài thi chấm trên máy chủ (start_exam / submit_exam, D-51): trang người học. Không truyền =
   * chấm trên máy (bản xem trước của trình nhập, công tắc showExplanationInExam vẫn áp dụng).
   */
  serverExam?: boolean;
  /** Người xem sửa được quiz (được luyện tập cả quiz chỉ thi). Mặc định: có `storage` (xem trước). */
  canEdit?: boolean;
}

/**
 * Trình làm quiz với dữ liệu đã có sẵn (trang mục quiz, hoặc xem trước trong wizard nhập). Cần
 * QueryClientProvider (xem lại / kho đáp án của bài thi hỏi server).
 */
export function QuizPlayer({
  storage: storageProp,
  account = null,
  serverExam = false,
  canEdit,
  ...props
}: QuizPlayerProps) {
  const [storage] = useState(() => storageProp ?? quizStorage());
  // Tuỳ chọn Thiết lập và phiên dở luôn ở trên máy, kể cả với tài khoản.
  const guest = useGuestProgress(storage);
  const core = {
    ...props,
    storage,
    guest,
    serverExam: serverExam && storageProp === undefined,
    canEdit: canEdit ?? storageProp !== undefined,
  };
  // Đổi tài khoản thì QuizPage đổi key nên trình làm bài dựng lại từ đầu.
  if (account !== null && storageProp === undefined) {
    return <AccountQuizPlayer {...core} owner={account.userId} account={account} />;
  }
  return <LocalQuizPlayer {...core} owner={GUEST_OWNER} />;
}

interface QuizPlayerCoreProps extends Omit<
  QuizPlayerProps,
  'storage' | 'account' | 'serverExam' | 'canEdit'
> {
  storage: StorageLike;
  guest: GuestProgressStore;
  /** Chủ của phiên dở trên máy: uid tài khoản hoặc GUEST_OWNER (phiên người khác không mở lại). */
  owner: string;
  serverExam: boolean;
  canEdit: boolean;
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
  // Quiz kín (không cho luyện tập): không có câu sai / ôn tập, khỏi hỏi server.
  const tracks = quizPolicy(props.quiz.settings).tracksWrong;
  const due = useMyDueQuestions(props.itemId, tracks);
  const status = useMyReviewStatus(props.itemId, tracks);
  const { refetch: refetchDue } = due;
  const reloadDue = useCallback(() => void refetchDue(), [refetchDue]);
  const srs = useMemo<SrsState | null>(
    () =>
      tracks
        ? {
            dueIds: due.data ?? null,
            dueFailed: due.data === undefined && due.isError,
            reloadDue,
            status: status.data ?? null,
            statusFresh: !status.isFetching,
          }
        : null,
    [tracks, due.data, due.isError, reloadDue, status.data, status.isFetching],
  );
  return <QuizPlayerCore {...props} progress={progress} srs={srs} />;
}

/**
 * Bọc màn hình bằng nguồn URL ảnh `asset:`. Luôn bọc (danh sách rỗng thì không ký gì): đổi giữa có
 * bọc / không bọc khi ảnh lời giải tới sau sẽ dựng lại cả màn (mất focus ô tìm, danh sách xem lại).
 */
function QuizAssets({
  assets,
  exam,
  children,
}: {
  assets: readonly RevealAsset[];
  exam: ExamSignContext | null;
  children: ReactNode;
}) {
  const signed = useAssetUrls(assets, { exam });
  // Nguồn bên ngoài (vd. ảnh blob: của trình nhập khi xem trước) vẫn dùng được cho tên không ký ở đây.
  const outer = useMarkdownAssets();
  const outerResolve = outer.resolve;
  const signedResolve = signed.resolve;
  const resolve = useCallback(
    (name: string) => signedResolve(name) ?? outerResolve?.(name),
    [signedResolve, outerResolve],
  );
  return (
    <MarkdownAssetsProvider resolve={resolve} pending={signed.pending || outer.pending === true}>
      {children}
    </MarkdownAssetsProvider>
  );
}

function mergeAssets(...lists: (readonly RevealAsset[] | undefined)[]): RevealAsset[] {
  const byName = new Map<string, RevealAsset>();
  for (const list of lists) for (const a of list ?? []) byName.set(a.name, a);
  return [...byName.values()];
}

/** Câu của quiz sau khi điền đáp án đã mở (câu không có trong bảng: giữ đáp án gốc nếu có). */
function keyedQuestions(quiz: PlayerQuiz, key: AnswerKey): ReadonlyMap<string, PlayerQuestion> {
  const map = new Map<string, PlayerQuestion>();
  for (const q of quiz.questions) {
    const entry = Object.hasOwn(key, q.id) ? key[q.id] : undefined;
    map.set(
      q.id,
      entry
        ? {
            ...q,
            answer: entry.answer,
            explanation_md: entry.explanation_md,
            has_explanation: Boolean(entry.explanation_md?.trim()),
          }
        : q,
    );
  }
  return map;
}

/**
 * Kho đáp án không phải `full`: bỏ đáp án / lời giải của mọi câu (kể cả khi quiz có sẵn, như quiz
 * "cả hai": kho theo công tắc), chỉ điền lại các câu có trong bảng đáp án đã mở.
 */
function bankSheet(quiz: PlayerQuiz, key: AnswerKey): PlayerQuiz {
  return {
    ...quiz,
    questions: quiz.questions.map((q): PlayerQuestion => {
      const entry = Object.hasOwn(key, q.id) ? key[q.id] : undefined;
      if (entry) return { ...q, answer: entry.answer, explanation_md: entry.explanation_md };
      return {
        ...q,
        answer: null,
        explanation_md: null,
        has_explanation: q.has_explanation ?? Boolean(q.explanation_md?.trim()),
      };
    }),
  };
}

function QuizPlayerCore({
  quiz: sheet,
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
  serverExam,
  canEdit,
  srs = null,
}: QuizPlayerCoreProps & { progress: ProgressStore; srs?: SrsState | null }) {
  const notify = useNotify();
  const params = useQuizParams();
  const { setView } = params;
  const isAccount = progress.kind === 'account';

  const keyed = isKeyedQuiz(sheet);
  const policy = useMemo(() => quizPolicy(sheet.settings, { canEdit }), [sheet.settings, canEdit]);
  // Khách gặp quiz chỉ cho tài khoản thi: server từ chối start_exam (accounts_only), ẩn trước.
  const examAccountsOnly = serverExam && !isAccount && policy.accountsOnly && !canEdit;
  const rights = useMemo(
    () => ({ practice: policy.practice && keyed, exam: policy.exam && !examAccountsOnly }),
    [policy.practice, policy.exam, keyed, examAccountsOnly],
  );

  const [session, setSession] = useState<Session | null>(() =>
    loadInitialSession(sheet, storage, owner, { keyed, serverExam, guest: !isAccount }),
  );
  const sessionRef = useRef(session);
  const [draft, setDraft] = useState<SetupDraft>(() =>
    restoredDraft(
      pendingSetup(storage, sheet, owner),
      initialDraft(sheet, store.progress.prefs, rights),
      sheet,
      rights,
    ),
  );
  const [dataOpen, setDataOpen] = useState(false);
  const [bankFocus, setBankFocus] = useState(0);
  const [starting, setStarting] = useState(false);
  /** Mất mạng lúc bấm Bắt đầu: báo cạnh nút (toast ở góc che đúng nút phải bấm lại). */
  const [startError, setStartError] = useState<string | null>(null);

  const view = resolveView(params.requestedView, session, policy.bank, serverExam);
  const viewRef = useRef(view);
  useEffect(() => {
    viewRef.current = view;
  });
  // Bài thi được chấm xong lúc người học ở màn khác (Thiết lập, kho đáp án): attemptId để màn
  // Thiết lập dẫn tới kết quả.
  const [unseenGrade, setUnseenGrade] = useState<string | null>(null);

  // URL ghi màn không hiện được (phiên đã xoá, link cũ…): sửa lại URL cho khớp màn đang hiện.
  useEffect(() => {
    if (params.rawView !== null && params.rawView !== view) setView(view, { replace: true });
  }, [params.rawView, view, setView]);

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

  // Quiz chỉ thi: `sheet` không có đề, `quiz` là sheet đã điền đề của phiên đang có (D-74).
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
  const sectionTitles = useMemo(
    () => new Map(quiz.sections.map((s) => [s.id, s.title || t('quiz.untitledSection')])),
    [quiz.sections],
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

  // Quiz tải lại có nội dung khác (người soạn vừa sửa), hoặc đề của phiên vừa tới: đối chiếu phiên
  // như lúc mở lại trang, để câu bị xoá không làm màn làm bài trống.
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

  async function start(requested: SessionConfig, setup?: SetupDraft) {
    if (starting) return;
    setStartError(null);
    // Bài thi cố định thời gian đang chạy trên server: làm nốt, không ghi đè bằng phiên khác.
    if (isStrictOpen(sessionRef.current)) {
      notify.info(t('examGrading.fixed.blocksStart'));
      setView('play');
      return;
    }
    const config = withFixedTime(requested, quiz.settings);
    // Phiên mới ghi đè phiên trên máy: bài thi đã nộp mà chưa có điểm sẽ mất. Chấm xong / bỏ bài trước.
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
    const inSession = new Set(built.questionOrder);
    let next: Session = {
      ...built,
      attemptId: crypto.randomUUID(),
      // Tài khoản: phiên mới mang sẵn các câu đã đánh dấu từ trước.
      flagged: progress.supportsFlags ? progress.flaggedIds.filter((id) => inSession.has(id)) : [],
    };
    if (serverExam && config.mode === 'exam') {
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
      // Có mạng: mở phiên trên server ngay (bị từ chối thì biết trước khi làm). Mất mạng: quiz cả hai
      // làm offline, server tạo phiên muộn lúc nộp (thời gian do máy báo).
      if (typeof navigator === 'undefined' || navigator.onLine !== false) {
        setStarting(true);
        // Server có thể mở phiên mà phản hồi không về: lần bấm sau dùng lại khoá, nhận đúng phiên đó.
        if (needsServer)
          savePendingStart(storage, owner, {
            key: startKey,
            session: next,
            quizAt: quiz.updated_at,
            setup,
          });
        try {
          const opened = await startExam({ ...examStartInput(next), paper: hidden });
          clearPendingStart(storage, itemId, owner);
          // Lần bấm trước đã mở phiên mà mất phản hồi, nay phiên đó quá hạn: mở bài mới.
          if (lost && (opened.submitted || (serverRemainingMs(opened) ?? 1) <= 0))
            return await start(requested, setup);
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
    setView(next.finishedAt !== null ? 'result' : 'play');
  }

  const savedWrong = useMemo(
    () => (policy.tracksWrong ? progress.wrongIds.filter((id) => questionsById.has(id)) : []),
    [policy.tracksWrong, progress.wrongIds, questionsById],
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

  // ---- Bài thi chấm trên máy chủ --------------------------------------------------------------

  const reveal = useSessionReveal({
    session,
    quizId: itemId,
    storage,
    owner,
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
      const done = finish(current, Date.now(), timedOut);
      if (isServerExam(done)) {
        // Chấm trên máy chủ: giữ bài trên máy (pending) tới khi có điểm; useExamGrader gửi đi.
        commit({ ...done, exam: { ...done.exam, status: 'pending' } });
      } else if (isKeyedQuiz(quiz)) {
        commit(done);
        const local = summarize(done, quiz);
        // Bản xem trước: bài thi theo công tắc như bài thật (tắt = chỉ điểm, không ghi câu sai).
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

  // Câu hiện ở màn xem lại: bài thi có chi tiết thì điền đáp án được mở (phiếu thi không có sẵn).
  const reviewQuestions = useMemo(
    () =>
      result?.detail && isServerExam(session) ? keyedQuestions(quiz, reveal.key) : questionsById,
    [result?.detail, session, quiz, reveal.key, questionsById],
  );

  // Lọc theo đúng / sai trên URL mà bài không có chi tiết (công tắc tắt): màn hiện "Tất cả", sửa URL.
  const { setParam } = params;
  const filterUnavailable =
    view === 'review' &&
    result !== null &&
    !result.detail &&
    !CHOICE_FILTERS.includes(params.filter);
  useEffect(() => {
    if (filterUnavailable) setParam('filter', null);
  }, [filterUnavailable, setParam]);

  // ---- Kho đáp án -------------------------------------------------------------------------------

  const examInProgress =
    session !== null && session.finishedAt === null && session.config.mode === 'exam';
  let bank: BankMode = bankMode(policy, { examInProgress });
  if (bank === 'full' && !keyed) bank = policy.reveal ? 'reveals' : 'questions';
  const bankReveals = useBankReveals({
    quizId: itemId,
    isAccount,
    enabled: serverExam && view === 'bank' && bank === 'reveals',
  });
  const bankQuiz = useMemo<PlayerQuiz>(
    () => (bank === 'full' ? quiz : bankSheet(quiz, bank === 'reveals' ? bankReveals.key : {})),
    [bank, quiz, bankReveals.key],
  );

  // Ctrl / Cmd + K ngoài màn làm bài: mở Kho đáp án và đưa focus vào ô tìm (L19).
  // Màn làm bài tự xử lý (mở danh sách câu), không lộ đáp án giữa giờ thi.
  useEffect(() => {
    if (view === 'play' || !policy.bank) return;
    function onKey(e: KeyboardEvent) {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'k' || e.isComposing) return;
      if (isDialogOpen()) return;
      e.preventDefault();
      if (view !== 'bank') setView('bank');
      setBankFocus((n) => n + 1);
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [view, setView, policy.bank]);

  const openBank = () => {
    setBankFocus(0);
    setView('bank');
  };

  // Ảnh `asset:` của quiz + ảnh lời giải được mở (màn kết quả / xem lại / kho đáp án). Ký kèm phiên thi
  // để server cho đọc ảnh đề (từ lúc bắt đầu) và ảnh lời giải (sau khi nộp) của quiz chỉ thi.
  const sessionExam = isServerExam(session) ? session.exam : null;
  const assetList = useMemo(
    () =>
      mergeAssets(
        quiz.assets,
        view === 'result' || view === 'review' ? reveal.assets : undefined,
        view === 'bank' ? bankReveals.assets : undefined,
      ),
    [quiz.assets, view, reveal.assets, bankReveals.assets],
  );
  const signContext = useMemo<ExamSignContext | null>(() => {
    if (view === 'bank') {
      const latest = bankReveals.latest;
      return latest?.secret ? { session_id: latest.sessionId, secret: latest.secret } : null;
    }
    if ((quiz.paper_hidden || view === 'result' || view === 'review') && sessionExam?.sessionId) {
      return sessionExam.secret
        ? { session_id: sessionExam.sessionId, secret: sessionExam.secret }
        : { session_id: sessionExam.sessionId };
    }
    return null;
  }, [view, bankReveals.latest, sessionExam, quiz.paper_hidden]);

  let content: ReactNode = null;
  if (view === 'history') {
    content = (
      <Suspense fallback={<PageSkeleton variant="detail" />}>
        <PastExamPage itemId={itemId} title={title} session={session} />
      </Suspense>
    );
  } else if (examPaper.missing && (view === 'play' || view === 'review')) {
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
  } else if (view === 'play' && session) {
    content = (
      <PlayScreen
        quiz={quiz}
        title={title}
        session={session}
        questionsById={questionsById}
        sectionTitles={sectionTitles}
        onChange={update}
        onFinish={finishNow}
        onTimeUp={clock.onTimeUp}
        unsaved={clock.unsaved}
        onExit={() => setView('setup')}
      />
    );
  } else if (view === 'result' && session && !result && isServerExam(session)) {
    content = (
      <GradingPanel
        guest={!isAccount}
        state={grader.state}
        failure={session.exam.status === 'failed' ? (session.exam.failure ?? 'unknown') : null}
        answered={liveStats(session, quiz).answered}
        total={session.questionOrder.length}
        onRetry={() => {
          const current = sessionRef.current;
          if (isServerExam(current) && current.exam.status === 'failed') {
            // Thử chấm lại bài bị từ chối (vd. khách vừa mở khoá lại không gian mật khẩu).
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
        backLabel={backLabel}
        onRetryWrong={() =>
          void start({
            ...session.config,
            sectionIds: [],
            range: null,
            count: null,
            onlyQuestionIds: [...result.wrongIds, ...result.blankIds],
          })
        }
        onRetryAll={() => void start(session.config)}
        onReview={() => {
          const filter = result.detail ? initialReviewFilter(result) : 'all';
          setView('review', filter === 'all' ? {} : { extra: { filter } });
        }}
        onSetup={() => setView('setup')}
        // Bài thi chấm trên máy chủ chỉ hiện khi đã có điểm: với tài khoản nghĩa là đã lưu lên
        // server (trạng thái ghi từng câu của lượt luyện tập trước không liên quan).
        syncState={isServerExam(session) ? (isAccount ? 'saved' : 'idle') : progress.syncState}
        guestRetention={isServerExam(session) && !isAccount}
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
        questionsById={reviewQuestions}
        filter={params.filter}
        onFilter={(f) => params.setParam('filter', f === 'all' ? null : f)}
        // Luyện tập luôn có đúng / sai + giải thích; thi thử theo công tắc showExplanationInExam.
        detail={result.detail}
        guestRetention={isServerExam(session) && !isAccount}
        onBack={() => setView('result')}
      />
    );
  } else if (view === 'bank' && bank === 'locked') {
    // Đang thi thử dở: kho đáp án lộ đáp án và giải thích, khoá cho tới khi nộp hoặc bỏ bài.
    content = <BankLocked onResume={() => setView('play')} onBack={() => setView('setup')} />;
  } else if (view === 'bank') {
    content = (
      <AnswerBank
        quiz={bankQuiz}
        mode={bank === 'locked' || bank === 'off' ? 'questions' : bank}
        loading={bank === 'reveals' && bankReveals.loading}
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
    let submittedExam: SubmittedExamState | null = null;
    if (isServerExam(session) && session.finishedAt !== null) {
      if (session.exam.status === 'pending') submittedExam = 'pending';
      else if (session.exam.status === 'failed') submittedExam = 'failed';
      else if (unseenGrade !== null && unseenGrade === session.attemptId) submittedExam = 'graded';
    }
    content = (
      <SetupScreen
        quiz={quiz}
        title={title}
        summary={summary}
        isDraft={isDraft}
        draft={draft}
        onDraft={setDraft}
        modes={rights}
        serverGraded={serverExam}
        examAccountsOnly={examAccountsOnly}
        starting={starting}
        startError={startError}
        onStart={() => {
          store.update((p) => setPrefs(p, draftToPrefs(draft)));
          void start(draftToConfig(draft, quiz), draft);
        }}
        wrongCount={savedWrong.length}
        onRetrySaved={() => void start(onlyIdsConfig(draft, quiz, savedWrong))}
        wrongSynced={progress.kind === 'account'}
        progressReady={progress.ready}
        progressFailed={!progress.ready && progress.error !== null}
        onRetryProgress={progress.reload}
        flaggedCount={progress.supportsFlags ? savedFlagged.length : 0}
        onRetryFlagged={() => void start(onlyIdsConfig(draft, quiz, savedFlagged))}
        dueReview={
          srs && policy.tracksWrong
            ? {
                ids: dueIds,
                failed: srs.dueFailed,
                onRetry: srs.reloadDue,
                nextDueAt: srs.status?.next_due_at ?? null,
                highlighted: params.preset === 'due',
                onStart: () => {
                  if (dueIds && dueIds.length > 0) void start(onlyIdsConfig(draft, quiz, dueIds));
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
                strict: isStrictOpen(open),
              }
            : null
        }
        onResume={() => setView('play')}
        submittedExam={submittedExam}
        onOpenSubmitted={() => setView('result')}
        onDiscard={() => commit(null)}
        onOpenBank={policy.bank ? openBank : undefined}
        onOpenData={() => setDataOpen(true)}
        history={isAccount && serverExam ? <PastExamsButton itemId={itemId} /> : undefined}
      />
    );
  }

  return (
    <>
      <QuizAssets assets={assetList} exam={signContext}>
        {content}
      </QuizAssets>
      {progress.kind === 'account' ? (
        <AccountDataDialog
          open={dataOpen}
          onClose={() => setDataOpen(false)}
          itemId={itemId}
          wrongCount={savedWrong.length}
          progress={progress}
          store={store}
          onPrefsReset={() => setDraft(initialDraft(quiz, null, rights))}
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
          onPrefsReset={() => setDraft(initialDraft(quiz, null, rights))}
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
  /** Chế độ của quiz theo danh sách mục (null / thiếu = chưa rõ). */
  modes?: readonly QuizMode[] | null;
}

function isModeRefused(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.code === 'forbidden' &&
    error.detail === 'mode_not_allowed:practice'
  );
}

/**
 * Nội dung quiz đúng chế độ cho người xem (D-51): quiz cho luyện tập (hoặc người xem sửa được) →
 * `practice` (có đáp án); quiz chỉ thi → `setup` (không có đề, không bao giờ xin `practice`).
 * Chế độ lấy từ danh sách mục hoặc lần mở trước (contentMode.ts); không có thì xin `setup` rồi
 * đọc settings.
 */
function useContentModeQuiz(
  itemId: string,
  offline: OfflineQuizContext | undefined,
  modes: readonly QuizMode[] | null | undefined,
) {
  const canEdit = offline?.access.can_edit === true;
  const [initial] = useState<LearnerContentMode>(() =>
    initialContentMode(quizStorage(), itemId, canEdit, modes),
  );
  const first = useLearnerQuiz(itemId, initial, offline);
  const firstData = first.data;
  // Chế độ thật cần: theo settings của lần tải đầu (bản lưu offline thì dùng nguyên bản đó);
  // `practice` bị từ chối (quiz vừa thành chỉ thi) thì `setup`.
  let wanted: LearnerContentMode = initial;
  if (firstData && offlineCopyCachedAt(firstData) === null) {
    wanted = quizPolicy(firstData.settings, { canEdit }).contentMode;
  } else if (!firstData && initial === 'practice' && isModeRefused(first.error)) {
    wanted = 'setup';
  }
  const second = useLearnerQuiz(itemId, wanted, offline, { enabled: wanted !== initial });
  const query = wanted === initial ? first : second;
  const data = query.data;
  const online = data !== undefined && offlineCopyCachedAt(data) === null;

  useEffect(() => {
    if (online) writeModeHint(quizStorage(), itemId, wanted);
  }, [online, itemId, wanted]);

  return { query, data, canEdit };
}

/** Trình làm quiz của người học (/s/:space/:item, mục loại quiz). Tải lười từ ItemPage. */
export default function QuizPage({ offline, modes, ...props }: QuizPageEntryProps) {
  const [params] = useSearchParams();
  const { query, data, canEdit } = useContentModeQuiz(props.itemId, offline, modes);
  const account = useAccountIdentity();
  const cachedAt = offlineCopyCachedAt(data);

  if (query.isPending && data === undefined) return <PageSkeleton variant="detail" />;
  // Tải lại nền lỗi (mất mạng) mà đã có dữ liệu: giữ bài đang làm, không thay bằng màn lỗi.
  if (data === undefined) {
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
  if (data.paper || data.has_paper) {
    return (
      <>
        {cachedAt !== null && <OfflineCopyBanner cachedAt={cachedAt} />}
        <Suspense fallback={<PageSkeleton variant="detail" />}>
          <PaperExamPage
            key={`${props.itemId}:${account?.userId ?? 'guest'}`}
            quiz={data}
            account={account}
            canEdit={canEdit}
            {...props}
          />
        </Suspense>
      </>
    );
  }
  if (data.questions.length === 0) {
    if (params.get('view') === 'history') {
      return (
        <Suspense fallback={<PageSkeleton variant="detail" />}>
          <PastExamPage itemId={props.itemId} title={props.title} session={null} />
        </Suspense>
      );
    }
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <h1 className="text-2xl font-semibold">{props.title}</h1>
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
        quiz={data}
        account={account}
        serverExam
        canEdit={canEdit}
        {...props}
      />
    </>
  );
}
