import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useSyncExternalStore } from 'react';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import { ApiError } from '../../api/errors';
import { newExamSecret } from '../../api/exams';
import { setRevealCacheForTesting } from '../../api/offline';
import { ToastProvider } from '../../components/ui';
import {
  answer,
  buildSession,
  createMemoryStorage,
  finish,
  goto,
  next as nextQuestion,
  PROGRESS_KEY,
  saveSession,
  select,
  sessionKey,
  type Session,
} from './engine';
import { config, q } from './engine/testing';
import {
  createFakeExamServer,
  forbiddenError,
  NETWORK_ERROR,
  rpcError,
  setupSheet,
  type FakeExamServer,
} from './exam/testing';
import { markOfflineCopy } from '../../lib/offline/copies';
import { createRevealStore } from '../../lib/offline/revealStore';
import { memoryStore } from '../../lib/offline/store';
import { MODE_HINT_KEY } from './contentMode';
import QuizPage, { QuizPlayer } from './QuizPage';
import { DEFAULT_QUIZ_SETTINGS, type QuizData, type QuizMode } from './types';

const ITEM = 'item-1';

const quiz: QuizData = {
  item_id: ITEM,
  language: 'vi',
  settings: DEFAULT_QUIZ_SETTINGS,
  question_count: 4,
  updated_at: '2026-01-01T00:00:00Z',
  sections: [
    { id: 's1', key: 'c1', title: 'Chương 1', description: null, sort_order: 0 },
    { id: 's2', key: 'c2', title: 'Chương 2', description: null, sort_order: 1 },
  ],
  questions: [
    q({
      id: 'q1',
      section_id: 's1',
      number: 1,
      stem_md: 'Vật chất là gì?',
      options: [
        { id: 'a', md: 'Phạm trù triết học' },
        { id: 'b', md: 'Một đồ vật' },
        { id: 'c', md: 'Năng lượng' },
        { id: 'd', md: 'Ý niệm' },
      ],
      answer: 'a',
      explanation_md: 'Theo định nghĩa của Lênin.',
    }),
    q({
      id: 'q2',
      section_id: 's1',
      number: 2,
      stem_md: 'Ý thức là gì?',
      options: [
        { id: 'a', md: 'Một đồ vật' },
        { id: 'b', md: 'Sự phản ánh thế giới' },
      ],
      answer: 'b',
      explanation_md: 'Ý thức phản ánh hiện thực khách quan.',
    }),
    q({
      id: 'q3',
      section_id: 's2',
      number: 1,
      type: 'multiple',
      stem_md: 'Chọn các hình thái ý thức xã hội',
      options: [
        { id: 'a', md: 'Đạo đức' },
        { id: 'b', md: 'Máy móc' },
        { id: 'c', md: 'Pháp quyền' },
      ],
      answer: ['a', 'c'],
    }),
    q({
      id: 'q4',
      section_id: 's2',
      number: 2,
      type: 'true_false',
      stem_md: 'Thực tiễn là tiêu chuẩn của chân lý',
      options: [
        { id: 'a', md: 'Đúng' },
        { id: 'b', md: 'Sai' },
      ],
      answer: 'a',
    }),
  ],
};

let quizState: { data?: QuizData; isPending: boolean; isError: boolean; error: unknown } = {
  data: quiz,
  isPending: false,
  isError: false,
  error: null,
};

// Kho nhỏ để test đổi dữ liệu quiz giữa chừng (tải lại sau khi người soạn sửa).
const quizListeners = new Set<() => void>();
function setQuizState(next: typeof quizState) {
  quizState = next;
  for (const l of quizListeners) l();
}

/** Chế độ get_quiz_content trang đã xin (practice / setup). */
const requestedModes = new Set<string>();
const contentCache = new WeakMap<QuizData, Record<string, unknown>>();

/** Bản server trả theo chế độ: `setup` không có đề (D-74); quiz kín từ chối `practice`. */
function contentFor(state: typeof quizState, mode: 'practice' | 'setup') {
  const data = state.data;
  if (!data) return state;
  if (mode === 'practice' && !data.settings.modes.includes('practice')) {
    return {
      data: undefined,
      isPending: false,
      isError: true,
      error: new ApiError('forbidden', undefined, { detail: 'mode_not_allowed:practice' }),
    };
  }
  let cached = contentCache.get(data);
  if (!cached) {
    cached = {};
    contentCache.set(data, cached);
  }
  cached[mode] ??=
    mode === 'practice'
      ? { ...data, answers_included: true, assets: [], paper: null }
      : setupSheet(data);
  return { ...state, data: cached[mode] };
}

vi.mock('../../api/quizzes', () => ({
  useLearnerQuiz: (
    _itemId: string,
    mode: 'practice' | 'setup',
    _offline: unknown,
    opts: { enabled?: boolean } = {},
  ) => {
    const state = useSyncExternalStore(
      (cb) => {
        quizListeners.add(cb);
        return () => quizListeners.delete(cb);
      },
      () => quizState,
    );
    const base = { isFetching: false, refetch: vi.fn<() => void>() };
    if (opts.enabled === false)
      return { ...base, data: undefined, isPending: true, isError: false, error: null };
    requestedModes.add(mode);
    return { ...base, ...contentFor(state, mode) };
  },
}));

// Server chấm thi giả (023): client Supabase giả chỉ trả lời các RPC thi.
const fake = vi.hoisted(() => ({
  exam: null as FakeExamServer | null,
  rpcCalls: [] as { fn: string; args: Record<string, unknown> }[],
}));
vi.mock('../../api/client', () => ({
  db: () => ({
    rpc: async (fn: string, args: Record<string, unknown>) => {
      fake.rpcCalls.push({ fn, args });
      const r = (await fake.exam?.handle(fn, args)) ?? {
        data: null,
        error: { code: 'P0001', message: 'not_found' },
      };
      return { data: r.data ?? null, error: r.error ?? null };
    },
  }),
}));

function examServer(): FakeExamServer {
  return fake.exam!;
}

function rpcNames(): string[] {
  return fake.rpcCalls.map((c) => c.fn);
}

/** Bài thi đã nộp, chờ chấm trên máy chủ (vd. mở lại trang khi còn bài chưa chấm). */
function pendingExam(s: Session): Session {
  return { ...s, exam: { status: 'pending', secret: newExamSecret() } };
}

function withSettings(settings: Partial<QuizData['settings']>): QuizData {
  return { ...quiz, settings: { ...DEFAULT_QUIZ_SETTINGS, ...settings } };
}

function setBrowserOnline(online: boolean) {
  Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => online });
}

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.search}</output>;
}

function renderQuiz(search = '', modes?: QuizMode[] | null) {
  const router = createMemoryRouter(
    [
      {
        path: '/s/:spaceSlug/:itemSlug',
        element: (
          <>
            <QuizPage
              itemId={ITEM}
              title="Triết học"
              summary={null}
              isDraft={false}
              backHref="/s/triet"
              modes={modes}
            />
            <LocationProbe />
          </>
        ),
      },
    ],
    { initialEntries: [`/s/triet/quiz${search}`] },
  );
  return render(
    <QueryClientProvider client={queryClient()}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

function queryClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
}

function urlParams(): URLSearchParams {
  return new URLSearchParams(screen.getByTestId('location').textContent ?? '');
}

function seedPrefs(extra: Record<string, unknown> = {}) {
  localStorage.setItem(
    PROGRESS_KEY,
    JSON.stringify({
      version: 1,
      wrong: {},
      prefs: {
        mode: 'practice',
        count: null,
        timeMin: null,
        shuffleQuestions: false,
        shuffleOptions: false,
      },
      ...extra,
    }),
  );
}

function seedSession(s: Session) {
  saveSession(localStorage, s);
}

beforeEach(() => {
  localStorage.clear();
  quizState = { data: quiz, isPending: false, isError: false, error: null };
  requestedModes.clear();
  fake.rpcCalls = [];
  fake.exam = createFakeExamServer(() => quizState.data ?? quiz);
  setRevealCacheForTesting(createRevealStore(memoryStore()));
});

afterEach(() => {
  vi.useRealTimers();
  setRevealCacheForTesting(null);
  setBrowserOnline(true);
});

describe('QuizPage', () => {
  it('thiết lập → luyện tập: chọn là biết đúng / sai, có giải thích', async () => {
    const user = userEvent.setup();
    seedPrefs();
    renderQuiz();

    expect(screen.getByRole('heading', { name: 'Triết học' })).toBeInTheDocument();
    expect(screen.getByText('câu sẽ được làm').parentElement).toHaveTextContent(
      '4 câu sẽ được làm',
    );
    await user.click(screen.getByRole('button', { name: /Bắt đầu/ }));

    expect(urlParams().get('view')).toBe('play');
    expect(screen.getByText('Câu 1/4')).toBeInTheDocument();
    expect(screen.getByText('Vật chất là gì?')).toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: /Phạm trù triết học/ }));
    expect(screen.getByTestId('quiz-feedback-live')).toHaveTextContent('Chính xác');
    expect(screen.getByText('Theo định nghĩa của Lênin.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Câu tiếp/ }));
    expect(screen.getByText('Câu 2/4')).toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: /Một đồ vật/ }));
    expect(screen.getByTestId('quiz-feedback-live')).toHaveTextContent('Chưa đúng. Đáp án đúng: B');
    expect(screen.getByText('Ý thức phản ánh hiện thực khách quan.')).toBeInTheDocument();

    // Phiên được lưu sau mỗi thao tác
    const saved = JSON.parse(localStorage.getItem(sessionKey(ITEM)) ?? '{}') as {
      session: Session;
    };
    expect(saved.session.answers).toEqual({ q1: 'a', q2: 'a' });
  });

  it('câu nhiều đáp án: bật / tắt rồi bấm Kiểm tra; phím số chọn phương án', async () => {
    const user = userEvent.setup();
    seedSession(
      buildSession(quiz, config({ sectionIds: ['s2'] }), 1, Date.now()), // q3, q4
    );
    renderQuiz('?view=play');

    expect(screen.getByText('Chọn tất cả phương án đúng.')).toBeInTheDocument();
    await user.keyboard('1');
    await user.keyboard('3');
    expect(screen.getByRole('checkbox', { name: /Đạo đức/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await user.click(screen.getByRole('button', { name: /Kiểm tra/ }));
    expect(screen.getByTestId('quiz-feedback-live')).toHaveTextContent('Chính xác');
  });

  it('thi thử hết giờ thì tự nộp (đồng hồ giả), chấm trên máy chủ', async () => {
    vi.useFakeTimers();
    let s = buildSession(quiz, config({ mode: 'exam', timeLimitSec: 60 }), 1, Date.now());
    s = select(s, quiz.questions[0]!, 'a');
    seedSession(s);
    renderQuiz('?view=play');

    expect(screen.getByTestId('quiz-timer')).toHaveTextContent('01:00');
    // Thi thử: chọn rồi không lộ đúng / sai
    expect(screen.queryByText('Chính xác')).not.toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(61_000);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });

    expect(screen.getByRole('heading', { name: 'Kết quả' })).toBeInTheDocument();
    expect(screen.getByText('Hết giờ, đã tự nộp')).toBeInTheDocument();
    expect(urlParams().get('view')).toBe('result');
    expect(screen.getByText('Bạn trả lời đúng 1/4 câu.')).toBeInTheDocument();
    expect(rpcNames()).toContain('submit_exam');
  });

  it('mở lại hỏi tiếp tục phiên dở; "Làm từ đầu" xoá phiên', async () => {
    const user = userEvent.setup();
    let s = buildSession(quiz, config(), 1, Date.now());
    s = select(s, quiz.questions[0]!, 'a');
    seedSession(s);
    renderQuiz();

    expect(screen.getByRole('heading', { name: 'Tiếp tục phiên dở?' })).toBeInTheDocument();
    expect(screen.getByText(/đã làm 1\/4 câu/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }));
    expect(urlParams().get('view')).toBe('play');
    expect(screen.getByTestId('quiz-feedback-live')).toHaveTextContent('Chính xác');

    await user.click(screen.getByRole('button', { name: 'Thoát' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Thoát' }));
    expect(urlParams().get('view')).toBe('setup');

    await user.click(screen.getByRole('button', { name: 'Làm từ đầu' }));
    expect(screen.queryByRole('heading', { name: 'Tiếp tục phiên dở?' })).not.toBeInTheDocument();
    expect(localStorage.getItem(sessionKey(ITEM))).toBeNull();
  });

  it('?view=play không có phiên thì về màn Thiết lập', async () => {
    renderQuiz('?view=play');
    expect(screen.getByRole('button', { name: /Bắt đầu/ })).toBeInTheDocument();
    await waitFor(() => expect(urlParams().get('view')).toBe('setup'));
  });

  it('công tắc bật: nộp bài chấm trên máy chủ, cập nhật câu sai; xem lại có lọc trên URL', async () => {
    const user = userEvent.setup();
    quizState = { ...quizState, data: withSettings({ showExplanationInExam: true }) };
    let s = buildSession(quiz, config({ mode: 'exam' }), 1, Date.now());
    s = answer(s, 'q1', 'a'); // đúng
    s = answer(s, 'q2', 'a'); // sai
    seedSession(s);
    renderQuiz('?view=play');

    await user.click(screen.getAllByRole('button', { name: /Nộp bài/ })[0]!);
    const dialog = screen.getByRole('dialog');
    expect(
      within(dialog).getByText('Còn 2 câu chưa làm, sẽ tính là bỏ trống.'),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Nộp bài' }));

    expect(await screen.findByRole('heading', { name: 'Kết quả' })).toBeInTheDocument();
    expect(screen.getByText('Bạn trả lời đúng 1/4 câu.')).toBeInTheDocument();
    expect(screen.queryByTestId('quiz-result-no-detail')).not.toBeInTheDocument();
    // Khách: kết quả chỉ giữ 12 giờ (server xoá phiên khách), mời đăng nhập.
    expect(screen.getByTestId('exam-guest-retention')).toHaveTextContent(
      'Kết quả của khách chỉ được giữ 12 giờ. Đăng nhập để lưu lâu dài.',
    );
    const progress = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? '{}') as {
      wrong: Record<string, string[]>;
    };
    expect(progress.wrong[ITEM]).toEqual(['q2']);
    // Khách: bài gửi kèm bí mật, không bao giờ gửi submit_attempt cho bài thi.
    const submit = examServer().calls.find((c) => c.fn === 'submit_exam')!;
    expect((submit.args.p_payload as { secret?: string }).secret).toMatch(/^[0-9a-f]{64}$/);
    expect(rpcNames()).not.toContain('submit_attempt');

    // L16: có câu sai thì mở thẳng bộ lọc "Sai"
    await user.click(screen.getByRole('button', { name: /Xem lại đáp án/ }));
    expect(urlParams().get('view')).toBe('review');
    expect(urlParams().get('filter')).toBe('wrong');
    expect(screen.getByRole('button', { name: /^Sai/ })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('Ý thức là gì?')).toBeInTheDocument();
    expect(screen.queryByText('Vật chất là gì?')).not.toBeInTheDocument();
    expect(screen.getByText('Bạn chọn, chưa đúng')).toBeInTheDocument();
    // Công tắc bật: có đúng / sai, đáp án và giải thích.
    expect(screen.getByText('Ý thức phản ánh hiện thực khách quan.')).toBeInTheDocument();
    expect(screen.queryByTestId('quiz-explanations-hidden')).not.toBeInTheDocument();
    expect(screen.getByTestId('exam-guest-retention')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Tất cả/ }));
    expect(urlParams().get('filter')).toBeNull();
    expect(screen.getAllByRole('listitem').filter((li) => li.closest('ol'))).toHaveLength(4);
    expect(screen.getByText('Theo định nghĩa của Lênin.')).toBeInTheDocument();
  });

  it('công tắc tắt: chỉ điểm và lựa chọn của mình, không đúng / sai, không làm lại câu sai', async () => {
    const user = userEvent.setup();
    let s = buildSession(quiz, config({ mode: 'exam' }), 1, Date.now());
    s = answer(s, 'q1', 'a'); // đúng
    s = answer(s, 'q2', 'a'); // sai
    seedSession(s);
    renderQuiz('?view=play');

    await user.click(screen.getAllByRole('button', { name: /Nộp bài/ })[0]!);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Nộp bài' }));

    expect(await screen.findByRole('heading', { name: 'Kết quả' })).toBeInTheDocument();
    expect(screen.getByText('Bạn trả lời đúng 1/4 câu.')).toBeInTheDocument();
    expect(screen.getByTestId('quiz-result-no-detail')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Làm lại câu sai/ })).not.toBeInTheDocument();
    // Không biết câu nào sai thì không ghi câu sai.
    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull();

    await user.click(screen.getByRole('button', { name: /Xem lại/ }));
    expect(urlParams().get('view')).toBe('review');
    expect(screen.getByTestId('quiz-explanations-hidden')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Sai/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Đúng/ })).not.toBeInTheDocument();
    expect(screen.getAllByText('Bạn chọn').length).toBe(2);
    expect(screen.queryByText('Bạn chọn, chưa đúng')).not.toBeInTheDocument();
    expect(screen.queryByText('Theo định nghĩa của Lênin.')).not.toBeInTheDocument();
    expect(screen.queryByText('Ý thức phản ánh hiện thực khách quan.')).not.toBeInTheDocument();
  });

  it('L16: không sai mà có bỏ trống → mở bộ lọc "Bỏ trống"; đúng hết → "Tất cả"', async () => {
    const user = userEvent.setup();
    quizState = { ...quizState, data: withSettings({ showExplanationInExam: true }) };
    let s = buildSession(quiz, config({ mode: 'exam', sectionIds: ['s1'] }), 1, Date.now());
    s = finish(answer(s, 'q1', 'a'), Date.now()); // q1 đúng, q2 bỏ trống
    seedSession(pendingExam(s));
    const { unmount } = renderQuiz('?view=result');
    await user.click(await screen.findByRole('button', { name: /Xem lại đáp án/ }));
    expect(urlParams().get('filter')).toBe('blank');
    expect(screen.getByRole('button', { name: /^Bỏ trống/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    unmount();

    s = buildSession(quiz, config({ mode: 'exam', sectionIds: ['s1'] }), 1, Date.now());
    s = finish(answer(answer(s, 'q1', 'a'), 'q2', 'b'), Date.now());
    seedSession(pendingExam(s));
    renderQuiz('?view=result');
    await user.click(await screen.findByRole('button', { name: /Xem lại đáp án/ }));
    expect(urlParams().get('view')).toBe('review');
    expect(urlParams().get('filter')).toBeNull();
    expect(screen.getByRole('button', { name: /^Tất cả/ })).toHaveAttribute('aria-pressed', 'true');
  });

  it('màn kết quả: Làm lại câu sai tạo phiên mới chỉ gồm câu sai + bỏ trống', async () => {
    const user = userEvent.setup();
    let s = buildSession(quiz, config(), 1, Date.now());
    s = answer(s, 'q1', 'a');
    s = answer(s, 'q2', 'a');
    s = finish(s, Date.now());
    seedSession(s);
    renderQuiz('?view=result');

    await user.click(screen.getByRole('button', { name: 'Làm lại câu sai (3)' }));
    await waitFor(() => expect(urlParams().get('view')).toBe('play'));
    expect(screen.getByText('Câu 1/3')).toBeInTheDocument();
    expect(screen.getByText('Ý thức là gì?')).toBeInTheDocument();
  });

  it('luyện tập: bấm phương án rồi Enter sang câu tiếp; F đánh dấu', async () => {
    const user = userEvent.setup();
    seedSession(buildSession(quiz, config(), 1, Date.now()));
    renderQuiz('?view=play');

    await user.click(screen.getByRole('radio', { name: /Năng lượng/ }));
    expect(screen.getByTestId('quiz-feedback-live')).toHaveTextContent('Chưa đúng. Đáp án đúng: A');
    await user.keyboard('{Enter}');
    expect(screen.getByText('Câu 2/4')).toBeInTheDocument();
    await user.keyboard('f');
    expect(screen.getByRole('button', { name: 'Bỏ đánh dấu' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    await user.keyboard('{ArrowLeft}');
    expect(screen.getByText('Câu 1/4')).toBeInTheDocument();
  });

  it('URL ?view=review&filter=blank mở đúng bộ lọc', () => {
    let s = buildSession(quiz, config(), 1, Date.now());
    s = answer(s, 'q1', 'a');
    s = finish(s, Date.now());
    seedSession(s);
    renderQuiz('?view=review&filter=blank');
    expect(screen.getByRole('button', { name: /^Bỏ trống/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.queryByText('Vật chất là gì?')).not.toBeInTheDocument();
    expect(screen.getByText('Ý thức là gì?')).toBeInTheDocument();
  });

  it('kho đáp án tìm không dấu và tô sáng từ khớp', async () => {
    const user = userEvent.setup();
    quizState = { ...quizState, data: withSettings({ modes: ['practice'] }) };
    renderQuiz('?view=bank');
    expect(screen.getByText('4 câu')).toBeInTheDocument();

    await user.type(screen.getByRole('searchbox', { name: 'Tìm câu hỏi' }), 'vat chat');
    expect(await screen.findByText('1 câu khớp')).toBeInTheDocument();
    const mark = screen.getByText('Vật chất', { selector: 'mark' });
    expect(mark).toBeInTheDocument();
    expect(screen.queryByText('Ý thức là gì?')).not.toBeInTheDocument();
    await waitFor(() => expect(urlParams().get('q')).toBe('vat chat'));

    await user.click(screen.getByRole('button', { name: 'Thẻ' }));
    expect(urlParams().get('display')).toBe('cards');
    expect(screen.queryByText('Phạm trù triết học')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Xem đáp án' }));
    expect(screen.getByText('Phạm trù triết học')).toBeInTheDocument();
  });

  it('Ctrl K ở màn Thiết lập mở kho đáp án và focus ô tìm', async () => {
    const user = userEvent.setup();
    renderQuiz();
    await user.keyboard('{Control>}k{/Control}');
    expect(urlParams().get('view')).toBe('bank');
    expect(screen.getByRole('searchbox', { name: 'Tìm câu hỏi' })).toHaveFocus();
  });

  it('làm lại câu sai đã lưu; xoá toàn bộ dữ liệu của khách', async () => {
    const user = userEvent.setup();
    seedPrefs({ wrong: { [ITEM]: ['q2', 'q4', 'deleted-question'] } });
    seedSession(buildSession(quiz, config(), 1, Date.now()));
    // Khoá khác của app (mục mở gần đây): "Xoá toàn bộ" không xoá nên dung lượng cũng không tính
    localStorage.setItem('sv:recent:v1', JSON.stringify([{ id: 'x', title: 'Một mục' }]));
    renderQuiz();

    expect(screen.getByRole('button', { name: 'Làm lại 2 câu sai' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Dữ liệu của tôi' }));
    expect(screen.getByText('Quiz này: 2 câu từng làm sai.')).toBeInTheDocument();
    expect(screen.getByTestId('quiz-data-bytes').textContent).not.toBe('0 B');
    await user.click(screen.getByRole('button', { name: 'Xoá toàn bộ dữ liệu' }));
    const confirm = screen.getByRole('dialog', { name: 'Xoá toàn bộ dữ liệu làm bài?' });
    await user.click(within(confirm).getByRole('button', { name: 'Xoá hết' }));

    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull();
    expect(localStorage.getItem(sessionKey(ITEM))).toBeNull();
    expect(localStorage.getItem('sv:recent:v1')).not.toBeNull();
    expect(screen.getByTestId('quiz-data-bytes')).toHaveTextContent('0 B');
    expect(screen.getByText('Quiz này chưa có câu sai nào được lưu.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Làm lại 2 câu sai/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Tiếp tục phiên dở?' })).not.toBeInTheDocument();
  });

  it('nhập sao lưu sai định dạng thì báo lỗi', async () => {
    const user = userEvent.setup();
    renderQuiz();
    await user.click(screen.getByRole('button', { name: 'Dữ liệu của tôi' }));
    const input = screen.getByLabelText('Nhập file', { selector: 'input' });
    const file = new File(['{"hello": 1}'], 'backup.json', { type: 'application/json' });
    fireEvent.change(input, { target: { files: [file] } });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'File không phải bản sao lưu tiến độ của StudyVault.',
    );
  });

  it('quiz không có câu → trạng thái rỗng; không xem được → thông báo', () => {
    quizState = { data: { ...quiz, questions: [] }, isPending: false, isError: false, error: null };
    const { unmount } = renderQuiz();
    expect(screen.getByText('Quiz chưa có câu hỏi')).toBeInTheDocument();
    unmount();
  });
  it('Enter trên phương án chưa chọn (dùng bàn phím) là chọn nó, không bỏ qua câu', async () => {
    const user = userEvent.setup();
    seedSession(buildSession(quiz, config(), 1, Date.now()));
    renderQuiz('?view=play');

    const option = screen.getByRole('radio', { name: /Năng lượng/ });
    option.focus();
    await user.keyboard('{Enter}');
    expect(screen.getByText('Câu 1/4')).toBeInTheDocument();
    expect(screen.getByTestId('quiz-feedback-live')).toHaveTextContent('Chưa đúng. Đáp án đúng: A');
    // Câu đã chấm: phương án báo khoá
    expect(screen.getByRole('radio', { name: /Năng lượng/ })).toHaveAttribute(
      'aria-disabled',
      'true',
    );
    // Enter lần nữa (focus vẫn trên phương án) mới sang câu tiếp
    await user.keyboard('{Enter}');
    expect(screen.getByText('Câu 2/4')).toBeInTheDocument();
  });

  it('mở danh sách câu (bottom sheet) thì focus vào ô câu đang làm', async () => {
    // Màn hẹp: không media query nào khớp (lưới câu mở bằng hộp thoại, không phải cột phải)
    const original = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    })) as typeof window.matchMedia;
    onTestFinished(() => {
      window.matchMedia = original;
    });
    const user = userEvent.setup();
    seedSession(goto(buildSession(quiz, config(), 1, Date.now()), 2));
    renderQuiz('?view=play');

    expect(screen.getByText('Câu 3/4')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Danh sách câu' }));
    const dialog = screen.getByRole('dialog');
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: /^Câu 3,/ }));
  });

  it('tải lại nền bị lỗi mà đã có dữ liệu thì vẫn giữ bài đang làm', () => {
    seedSession(buildSession(quiz, config(), 1, Date.now()));
    quizState = { data: quiz, isPending: false, isError: true, error: new Error('offline') };
    renderQuiz('?view=play');
    expect(screen.getByText('Vật chất là gì?')).toBeInTheDocument();
  });

  it('không xem được quiz (not_found) → thông báo', () => {
    quizState = {
      data: undefined,
      isPending: false,
      isError: true,
      error: new ApiError('not_found'),
    };
    renderQuiz();
    expect(screen.getByText('Không mở được quiz')).toBeInTheDocument();
  });

  it('quiz bị sửa trong lúc làm (xoá câu đang đứng) thì đối chiếu lại phiên', () => {
    seedSession(goto(buildSession(quiz, config(), 1, Date.now()), 1)); // đang ở q2
    renderQuiz('?view=play');
    expect(screen.getByText('Ý thức là gì?')).toBeInTheDocument();

    act(() => {
      setQuizState({
        data: { ...quiz, questions: quiz.questions.filter((x) => x.id !== 'q2') },
        isPending: false,
        isError: false,
        error: null,
      });
    });
    expect(screen.getByText('Câu 2/3')).toBeInTheDocument();
    expect(screen.getByText('Chọn các hình thái ý thức xã hội')).toBeInTheDocument();
    const saved = JSON.parse(localStorage.getItem(sessionKey(ITEM)) ?? '{}') as {
      session: Session;
    };
    expect(saved.session.questionOrder).toEqual(['q1', 'q3', 'q4']);
  });
  it('đặt lại tuỳ chọn thì màn Thiết lập về mặc định của quiz ngay', async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      PROGRESS_KEY,
      JSON.stringify({
        version: 1,
        wrong: {},
        prefs: {
          mode: 'exam',
          count: 20,
          timeMin: 30,
          shuffleQuestions: false,
          shuffleOptions: false,
        },
      }),
    );
    renderQuiz();
    expect(screen.getByRole('radio', { name: /Thi thử/ })).toHaveAttribute('aria-checked', 'true');

    await user.click(screen.getByRole('button', { name: 'Dữ liệu của tôi' }));
    await user.click(screen.getByRole('button', { name: 'Đặt lại tuỳ chọn' }));
    const confirm = screen.getByRole('dialog', { name: 'Đặt lại tuỳ chọn?' });
    await user.click(within(confirm).getByRole('button', { name: 'Đặt lại tuỳ chọn' }));

    expect(screen.getByRole('radio', { name: /Luyện tập/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('switch', { name: 'Trộn thứ tự câu hỏi' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });
  it('giữ phím → ở luyện tập không chốt hàng loạt câu', () => {
    seedSession(buildSession(quiz, config(), 1, Date.now()));
    renderQuiz('?view=play');
    fireEvent.keyDown(document.body, { key: 'ArrowRight' });
    fireEvent.keyDown(document.body, { key: 'ArrowRight', repeat: true });
    fireEvent.keyDown(document.body, { key: 'ArrowRight', repeat: true });
    expect(screen.getByText('Câu 2/4')).toBeInTheDocument();
  });
  it('L22: luyện tập ghi câu sai / bỏ câu đúng ngay khi chấm, chưa cần nộp bài', async () => {
    const user = userEvent.setup();
    seedPrefs({ wrong: { [ITEM]: ['q1'] } });
    seedSession(buildSession(quiz, config(), 1, Date.now()));
    renderQuiz('?view=play');
    const savedWrong = () =>
      (
        JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? '{}') as {
          wrong: Record<string, string[]>;
        }
      ).wrong[ITEM];

    await user.click(screen.getByRole('radio', { name: /Phạm trù triết học/ })); // q1 đúng
    expect(savedWrong()).toBeUndefined();
    await user.keyboard('{Enter}');
    await user.click(screen.getByRole('radio', { name: /Một đồ vật/ })); // q2 sai
    expect(savedWrong()).toEqual(['q2']);
    // Bỏ qua câu trống: không tính là sai
    await user.click(screen.getByRole('button', { name: /Câu tiếp/ }));
    await user.click(screen.getByRole('button', { name: /Bỏ qua/ }));
    expect(savedWrong()).toEqual(['q2']);
    expect(urlParams().get('view')).toBe('play');
  });

  it('L22: xem trước (kho trong bộ nhớ) không ghi vào tiến độ thật', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage();
    saveSession(storage, buildSession(quiz, config(), 1, Date.now()));
    const router = createMemoryRouter(
      [
        {
          path: '/',
          element: (
            <QuizPlayer
              quiz={quiz}
              itemId={ITEM}
              title="Xem trước"
              summary={null}
              isDraft
              backHref="/"
              storage={storage}
            />
          ),
        },
      ],
      { initialEntries: ['/?view=play'] },
    );
    render(
      <QueryClientProvider client={queryClient()}>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </QueryClientProvider>,
    );
    await user.click(screen.getByRole('radio', { name: /Năng lượng/ })); // q1 sai
    expect(localStorage.getItem(PROGRESS_KEY)).toBeNull();
    expect(localStorage.getItem(sessionKey(ITEM))).toBeNull();
    const memory = JSON.parse(storage.getItem(PROGRESS_KEY) ?? '{}') as {
      wrong: Record<string, string[]>;
    };
    expect(memory.wrong[ITEM]).toEqual(['q1']);
  });

  it('L5: khoảng số câu chỉ hiện khi đúng một phần, đổi phần thì xoá khoảng', async () => {
    const user = userEvent.setup();
    seedPrefs();
    renderQuiz();
    const planned = () => screen.getByText('câu sẽ được làm').parentElement;

    // Tất cả phần: số câu đánh lại mỗi phần nên không cho lọc khoảng
    expect(screen.queryByRole('spinbutton', { name: 'Từ câu' })).not.toBeInTheDocument();
    expect(screen.getByText(/Chọn đúng một phần để lọc/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /^Chương 1/ }));
    await user.type(screen.getByRole('spinbutton', { name: 'Từ câu' }), '2');
    expect(planned()).toHaveTextContent('1 câu sẽ được làm');
    expect(screen.getByText('Để trống để lấy hết. Phần này có câu 1–2.')).toBeInTheDocument();

    // Chọn thêm Chương 2 = tất cả: khoảng bỏ, đủ 4 câu (không phải câu 2 của mỗi phần)
    await user.click(screen.getByRole('button', { name: /^Chương 2/ }));
    expect(screen.queryByRole('spinbutton', { name: 'Từ câu' })).not.toBeInTheDocument();
    expect(planned()).toHaveTextContent('4 câu sẽ được làm');

    await user.click(screen.getByRole('button', { name: /^Chương 2/ }));
    expect(screen.getByRole('spinbutton', { name: 'Từ câu' })).toHaveValue(null);
    expect(planned()).toHaveTextContent('2 câu sẽ được làm');
  });

  it('L10: câu cuối chỉ còn một nút nộp bài ở thanh dưới', () => {
    let s = buildSession(quiz, config({ mode: 'exam' }), 1, Date.now());
    s = goto(s, 3);
    seedSession(s);
    renderQuiz('?view=play');
    expect(screen.getByText('Câu 4/4')).toBeInTheDocument();
    // Thanh trên (từ 640px) + nút chính; không còn nút nộp phụ của màn hẹp
    expect(screen.getAllByRole('button', { name: /Nộp bài/ })).toHaveLength(2);
  });

  it('L10: luyện tập câu cuối đã chấm: nút chính là Kết thúc, không kèm nút kết thúc phụ', () => {
    let s = buildSession(quiz, config(), 1, Date.now());
    s = nextQuestion(nextQuestion(nextQuestion(s))); // bỏ qua q1–q3, đang ở q4
    s = select(s, quiz.questions[3]!, 'a');
    seedSession(s);
    renderQuiz('?view=play');
    expect(screen.getByText('Câu 4/4')).toBeInTheDocument();
    // Thanh trên (từ 640px) + nút chính, cùng tên "Kết thúc" như trang cũ; không còn nút phụ
    expect(screen.getAllByRole('button', { name: /Kết thúc/ })).toHaveLength(2);
    expect(screen.queryByRole('button', { name: /Nộp bài/ })).not.toBeInTheDocument();
  });

  it('L19: gõ số rồi Enter ngay thì tới đúng câu; số có ở nhiều phần thì Enter lần nữa sang phần sau', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    onTestFinished(() => scrollTo.mockRestore());
    renderQuiz('?view=bank');
    const input = screen.getByRole('searchbox', { name: 'Tìm câu hỏi' });

    act(() => {
      input.focus();
      fireEvent.change(input, { target: { value: '2' } });
      fireEvent.keyDown(input, { key: 'Enter' });
    });
    await waitFor(() => expect(document.activeElement?.id).toBe('bank-q-q2'));
    expect(scrollTo).toHaveBeenCalled();

    act(() => {
      input.focus();
      fireEvent.keyDown(input, { key: 'Enter' });
    });
    await waitFor(() => expect(document.activeElement?.id).toBe('bank-q-q4'));

    act(() => {
      input.focus();
      fireEvent.keyDown(input, { key: 'Enter' });
    });
    await waitFor(() => expect(document.activeElement?.id).toBe('bank-q-q2'));
  });

  it('L19: câu đích nằm ngoài đợt đã vẽ thì vẽ thêm rồi mới nhảy', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    onTestFinished(() => scrollTo.mockRestore());
    const questions = ['s1', 's2'].flatMap((sec) =>
      Array.from({ length: 40 }, (_, i) =>
        q({
          id: `${sec}-${i + 1}`,
          section_id: sec,
          number: i + 1,
          sort_order: i + 1,
          stem_md: `Sự kiện năm 1945 thứ ${i + 1}`,
        }),
      ),
    );
    quizState = {
      data: { ...quiz, questions, question_count: questions.length },
      isPending: false,
      isError: false,
      error: null,
    };
    renderQuiz('?view=bank');
    const input = screen.getByRole('searchbox', { name: 'Tìm câu hỏi' });

    act(() => {
      input.focus();
      fireEvent.change(input, { target: { value: '1' } });
      fireEvent.keyDown(input, { key: 'Enter' });
    });
    await waitFor(() => expect(document.activeElement?.id).toBe('bank-q-s1-1'));
    // Câu 1 của phần 2 đứng thứ 41 trong danh sách lọc (đợt đầu chỉ vẽ 30)
    expect(document.getElementById('bank-q-s2-1')).toBeNull();
    act(() => {
      input.focus();
      fireEvent.keyDown(input, { key: 'Enter' });
    });
    await waitFor(() => expect(document.activeElement?.id).toBe('bank-q-s2-1'));
  });
});

describe('showExplanationInExam', () => {
  function finishedSession(mode: 'practice' | 'exam', sectionIds: string[] = []) {
    let s = buildSession(quiz, config({ mode, sectionIds }), 1, Date.now());
    s = answer(s, 'q1', 'b'); // sai (nếu có trong phiên)
    s = finish(s, Date.now());
    return mode === 'exam' ? pendingExam(s) : s;
  }

  it('tắt (mặc định): xem lại bài thi thử chỉ có lựa chọn của mình, có dòng báo', async () => {
    const user = userEvent.setup();
    seedSession(finishedSession('exam'));
    renderQuiz('?view=result');
    await user.click(await screen.findByRole('button', { name: /Xem lại/ }));
    expect(screen.getByText('Vật chất là gì?')).toBeInTheDocument();
    expect(screen.getAllByText('Bạn chọn').length).toBeGreaterThan(0);
    expect(screen.queryByText('Theo định nghĩa của Lênin.')).not.toBeInTheDocument();
    expect(screen.queryByText('Ý thức phản ánh hiện thực khách quan.')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Giải thích' })).not.toBeInTheDocument();
    expect(screen.getByTestId('quiz-explanations-hidden')).toBeInTheDocument();
    // Dòng báo không chỉ đường sang Kho đáp án để vòng qua cài đặt.
    expect(screen.getByTestId('quiz-explanations-hidden')).not.toHaveTextContent(/Kho đáp án/);
    // Kết quả lưu kèm phiên không chứa đáp án.
    expect(localStorage.getItem(sessionKey(ITEM))).not.toContain('Lênin');
  });

  it('bật: xem lại hiện đáp án và giải thích của MỌI câu, kể cả câu bỏ trống', async () => {
    quizState = { ...quizState, data: withSettings({ showExplanationInExam: true }) };
    const user = userEvent.setup();
    seedSession(finishedSession('exam'));
    renderQuiz('?view=result');
    await user.click(await screen.findByRole('button', { name: /Xem lại/ }));
    expect(await screen.findByText('Theo định nghĩa của Lênin.')).toBeInTheDocument();
    // q2 bỏ trống vẫn có đáp án và giải thích.
    await user.click(screen.getByRole('button', { name: /^Bỏ trống/ }));
    expect(screen.getByText('Ý thức phản ánh hiện thực khách quan.')).toBeInTheDocument();
    expect(screen.queryByText('Theo định nghĩa của Lênin.')).not.toBeInTheDocument();
    expect(screen.queryByTestId('quiz-explanations-hidden')).not.toBeInTheDocument();
    // Đáp án / giải thích không nằm trong localStorage (chỉ trong kho IndexedDB).
    expect(localStorage.getItem(sessionKey(ITEM))).not.toContain('Lênin');
  });

  it('luyện tập: xem lại luôn hiện giải thích dù cài đặt tắt', () => {
    seedSession(finishedSession('practice'));
    renderQuiz('?view=review');
    expect(screen.getByText('Theo định nghĩa của Lênin.')).toBeInTheDocument();
    expect(screen.queryByTestId('quiz-explanations-hidden')).not.toBeInTheDocument();
  });

  it('luyện tập: giải thích hiện ngay sau khi chọn dù cài đặt tắt', async () => {
    const user = userEvent.setup();
    seedSession(buildSession(quiz, config({ sectionIds: ['s1'], shuffleQuestions: false }), 1));
    renderQuiz('?view=play');
    await user.click(screen.getByRole('radio', { name: /Phạm trù triết học/ }));
    expect(screen.getByText('Theo định nghĩa của Lênin.')).toBeInTheDocument();
  });

  it('thi thử đang làm: không hiện giải thích', async () => {
    const user = userEvent.setup();
    quizState = { ...quizState, data: withSettings({ showExplanationInExam: true }) };
    seedSession(
      buildSession(quiz, config({ mode: 'exam', sectionIds: ['s1'], shuffleQuestions: false }), 1),
    );
    renderQuiz('?view=play');
    await user.click(screen.getByRole('radio', { name: /Phạm trù triết học/ }));
    expect(screen.queryByText('Theo định nghĩa của Lênin.')).not.toBeInTheDocument();
  });
});

describe('Chấm thi trên máy chủ', () => {
  const EXAM_ONLY = { modes: ['exam' as const], examAccountsOnly: false };

  it('quiz chỉ thi: không bao giờ xin bản practice; chỉ có Thi thử, kèm lời nhắc cần mạng', () => {
    quizState = { ...quizState, data: withSettings(EXAM_ONLY) };
    renderQuiz();
    expect([...requestedModes]).toEqual(['setup']);
    expect(screen.queryByRole('radio', { name: /Luyện tập/ })).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Thi thử/ })).toBeChecked();
    expect(screen.getByTestId('exam-server-hint')).toHaveTextContent(
      'Đề chỉ hiện sau khi bấm Bắt đầu. Cần có mạng lúc bắt đầu và lúc nộp bài.',
    );
    // Quiz kín: không có làm lại câu sai / ôn tập.
    expect(screen.queryByRole('button', { name: /câu sai/ })).not.toBeInTheDocument();
  });

  it('quiz chỉ thi mặc định chỉ tài khoản: khách thấy lời báo, không bắt đầu được', () => {
    quizState = { ...quizState, data: withSettings({ modes: ['exam'] }) };
    renderQuiz();
    expect(screen.getByTestId('exam-accounts-only')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Bắt đầu/ })).toBeDisabled();
  });

  it('quiz cả hai chế độ, thi chỉ cho tài khoản: khách thấy thẻ Thi thử bị khoá kèm lý do', async () => {
    const user = userEvent.setup();
    quizState = {
      ...quizState,
      data: withSettings({ modes: ['practice', 'exam'], examAccountsOnly: true }),
    };
    renderQuiz();
    const exam = screen.getByRole('radio', { name: /Thi thử/ });
    expect(exam).toBeDisabled();
    expect(exam).toHaveAccessibleDescription(/Đăng nhập để làm bài thi/);
    await user.click(exam);
    expect(exam).not.toBeChecked();
    expect(screen.getByRole('radio', { name: /Luyện tập/ })).toBeChecked();
    expect(screen.getByRole('button', { name: /Bắt đầu/ })).toBeEnabled();
  });

  it('quiz chỉ luyện tập: không có Thi thử', () => {
    quizState = { ...quizState, data: withSettings({ modes: ['practice'] }) };
    renderQuiz();
    expect(screen.getByRole('radio', { name: /Luyện tập/ })).toBeInTheDocument();
    expect(screen.queryByRole('radio', { name: /Thi thử/ })).not.toBeInTheDocument();
    expect(screen.queryByTestId('exam-server-hint')).not.toBeInTheDocument();
  });

  it('bắt đầu khi có mạng gọi start_exam (bí mật của khách), nộp theo session_id', async () => {
    const user = userEvent.setup();
    quizState = { ...quizState, data: withSettings({ ...EXAM_ONLY, showExplanationInExam: true }) };
    seedPrefs({
      prefs: {
        mode: 'exam',
        count: null,
        timeMin: null,
        shuffleQuestions: false,
        shuffleOptions: false,
      },
    });
    renderQuiz();
    await user.click(screen.getByRole('button', { name: /Bắt đầu/ }));
    await waitFor(() => expect(urlParams().get('view')).toBe('play'));
    const start = examServer().calls.find((c) => c.fn === 'start_exam')!;
    const payload = start.args.p_payload as { secret: string; question_ids: string[] };
    expect(payload.secret).toMatch(/^[0-9a-f]{64}$/);
    expect(payload.question_ids).toHaveLength(4);
    // Phiếu thi: chọn không lộ đúng / sai.
    await user.click(screen.getByRole('radio', { name: /Phạm trù triết học/ }));
    expect(screen.queryByText('Chính xác')).not.toBeInTheDocument();

    await user.click(screen.getAllByRole('button', { name: /Nộp bài/ })[0]!);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Nộp bài' }));
    expect(await screen.findByRole('heading', { name: 'Kết quả' })).toBeInTheDocument();
    const submit = examServer().calls.find((c) => c.fn === 'submit_exam')!;
    expect((submit.args.p_payload as { session_id?: string }).session_id).toBe('exam-session-1');
    expect(screen.getByText('Bạn trả lời đúng 1/4 câu.')).toBeInTheDocument();
    expect(rpcNames()).not.toContain('submit_attempt');
  });

  it('quiz cả hai, bắt đầu khi mất mạng: làm bình thường, phiên tạo muộn lúc nộp', async () => {
    const user = userEvent.setup();
    seedPrefs({
      prefs: {
        mode: 'exam',
        count: null,
        timeMin: null,
        shuffleQuestions: false,
        shuffleOptions: false,
      },
    });
    setBrowserOnline(false);
    renderQuiz();
    await user.click(screen.getByRole('button', { name: /Bắt đầu/ }));
    await waitFor(() => expect(urlParams().get('view')).toBe('play'));
    expect(examServer().calls).toEqual([]);

    setBrowserOnline(true);
    await user.click(screen.getAllByRole('button', { name: /Nộp bài/ })[0]!);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Nộp bài' }));
    expect(await screen.findByRole('heading', { name: 'Kết quả' })).toBeInTheDocument();
    const submit = examServer().calls.find((c) => c.fn === 'submit_exam')!;
    const payload = submit.args.p_payload as Record<string, unknown>;
    expect(payload.session_id).toBeUndefined();
    expect(payload.question_ids).toHaveLength(4);
    expect(payload.started_at).toEqual(expect.any(String));
    expect(screen.getByText('Làm khi mất mạng')).toBeInTheDocument();
  });

  it('mở lại trang khi còn bài chờ chấm: chấm ngay', async () => {
    let s = buildSession(quiz, config({ mode: 'exam' }), 1, Date.now());
    s = finish(answer(s, 'q1', 'a'), Date.now());
    seedSession(pendingExam(s));
    renderQuiz('?view=result');
    expect(await screen.findByText('Bạn trả lời đúng 1/4 câu.')).toBeInTheDocument();
    expect(urlParams().get('view')).toBe('result');
    const saved = JSON.parse(localStorage.getItem(sessionKey(ITEM)) ?? '{}') as {
      session: Session;
    };
    expect(saved.session.exam?.status).toBe('graded');
  });

  it('mất mạng lúc nộp: chờ mạng, có mạng lại thì tự chấm', async () => {
    let s = buildSession(quiz, config({ mode: 'exam' }), 1, Date.now());
    s = finish(answer(s, 'q1', 'a'), Date.now());
    seedSession(pendingExam(s));
    examServer().intercept = (fn) => (fn === 'submit_exam' ? NETWORK_ERROR : null);
    renderQuiz('?view=result');
    await waitFor(() =>
      expect(screen.getByTestId('exam-grading')).toHaveAttribute('data-state', 'waiting-network'),
    );
    expect(screen.getByText('Chờ có mạng để chấm')).toBeInTheDocument();

    examServer().intercept = null;
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(await screen.findByText('Bạn trả lời đúng 1/4 câu.')).toBeInTheDocument();
  });

  it('bị giới hạn (rate_limited, khách): mời đăng nhập, báo thời gian chờ rồi tự chấm lại', async () => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    });
    let s = buildSession(quiz, config({ mode: 'exam' }), 1, Date.now());
    s = finish(answer(s, 'q1', 'a'), Date.now());
    seedSession(pendingExam(s));
    examServer().intercept = (fn) =>
      fn === 'submit_exam' ? rpcError('rate_limited', '3700') : null;
    renderQuiz('?view=result');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(10);
    });
    expect(screen.getByTestId('exam-grading')).toHaveAttribute('data-state', 'rate-limited');
    expect(screen.getByTestId('exam-grading')).toHaveTextContent(
      'Khách chỉ làm được 10 bài thi mỗi ngày. Đăng nhập để làm tiếp, hoặc thử lại sau khoảng 2 giờ.',
    );
    await act(async () => {
      await vi.advanceTimersByTimeAsync(200_000);
    });
    expect(screen.getByTestId('exam-grading')).toHaveTextContent(/khoảng 59 phút/);

    examServer().intercept = null;
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3_600_000);
    });
    expect(screen.getByText('Bạn trả lời đúng 1/4 câu.')).toBeInTheDocument();
  });

  it('server từ chối hẳn (forbidden): báo lỗi, bỏ bài về màn Thiết lập', async () => {
    const user = userEvent.setup();
    let s = buildSession(quiz, config({ mode: 'exam' }), 1, Date.now());
    s = finish(answer(s, 'q1', 'a'), Date.now());
    seedSession(pendingExam(s));
    examServer().intercept = (fn) =>
      fn === 'submit_exam' ? forbiddenError('mode_not_allowed:exam') : null;
    renderQuiz('?view=result');
    await waitFor(() =>
      expect(screen.getByTestId('exam-grading')).toHaveAttribute('data-state', 'failed'),
    );
    expect(screen.getByText('Không chấm được bài này')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Bỏ bài này' }));
    await waitFor(() => expect(urlParams().get('view')).toBe('setup'));
    expect(localStorage.getItem(sessionKey(ITEM))).toBeNull();
  });
});

describe('Kho đáp án', () => {
  it('đang thi thử dở: khoá kho, nút Tiếp tục về màn làm bài', async () => {
    const user = userEvent.setup();
    seedSession(buildSession(quiz, config({ mode: 'exam' }), 1, Date.now()));
    renderQuiz('?view=bank');
    expect(screen.getByRole('heading', { name: 'Đang thi thử dở' })).toBeInTheDocument();
    // Lời hướng dẫn gọi đúng tên nút bỏ bài ở màn Thiết lập (quiz.resume.discard).
    expect(screen.getByText(/bấm Làm từ đầu/)).toBeInTheDocument();
    expect(screen.queryByRole('searchbox', { name: 'Tìm câu hỏi' })).not.toBeInTheDocument();
    expect(screen.queryByText('Theo định nghĩa của Lênin.')).not.toBeInTheDocument();
    expect(screen.queryByText('Phạm trù triết học')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }));
    await waitFor(() => expect(urlParams().get('view')).toBe('play'));
  });

  it('Ctrl K ở màn Thiết lập khi thi thử dở cũng chỉ thấy kho bị khoá', async () => {
    const user = userEvent.setup();
    seedSession(buildSession(quiz, config({ mode: 'exam' }), 1, Date.now()));
    renderQuiz('?view=setup');
    await user.keyboard('{Control>}k{/Control}');
    expect(urlParams().get('view')).toBe('bank');
    expect(screen.getByRole('heading', { name: 'Đang thi thử dở' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Thiết lập' }));
    await waitFor(() => expect(urlParams().get('view')).toBe('setup'));
  });

  it('quiz chỉ luyện tập: đủ đáp án và giải thích (full)', () => {
    quizState = { ...quizState, data: withSettings({ modes: ['practice'] }) };
    seedSession(buildSession(quiz, config(), 1, Date.now()));
    renderQuiz('?view=bank');
    expect(screen.getByRole('searchbox', { name: 'Tìm câu hỏi' })).toBeInTheDocument();
    expect(screen.getByText('Theo định nghĩa của Lênin.')).toBeInTheDocument();
    expect(screen.queryByTestId('bank-mode-note')).not.toBeInTheDocument();
  });

  it('quiz cả hai bật openBank: người học thấy đáp án mọi câu, không cần nộp bài', () => {
    quizState = { ...quizState, data: withSettings({ openBank: true }) };
    renderQuiz('?view=bank');
    expect(screen.getByText('Theo định nghĩa của Lênin.')).toBeInTheDocument();
    expect(screen.queryByTestId('bank-mode-note')).not.toBeInTheDocument();
  });

  it('công tắc tắt: chỉ câu hỏi (questions)', () => {
    renderQuiz('?view=bank');
    expect(screen.getByRole('searchbox', { name: 'Tìm câu hỏi' })).toBeInTheDocument();
    expect(screen.getByTestId('bank-mode-note')).toHaveAttribute('data-mode', 'questions');
    expect(screen.getByText('Vật chất là gì?')).toBeInTheDocument();
    expect(screen.queryByText('Theo định nghĩa của Lênin.')).not.toBeInTheDocument();
  });

  it('quiz chỉ thi: không có kho (nút, link cũ, Ctrl K), kể cả khi bật xem đáp án', async () => {
    const user = userEvent.setup();
    quizState = {
      ...quizState,
      data: withSettings({
        modes: ['exam'],
        examAccountsOnly: false,
        showExplanationInExam: true,
        openBank: true,
      }),
    };
    renderQuiz('?view=bank&q=vat&display=cards');
    // Link cũ tới kho về màn Thiết lập, bỏ tham số của kho.
    await waitFor(() => expect(urlParams().get('view')).toBe('setup'));
    expect(urlParams().get('q')).toBeNull();
    expect(urlParams().get('display')).toBeNull();
    expect(screen.getByRole('button', { name: 'Bắt đầu' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Kho đáp án' })).not.toBeInTheDocument();
    expect(screen.queryByText('Vật chất là gì?')).not.toBeInTheDocument();
    await user.keyboard('{Control>}k{/Control}');
    expect(urlParams().get('view')).toBe('setup');
    expect(examServer().calls.map((c) => c.fn)).not.toContain('my_revealed_answers');
  });

  it('quiz cả hai, công tắc bật: chỉ đáp án của câu đã có trong bài mình nộp (reveals)', async () => {
    quizState = {
      ...quizState,
      data: withSettings({ showExplanationInExam: true }),
    };
    // Bài đã nộp chỉ gồm Chương 1 (q1, q2): mở lại trang thì chấm và lưu đáp án được mở.
    let s = buildSession(quiz, config({ mode: 'exam', sectionIds: ['s1'] }), 1, Date.now());
    s = finish(answer(s, 'q1', 'a'), Date.now());
    seedSession(pendingExam(s));
    const { unmount } = renderQuiz('?view=result');
    expect(await screen.findByText('Bạn trả lời đúng 1/2 câu.')).toBeInTheDocument();
    unmount();

    renderQuiz('?view=bank');
    await waitFor(() =>
      expect(screen.getByTestId('bank-mode-note')).toHaveAttribute('data-mode', 'reveals'),
    );
    expect(await screen.findByText('Theo định nghĩa của Lênin.')).toBeInTheDocument();
    expect(screen.getByText('Ý thức phản ánh hiện thực khách quan.')).toBeInTheDocument();
    // q3, q4 chưa có trong lần nộp nào: không có đáp án.
    expect(screen.getByText('Chọn các hình thái ý thức xã hội')).toBeInTheDocument();
    expect(screen.getAllByTestId('bank-answer-locked').length).toBeGreaterThan(0);
  });
});

describe('Bài thi đã nộp chưa có điểm (FA review)', () => {
  function submittedExam(): Session {
    let s = buildSession(quiz, config({ mode: 'exam' }), 1, Date.now());
    s = finish(answer(s, 'q1', 'a'), Date.now());
    return pendingExam(s);
  }

  function savedSession(): Session | undefined {
    const raw = localStorage.getItem(sessionKey(ITEM));
    return raw ? (JSON.parse(raw) as { session: Session }).session : undefined;
  }

  it('mở lại trang từ không gian (không ghi màn) khi bài còn chờ chấm: tới màn chấm, không phải Thiết lập', async () => {
    seedSession(submittedExam());
    examServer().intercept = (fn) => (fn === 'submit_exam' ? NETWORK_ERROR : null);
    renderQuiz();
    await waitFor(() =>
      expect(screen.getByTestId('exam-grading')).toHaveAttribute('data-state', 'waiting-network'),
    );
  });

  it('màn Thiết lập có thẻ báo bài chờ chấm; bắt đầu bài mới không ghi đè bài đó', async () => {
    const user = userEvent.setup();
    seedSession(submittedExam());
    seedPrefs();
    examServer().intercept = (fn) => (fn === 'submit_exam' ? NETWORK_ERROR : null);
    renderQuiz('?view=setup');
    await waitFor(() =>
      expect(screen.getByTestId('submitted-exam')).toHaveAttribute('data-state', 'pending'),
    );
    expect(screen.getByText('Bài thi đã nộp đang chờ chấm')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Bắt đầu/ }));
    expect(
      await screen.findByText(/Bài thi đã nộp chưa có điểm. Chờ chấm xong hoặc bỏ bài đó/),
    ).toBeInTheDocument();
    await waitFor(() => expect(urlParams().get('view')).toBe('result'));
    expect(savedSession()?.config.mode).toBe('exam');
    expect(savedSession()?.exam?.status).toBe('pending');
    expect(screen.getByTestId('exam-grading')).toBeInTheDocument();
  });

  it('chấm xong lúc đang ở Thiết lập: báo đã có điểm, thẻ dẫn tới kết quả', async () => {
    const user = userEvent.setup();
    seedSession(submittedExam());
    renderQuiz('?view=setup');
    expect(await screen.findByText('Bài thi vừa nộp đã có điểm.')).toBeInTheDocument();
    expect(screen.getByTestId('submitted-exam')).toHaveAttribute('data-state', 'graded');
    await user.click(screen.getByRole('button', { name: 'Xem kết quả' }));
    expect(await screen.findByText('Bạn trả lời đúng 1/4 câu.')).toBeInTheDocument();
  });

  it('bị từ chối: thẻ Thiết lập báo không chấm được; Thử chấm lại gửi lại bài', async () => {
    const user = userEvent.setup();
    seedSession(submittedExam());
    examServer().intercept = (fn) =>
      fn === 'submit_exam' ? forbiddenError('accounts_only') : null;
    renderQuiz('?view=result');
    await waitFor(() =>
      expect(screen.getByTestId('exam-grading')).toHaveAttribute('data-state', 'failed'),
    );
    await user.click(screen.getByRole('button', { name: 'Thiết lập bài mới' }));
    expect(screen.getByTestId('submitted-exam')).toHaveAttribute('data-state', 'failed');
    await user.click(screen.getByRole('button', { name: 'Xem tình trạng' }));

    examServer().intercept = null;
    await user.click(await screen.findByRole('button', { name: 'Thử chấm lại' }));
    expect(await screen.findByText('Bạn trả lời đúng 1/4 câu.')).toBeInTheDocument();
    expect(savedSession()?.exam?.status).toBe('graded');
  });

  it('công tắc tắt: lọc Sai trên URL không dùng được thì URL được sửa về Tất cả', async () => {
    seedSession(submittedExam());
    const { unmount } = renderQuiz('?view=result');
    expect(await screen.findByText('Bạn trả lời đúng 1/4 câu.')).toBeInTheDocument();
    unmount();
    renderQuiz('?view=review&filter=wrong');
    await waitFor(() => expect(urlParams().get('filter')).toBeNull());
    expect(urlParams().get('view')).toBe('review');
  });

  it('mô tả Thi thử theo công tắc: tắt thì không hứa đáp án sau khi nộp', () => {
    const { unmount } = renderQuiz();
    expect(
      screen.getByText('Làm hết rồi nộp, có đồng hồ, xem điểm sau khi nộp.'),
    ).toBeInTheDocument();
    unmount();
    quizState = { ...quizState, data: withSettings({ showExplanationInExam: true }) };
    renderQuiz();
    expect(
      screen.getByText('Làm hết rồi nộp, có đồng hồ, xem điểm và đáp án sau khi nộp.'),
    ).toBeInTheDocument();
  });
});

describe('Chế độ nội dung (FA review)', () => {
  it('biết chế độ từ danh sách mục: lần đầu mở chỉ tải một bản', () => {
    const { unmount } = renderQuiz('', ['practice', 'exam']);
    expect(screen.getByRole('radio', { name: /Luyện tập/ })).toBeInTheDocument();
    expect([...requestedModes]).toEqual(['practice']);
    unmount();

    localStorage.clear();
    requestedModes.clear();
    quizState = { ...quizState, data: withSettings({ modes: ['exam'], examAccountsOnly: false }) };
    renderQuiz('', ['exam']);
    expect([...requestedModes]).toEqual(['setup']);
  });

  it('danh sách mục cũ ghi còn luyện tập mà quiz đã thành chỉ thi: đổi sang setup', async () => {
    quizState = { ...quizState, data: withSettings({ modes: ['exam'], examAccountsOnly: false }) };
    renderQuiz('', ['practice', 'exam']);
    expect(await screen.findByRole('radio', { name: /Thi thử/ })).toBeChecked();
    expect([...requestedModes]).toEqual(['practice', 'setup']);
  });

  it('gợi ý practice cũ cho quiz đã thành chỉ thi: bị từ chối thì dùng setup và ghi lại gợi ý', async () => {
    localStorage.setItem(MODE_HINT_KEY, JSON.stringify({ [ITEM]: 'practice' }));
    quizState = { ...quizState, data: withSettings({ modes: ['exam'], examAccountsOnly: false }) };
    renderQuiz();
    expect(await screen.findByRole('radio', { name: /Thi thử/ })).toBeChecked();
    expect([...requestedModes]).toEqual(['practice', 'setup']);
    expect(screen.queryByRole('radio', { name: /Luyện tập/ })).not.toBeInTheDocument();
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem(MODE_HINT_KEY) ?? '{}')).toEqual({
        [ITEM]: 'setup',
      }),
    );
  });

  it('bản lưu offline không có đề: không xoá phiên luyện tập dở trên máy', () => {
    seedSession(buildSession(quiz, config(), 1, Date.now()));
    const sheet = contentFor(quizState, 'setup').data!;
    markOfflineCopy(sheet, Date.now());
    renderQuiz();
    expect(screen.getByRole('heading', { name: 'Triết học' })).toBeInTheDocument();
    const raw = localStorage.getItem(sessionKey(ITEM));
    expect(raw).not.toBeNull();
    expect((JSON.parse(raw!) as { session: Session }).session.config.mode).toBe('practice');
  });
});

describe('Quiz chỉ thi: đề chỉ giao khi bấm Bắt đầu (D-74)', () => {
  const PAPER_KEY = `${sessionKey(ITEM)}:paper`;
  const START_KEY = `${sessionKey(ITEM)}:start`;
  // exam_state: đồng hồ hỏi giờ server khi bài mở.
  const names = () =>
    examServer()
      .calls.map((c) => c.fn)
      .filter((fn) => fn !== 'exam_state');
  const count = (fn: string) => names().filter((n) => n === fn).length;
  const begin = (user: ReturnType<typeof userEvent.setup>) =>
    user.click(screen.getByRole('button', { name: /Bắt đầu/ }));
  const saved = () =>
    (JSON.parse(localStorage.getItem(sessionKey(ITEM))!) as { session: Session }).session;

  /** Server mở phiên nhưng trình duyệt không nhận được phản hồi. Trả hàm khôi phục. */
  function loseStartReply() {
    const server = examServer();
    const handle = server.handle.bind(server);
    server.handle = (fn, args) => {
      const r = handle(fn, args);
      return fn === 'start_exam' ? NETWORK_ERROR : r;
    };
    return () => {
      server.handle = handle;
    };
  }

  beforeEach(() => {
    quizState = {
      ...quizState,
      data: withSettings({ modes: ['exam'], examAccountsOnly: false }),
    };
    seedPrefs({
      prefs: {
        mode: 'exam',
        count: null,
        timeMin: null,
        shuffleQuestions: false,
        shuffleOptions: false,
      },
    });
  });

  it('đề tới trong phản hồi start_exam, không gọi lần hai', async () => {
    const user = userEvent.setup();
    renderQuiz();
    expect(document.body).not.toHaveTextContent('Vật chất là gì?');
    await begin(user);
    expect(await screen.findByText('Vật chất là gì?')).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(4);
    expect(names()).toEqual(['start_exam']);
    expect(examServer().calls[0]!.args.p_payload).toMatchObject({ paper: true });
    expect(localStorage.getItem(START_KEY)).toBeNull();
    expect(localStorage.getItem(PAPER_KEY)).not.toContain('Theo định nghĩa');
  });

  it('mất mạng: không bắt đầu được, báo rõ', async () => {
    const user = userEvent.setup();
    setBrowserOnline(false);
    renderQuiz();
    await begin(user);
    expect(await screen.findByText(/Đang mất mạng nên chưa nhận được đề/)).toBeInTheDocument();
    expect(urlParams().get('view')).not.toBe('play');
    expect(names()).toEqual([]);
    expect(localStorage.getItem(sessionKey(ITEM))).toBeNull();
  });

  it('mất phản hồi, đóng trang rồi mở lại bấm Bắt đầu: vào đúng phiên cũ, không tốn thêm lượt', async () => {
    const user = userEvent.setup();
    const { unmount } = renderQuiz();
    const restore = loseStartReply();
    await begin(user);
    expect(await screen.findByText(/không mất thêm lượt/)).toBeInTheDocument();
    expect(localStorage.getItem(sessionKey(ITEM))).toBeNull();
    unmount();
    restore();
    renderQuiz();
    await begin(user);
    expect(await screen.findByText('Vật chất là gì?')).toBeInTheDocument();
    expect(examServer().sessions.size).toBe(1);
    expect(saved().exam?.sessionId).toBe('exam-session-1');
    expect(localStorage.getItem(START_KEY)).toBeNull();
  });

  it('tải lại giữa giờ khi mất mạng: đề giữ trên máy, làm tiếp được', async () => {
    const user = userEvent.setup();
    const { unmount } = renderQuiz();
    await begin(user);
    await user.click(await screen.findByRole('radio', { name: /Một đồ vật/ }));
    unmount();
    setBrowserOnline(false);
    examServer().intercept = () => NETWORK_ERROR;
    renderQuiz('?view=play');
    expect(screen.getByText('Vật chất là gì?')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Một đồ vật/ })).toBeChecked();
    await user.click(screen.getByRole('button', { name: /Câu tiếp/ }));
    expect(screen.getByText('Ý thức là gì?')).toBeInTheDocument();
  });

  it('người soạn sửa câu trong lúc thi: tải lại thì hiện đề mới, giữ câu trả lời', async () => {
    const user = userEvent.setup();
    const { unmount } = renderQuiz();
    await begin(user);
    await user.click(await screen.findByRole('radio', { name: /Một đồ vật/ }));
    unmount();
    const data = quizState.data as QuizData;
    quizState = {
      ...quizState,
      data: {
        ...data,
        questions: data.questions.map((x) =>
          x.id === 'q1' ? { ...x, stem_md: 'Vật chất (đã sửa) là gì?' } : x,
        ),
      },
    };
    renderQuiz('?view=play');
    // Đề giữ trên máy hiện ngay, bản mới thay vào khi server trả lời.
    expect(screen.getByText('Vật chất là gì?')).toBeInTheDocument();
    expect(await screen.findByText('Vật chất (đã sửa) là gì?')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Một đồ vật/ })).toBeChecked();
    await waitFor(() => expect(localStorage.getItem(PAPER_KEY)).toContain('đã sửa'));
  });

  it('mất phản hồi sau khi chọn phần và giờ: tải lại vẫn điền đúng lựa chọn, vào đúng phiên cũ', async () => {
    const user = userEvent.setup();
    const { unmount } = renderQuiz();
    const restore = loseStartReply();
    await user.click(screen.getByRole('button', { name: /^Chương 1/ }));
    await user.click(screen.getByRole('button', { name: '45 phút' }));
    await begin(user);
    expect(await screen.findByRole('alert')).toHaveTextContent(/không mất thêm lượt/);
    unmount();
    restore();
    renderQuiz();
    expect(screen.getByRole('button', { name: '45 phút' })).toHaveAttribute('aria-pressed', 'true');
    await begin(user);
    expect(await screen.findByText('Vật chất là gì?')).toBeInTheDocument();
    expect(examServer().sessions.size).toBe(1);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('dùng lại lần bấm cũ của bài không giới hạn giờ: giờ làm tính từ lúc nhận đề', async () => {
    const user = userEvent.setup();
    const { unmount } = renderQuiz();
    const restore = loseStartReply();
    await begin(user);
    await screen.findByRole('alert');
    unmount();
    restore();
    const raw = JSON.parse(localStorage.getItem(START_KEY)!) as { session: Session };
    raw.session.startedAt -= 5 * 3600_000;
    localStorage.setItem(START_KEY, JSON.stringify(raw));
    renderQuiz();
    await begin(user);
    await screen.findByText('Vật chất là gì?');
    expect(examServer().sessions.size).toBe(1);
    expect(Date.now() - saved().startedAt).toBeLessThan(60_000);
  });

  it('tải lại giữa giờ, máy không còn đề: lấy lại từ server theo bí mật của khách, giữ câu trả lời', async () => {
    const user = userEvent.setup();
    const { unmount } = renderQuiz();
    await begin(user);
    await user.click(await screen.findByRole('radio', { name: /Một đồ vật/ }));
    unmount();
    localStorage.removeItem(PAPER_KEY);
    renderQuiz('?view=play');
    expect(await screen.findByText('Vật chất là gì?')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Một đồ vật/ })).toBeChecked();
    const call = examServer().calls.find((c) => c.fn === 'get_exam_paper')!;
    expect(call.args).toEqual({ p_session_id: 'exam-session-1', p_secret: saved().exam!.secret });
    expect(count('start_exam')).toBe(1);
  });

  it('phiên đã bị dọn trên server: vào làm tiếp thì mở lại phiên với giờ còn lại, giữ câu trả lời', async () => {
    const user = userEvent.setup();
    const { unmount } = renderQuiz();
    await user.click(screen.getByRole('button', { name: '30 phút' }));
    await begin(user);
    await user.click(await screen.findByRole('radio', { name: /Một đồ vật/ }));
    unmount();
    localStorage.removeItem(PAPER_KEY);
    examServer().sessions.clear();
    const raw = JSON.parse(localStorage.getItem(sessionKey(ITEM))!) as { session: Session };
    raw.session.startedAt -= 10 * 60_000;
    localStorage.setItem(sessionKey(ITEM), JSON.stringify(raw));
    // Mới mở trang (màn Thiết lập): chưa mở lại phiên, kẻo tốn lượt.
    renderQuiz();
    await waitFor(() => expect(count('get_exam_paper')).toBe(1));
    expect(count('start_exam')).toBe(1);
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }));
    expect(await screen.findByText('Vật chất là gì?')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Một đồ vật/ })).toBeChecked();
    expect(count('start_exam')).toBe(2);
    const [reopened] = [...examServer().sessions.values()];
    expect(reopened!.limitS).toBeGreaterThan(19 * 60);
    expect(reopened!.limitS).toBeLessThanOrEqual(20 * 60);
    await waitFor(() => expect(saved().exam?.sessionId).toBe('exam-session-2'));
  });

  it('phiên đã bị dọn và đã hết giờ: tự nộp câu đã làm, không mở phiên mới để làm tiếp', async () => {
    const user = userEvent.setup();
    const { unmount } = renderQuiz();
    await user.click(screen.getByRole('button', { name: '30 phút' }));
    await begin(user);
    await user.click(await screen.findByRole('radio', { name: /Phạm trù triết học/ }));
    unmount();
    localStorage.removeItem(PAPER_KEY);
    examServer().sessions.clear();
    const raw = JSON.parse(localStorage.getItem(sessionKey(ITEM))!) as { session: Session };
    raw.session.startedAt -= 31 * 60_000;
    localStorage.setItem(sessionKey(ITEM), JSON.stringify(raw));
    renderQuiz('?view=play');
    expect(await screen.findByText('Bạn trả lời đúng 1/4 câu.')).toBeInTheDocument();
    expect(count('start_exam')).toBe(1);
  });

  it('người khác mở quiz trên cùng máy: không xoá đề của bài đang làm dở', async () => {
    const paper = JSON.stringify({ owner: 'uid-khac', session: { attemptId: 'x' }, content: {} });
    localStorage.setItem(PAPER_KEY, paper);
    renderQuiz();
    await screen.findByRole('button', { name: /Bắt đầu/ });
    expect(localStorage.getItem(PAPER_KEY)).toBe(paper);
  });

  it('phiên cố định thời gian không còn trên server: báo rõ, bỏ được bài', async () => {
    quizState = {
      ...quizState,
      data: withSettings({
        modes: ['exam'],
        examAccountsOnly: false,
        timeLocked: true,
        defaultTimeMin: 10,
      }),
    };
    const user = userEvent.setup();
    const { unmount } = renderQuiz();
    await begin(user);
    await screen.findByText('Vật chất là gì?');
    unmount();
    localStorage.removeItem(PAPER_KEY);
    examServer().sessions.clear();
    renderQuiz('?view=play');
    expect(await screen.findByText('Không còn đề của bài này')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Làm từ đầu' }));
    await waitFor(() => expect(urlParams().get('view')).toBe('setup'));
    expect(localStorage.getItem(sessionKey(ITEM))).toBeNull();
  });

  it('nộp xong xoá đề khỏi máy; mở lại trang xem lại thì lấy đề của phiên từ server', async () => {
    const user = userEvent.setup();
    const { unmount } = renderQuiz();
    await begin(user);
    await user.click(await screen.findByRole('radio', { name: /Phạm trù triết học/ }));
    await user.click(screen.getAllByRole('button', { name: /Nộp bài/ })[0]!);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Nộp bài' }));
    expect(await screen.findByText('Bạn trả lời đúng 1/4 câu.')).toBeInTheDocument();
    await waitFor(() => expect(localStorage.getItem(PAPER_KEY)).toBeNull());
    unmount();
    renderQuiz('?view=review');
    expect(await screen.findByText('Vật chất là gì?')).toBeInTheDocument();
    expect(count('get_exam_paper')).toBe(1);
  });

  it('chọn một phần: chỉ nhận đề của các câu trong phiên', async () => {
    const user = userEvent.setup();
    renderQuiz();
    await user.click(screen.getByRole('button', { name: /^Chương 1/ }));
    await begin(user);
    expect(await screen.findByText('Vật chất là gì?')).toBeInTheDocument();
    const paper = localStorage.getItem(PAPER_KEY)!;
    expect(paper).toContain('Ý thức là gì?');
    expect(paper).not.toContain('Thực tiễn là tiêu chuẩn');
  });

  it('bài của bản cũ bắt đầu lúc mất mạng (chưa có phiên): vào làm tiếp thì mở phiên và nhận đề', async () => {
    let s = buildSession(quiz, config({ mode: 'exam', shuffleQuestions: false }), 1, Date.now());
    s = answer(s, 'q1', 'b');
    seedSession({
      ...s,
      attemptId: crypto.randomUUID(),
      exam: { status: 'open', secret: newExamSecret() },
    });
    renderQuiz('?view=play');
    expect(await screen.findByText('Vật chất là gì?')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Một đồ vật/ })).toBeChecked();
    await waitFor(() => expect(saved().exam?.sessionId).toBe('exam-session-1'));
    expect(names()).toEqual(['start_exam']);
  });
});

describe('Thi cố định thời gian (D-68)', () => {
  const MIN = 60_000;

  beforeEach(() => {
    vi.useFakeTimers({
      toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'],
    });
    quizState = {
      ...quizState,
      data: withSettings({
        modes: ['exam'],
        examAccountsOnly: false,
        timeLocked: true,
        defaultTimeMin: 10,
      }),
    };
    seedPrefs({
      prefs: {
        mode: 'exam',
        count: null,
        timeMin: 45,
        shuffleQuestions: false,
        shuffleOptions: false,
      },
    });
  });

  const wait = (ms: number) =>
    act(async () => {
      await vi.advanceTimersByTimeAsync(ms);
    });
  const calls = (fn: string) => examServer().calls.filter((c) => c.fn === fn);
  const serverSession = () => examServer().sessions.get('exam-session-1')!;
  const seconds = () => {
    const [m = 0, s = 0] = screen.getByTestId('quiz-timer').textContent!.split(':').map(Number);
    return m * 60 + s;
  };
  async function startExam() {
    const view = renderQuiz();
    await wait(0);
    fireEvent.click(screen.getByRole('button', { name: /Bắt đầu/ }));
    await wait(10);
    expect(urlParams().get('view')).toBe('play');
    return view;
  }
  const pick = (name: RegExp) => fireEvent.click(screen.getByRole('radio', { name }));

  it('Thiết lập hiện số phút cố định, không cho chọn; bài chạy đúng số phút đó', async () => {
    renderQuiz();
    await wait(0);
    expect(screen.getByTestId('fixed-time')).toHaveTextContent('10 phút, cố định');
    expect(screen.queryByRole('button', { name: '45 phút' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Bắt đầu/ }));
    await wait(10);
    expect(seconds()).toBeGreaterThan(9 * 60 + 55);
    expect(seconds()).toBeLessThanOrEqual(600);
  });

  it.each([
    [['exam'] as QuizMode[], /Đang mất mạng nên chưa nhận được đề/],
    [['practice', 'exam'] as QuizMode[], /phải có mạng để bắt đầu/],
  ])('mất mạng: không bắt đầu được (%s)', async (modes, message) => {
    quizState = {
      ...quizState,
      data: withSettings({ modes, examAccountsOnly: false, timeLocked: true, defaultTimeMin: 10 }),
    };
    setBrowserOnline(false);
    renderQuiz();
    await wait(0);
    fireEvent.click(screen.getByRole('button', { name: /Bắt đầu/ }));
    await wait(10);
    expect(screen.getByText(message)).toBeInTheDocument();
    expect(localStorage.getItem(sessionKey(ITEM))).toBeNull();
  });

  it('câu trả lời tự lưu lên server trong lúc làm', async () => {
    await startExam();
    pick(/Phạm trù triết học/);
    await wait(2_100);
    expect(serverSession().answers.get('q1')).toBe('a');
    expect(serverSession().submittedAt).toBeNull();
    // Đổi ngay sau đó: gửi tiếp sau khoảng giãn cách, chỉ câu đã đổi.
    pick(/Năng lượng/);
    await wait(10_000);
    const last = calls('submit_exam').at(-1)!.args.p_payload as { answers: unknown };
    expect(last.answers).toEqual([{ q: 'q1', c: 'c' }]);
  });

  it('mạng chập chờn: báo chưa lưu, tự gửi lại', async () => {
    await startExam();
    examServer().intercept = (fn) => (fn === 'submit_exam' ? NETWORK_ERROR : null);
    pick(/Phạm trù triết học/);
    await wait(2_100);
    expect(screen.getByTestId('exam-unsaved')).toBeInTheDocument();
    examServer().intercept = null;
    await wait(15_100);
    expect(screen.queryByTestId('exam-unsaved')).toBeNull();
    expect(serverSession().answers.get('q1')).toBe('a');
  });

  it('mở lại trang, đồng hồ máy bị vặn lùi: vẫn hiện giờ còn lại của server', async () => {
    const view = await startExam();
    await wait(4 * MIN);
    view.unmount();
    const raw = JSON.parse(localStorage.getItem(sessionKey(ITEM))!) as { session: Session };
    raw.session.startedAt += 3 * MIN;
    localStorage.setItem(sessionKey(ITEM), JSON.stringify(raw));
    renderQuiz('?view=play');
    await wait(1_100);
    expect(seconds()).toBeGreaterThan(5 * 60 + 50);
    expect(seconds()).toBeLessThanOrEqual(6 * 60);
  });

  it('hết giờ: tự nộp, kể cả khi đang ở màn Thiết lập', async () => {
    await startExam();
    pick(/Phạm trù triết học/);
    await wait(2_100);
    fireEvent.click(screen.getByRole('button', { name: 'Thoát' }));
    const dialog = screen.getByRole('dialog');
    expect(dialog).toHaveTextContent('giờ vẫn chạy');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Thoát' }));
    await wait(10);
    expect(urlParams().get('view')).toBe('setup');
    expect(screen.getByText(/Giờ vẫn đang chạy/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Làm từ đầu' })).toBeNull();
    // Bắt đầu bài khác: đưa về bài đang chạy.
    fireEvent.click(screen.getByRole('button', { name: /Bắt đầu/ }));
    await wait(10);
    expect(urlParams().get('view')).toBe('play');
    expect(calls('start_exam')).toHaveLength(1);
    await wait(10 * MIN);
    expect(screen.getByText('Bạn trả lời đúng 1/4 câu.')).toBeInTheDocument();
    expect(serverSession().submittedAt).not.toBeNull();
  });

  it('máy báo hết giờ sớm nhưng server còn giờ: làm tiếp, không nộp', async () => {
    await startExam();
    serverSession().deadlineAt! += 5 * MIN;
    examServer().intercept = (fn) => (fn === 'exam_state' ? NETWORK_ERROR : null);
    await wait(10 * MIN - 5_000);
    examServer().intercept = null;
    await wait(6_000);
    expect(urlParams().get('view')).toBe('play');
    expect(serverSession().submittedAt).toBeNull();
    expect(seconds()).toBeGreaterThan(4 * 60);
  });

  const stored = () =>
    JSON.parse(localStorage.getItem(sessionKey(ITEM))!) as { savedAt: number; session: Session };

  it('mất phản hồi start_exam: bấm lại dùng đúng phiên cũ, không để lại phiên trống', async () => {
    renderQuiz();
    await wait(0);
    const server = examServer();
    const handle = server.handle.bind(server);
    // Server đã mở phiên nhưng trình duyệt không nhận được phản hồi.
    server.handle = (fn, args) => {
      const r = handle(fn, args);
      return fn === 'start_exam' ? NETWORK_ERROR : r;
    };
    fireEvent.click(screen.getByRole('button', { name: /Bắt đầu/ }));
    await wait(10);
    expect(screen.getByText(/giờ làm bài có thể đã chạy/)).toBeInTheDocument();
    expect(server.sessions.size).toBe(1);
    server.handle = handle;
    await wait(MIN);
    fireEvent.click(screen.getByRole('button', { name: /Bắt đầu/ }));
    await wait(10);
    expect(urlParams().get('view')).toBe('play');
    expect(server.sessions.size).toBe(1);
    expect(seconds()).toBeLessThanOrEqual(9 * 60);
  });

  it('mất phản hồi rồi bấm lại khi phiên cũ đã bị nộp thay: mở bài mới', async () => {
    renderQuiz();
    await wait(0);
    const server = examServer();
    const handle = server.handle.bind(server);
    server.handle = (fn, args) => {
      const r = handle(fn, args);
      return fn === 'start_exam' ? NETWORK_ERROR : r;
    };
    fireEvent.click(screen.getByRole('button', { name: /Bắt đầu/ }));
    await wait(10);
    server.handle = handle;
    serverSession().submittedAt = new Date().toISOString();
    fireEvent.click(screen.getByRole('button', { name: /Bắt đầu/ }));
    await wait(10);
    expect(urlParams().get('view')).toBe('play');
    expect(server.sessions.size).toBe(2);
  });

  it('bản lưu thiếu cờ strict và giới hạn giờ: lấy lại từ server, tự lưu chạy', async () => {
    const view = await startExam();
    view.unmount();
    const raw = stored();
    delete raw.session.exam!.strict;
    raw.session.config.timeLimitSec = null;
    localStorage.setItem(sessionKey(ITEM), JSON.stringify(raw));
    renderQuiz('?view=play');
    await wait(1_100);
    expect(seconds()).toBeLessThanOrEqual(600);
    expect(stored().session.exam?.strict).toBe(true);
    pick(/Phạm trù triết học/);
    await wait(12_000);
    expect(serverSession().answers.get('q1')).toBe('a');
  });

  it('tab để quên tự nộp: dùng bài mới nhất của tab kia, không đè câu trả lời cũ', async () => {
    await startExam();
    pick(/Năng lượng/);
    await wait(5_000);
    // Tab kia đổi sang câu đúng rồi ghi bản lưu.
    const raw = stored();
    raw.session.answers = { q1: 'a', q2: 'b' };
    raw.savedAt = Date.now() + 1;
    localStorage.setItem(sessionKey(ITEM), JSON.stringify(raw));
    await wait(10 * MIN);
    expect(screen.getByText('Bạn trả lời đúng 2/4 câu.')).toBeInTheDocument();
  });

  it('tab kia vừa ghi: tab này theo ngay, sửa tiếp không làm mất câu của tab kia', async () => {
    await startExam();
    pick(/Năng lượng/);
    await wait(1_000);
    const raw = stored();
    raw.session.answers = { q1: 'a', q2: 'b' };
    raw.savedAt = Date.now() + 1;
    localStorage.setItem(sessionKey(ITEM), JSON.stringify(raw));
    act(() => void window.dispatchEvent(new StorageEvent('storage', { key: sessionKey(ITEM) })));
    // Chỉ đọc: không ghi lại bản lưu.
    expect(stored().savedAt).toBe(raw.savedAt);
    await wait(10);
    fireEvent.click(screen.getByRole('button', { name: 'Câu tiếp' }));
    expect(stored().session.answers).toEqual({ q1: 'a', q2: 'b' });
  });

  it('chỉnh đồng hồ ở tab để quên không đè câu trả lời của tab kia', async () => {
    await startExam();
    await wait(1_000);
    const raw = stored();
    raw.session.answers = { q1: 'a', q2: 'b' };
    raw.savedAt = Date.now() + 1;
    localStorage.setItem(sessionKey(ITEM), JSON.stringify(raw));
    serverSession().deadlineAt! -= 3 * MIN;
    await wait(MIN);
    expect(seconds()).toBeLessThanOrEqual(6 * 60);
    expect(stored().session.answers).toEqual({ q1: 'a', q2: 'b' });
  });

  it('tab kia đã nộp và sang bài mới: tab để quên không ghi đè bài mới', async () => {
    await startExam();
    await wait(1_000);
    const raw = stored();
    serverSession().submittedAt = new Date().toISOString();
    raw.session = {
      ...raw.session,
      config: { ...raw.session.config, mode: 'practice', timeLimitSec: null },
      answers: { q2: 'b' },
    };
    delete raw.session.exam;
    raw.savedAt = Date.now() + 1;
    localStorage.setItem(sessionKey(ITEM), JSON.stringify(raw));
    await wait(MIN);
    expect(stored().savedAt).toBe(raw.savedAt);
    expect(stored().session.answers).toEqual({ q2: 'b' });
  });

  it('mất phản hồi, bấm lại lúc giờ đã hết mà server chưa nộp thay: mở bài mới', async () => {
    renderQuiz();
    await wait(0);
    const server = examServer();
    const handle = server.handle.bind(server);
    server.handle = (fn, args) => {
      const r = handle(fn, args);
      return fn === 'start_exam' ? NETWORK_ERROR : r;
    };
    fireEvent.click(screen.getByRole('button', { name: /Bắt đầu/ }));
    await wait(10);
    server.handle = handle;
    await wait(10 * MIN + 5_000);
    fireEvent.click(screen.getByRole('button', { name: /Bắt đầu/ }));
    await wait(10);
    expect(server.sessions.size).toBe(2);
    expect(seconds()).toBeGreaterThan(9 * 60);
  });

  it('lần lưu bị treo: báo chưa lưu rồi gửi lại', async () => {
    await startExam();
    const server = examServer();
    const handle = server.handle.bind(server);
    server.handle = (fn, args) =>
      fn === 'submit_exam'
        ? (new Promise(() => undefined) as unknown as ReturnType<typeof handle>)
        : handle(fn, args);
    pick(/Phạm trù triết học/);
    await wait(2_100);
    expect(screen.queryByTestId('exam-unsaved')).toBeNull();
    await wait(15_100);
    expect(screen.getByTestId('exam-unsaved')).toBeInTheDocument();
    server.handle = handle;
    await wait(15_100);
    expect(screen.queryByTestId('exam-unsaved')).toBeNull();
    expect(serverSession().answers.get('q1')).toBe('a');
  });

  it('lưu hỏng rồi chọn lại đáp án cũ: vẫn gửi lại và tắt cảnh báo', async () => {
    await startExam();
    pick(/Phạm trù triết học/);
    await wait(2_100);
    examServer().intercept = (fn) => (fn === 'submit_exam' ? NETWORK_ERROR : null);
    pick(/Năng lượng/);
    await wait(10_100);
    expect(screen.getByTestId('exam-unsaved')).toBeInTheDocument();
    pick(/Phạm trù triết học/);
    examServer().intercept = null;
    await wait(15_100);
    expect(screen.queryByTestId('exam-unsaved')).toBeNull();
    expect(serverSession().answers.get('q1')).toBe('a');
  });

  it('phiên không còn trên server: nói đúng lý do, không gửi tạo muộn', async () => {
    const view = await startExam();
    view.unmount();
    examServer().sessions.clear();
    vi.setSystemTime(Date.now() + 13 * 60 * MIN);
    renderQuiz();
    await wait(1_000);
    expect(screen.getByText(/không còn trên máy chủ/)).toBeInTheDocument();
    expect(calls('submit_exam')).toHaveLength(1);
  });

  it('quay lại sau khi quá hạn: server chỉ chấm câu đã lưu, báo tự nộp', async () => {
    const view = await startExam();
    pick(/Phạm trù triết học/);
    await wait(2_100);
    setBrowserOnline(false);
    examServer().intercept = () => NETWORK_ERROR;
    pick(/Năng lượng/);
    await wait(11_000);
    view.unmount();
    vi.setSystemTime(Date.now() + 30 * MIN);
    setBrowserOnline(true);
    examServer().intercept = null;
    renderQuiz();
    await wait(1_000);
    expect(screen.getByText('Bạn trả lời đúng 1/4 câu.')).toBeInTheDocument();
    const badge = screen.getByText('Hết giờ, đã tự nộp');
    expect(badge.closest('[data-tooltip]')).toHaveAttribute(
      'data-tooltip',
      expect.stringContaining('chấm các câu trả lời đã lưu'),
    );
  });
});
