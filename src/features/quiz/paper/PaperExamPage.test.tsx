import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setRevealCacheForTesting } from '../../../api/offline';
import type { PdfViewerProps } from '../../../components/pdf';
import { ToastProvider } from '../../../components/ui';
import { markOfflineCopy } from '../../../lib/offline/copies';
import { createRevealStore } from '../../../lib/offline/revealStore';
import { memoryStore } from '../../../lib/offline/store';
import { sessionKey, type Session } from '../engine';
import { q } from '../engine/testing';
import {
  createFakeExamServer,
  NETWORK_ERROR,
  setupSheet,
  type FakeExamServer,
} from '../exam/testing';
import QuizPage from '../QuizPage';
import {
  DEFAULT_QUIZ_SETTINGS,
  type PlayerQuiz,
  type QuizData,
  type QuizPaper,
  type QuizSettings,
} from '../types';
import { PaperExamPage } from './PaperExamPage';

const ITEM = 'paper-item';
const PAPER: QuizPaper = {
  storage_path: 'content/space/paper-item/de.pdf',
  original_name: 'de.pdf',
  size_bytes: 1000,
  page_count: 4,
  allow_download: false,
};

function makeQuiz(settings: Partial<QuizSettings>): QuizData {
  return {
    item_id: ITEM,
    language: 'vi',
    settings: { ...DEFAULT_QUIZ_SETTINGS, ...settings },
    question_count: 3,
    updated_at: '2026-01-01T00:00:00Z',
    sections: [{ id: 's1', key: 'p1', title: 'Phần I', description: null, sort_order: 0 }],
    questions: [
      q({
        id: 'q1',
        number: 1,
        stem_md: 'Câu 1',
        answer: 'b',
        source_ref: 'tr. 3',
        lock_options: true,
      }),
      q({
        id: 'q2',
        number: 2,
        stem_md: 'Câu 2',
        answer: 'c',
        sort_order: 2,
        explanation_md: 'Lời giải câu hai.',
        lock_options: true,
      }),
      q({ id: 'q3', number: 3, stem_md: 'Câu 3', answer: 'a', sort_order: 3, lock_options: true }),
    ],
    paper: PAPER,
  };
}

let keyed: QuizData = makeQuiz({});

const fake = vi.hoisted(() => ({
  exam: null as FakeExamServer | null,
  signed: [] as { path: string; exam: unknown }[],
}));
vi.mock('../../../api/client', () => ({
  db: () => ({
    rpc: async (fn: string, args: Record<string, unknown>) => {
      const r = fake.exam?.handle(fn, args) ?? {
        data: null,
        error: { code: 'P0001', message: 'not_found' },
      };
      return { data: r.data ?? null, error: r.error ?? null };
    },
  }),
}));

vi.mock('../../../api/files', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/files')>();
  return {
    ...actual,
    useSignedFileUrl: (path: string | null | undefined, opts?: { exam?: unknown }) => {
      if (path) fake.signed.push({ path, exam: opts?.exam ?? null });
      return {
        data: path ? `https://files.test/${path}` : null,
        isPending: false,
        isError: false,
        isFetching: false,
        error: null,
        dataUpdatedAt: Date.now(),
        refetch: vi.fn<() => void>(),
      };
    },
  };
});

// Trình xem PDF giả: ghi lại trang được yêu cầu.
vi.mock('../../../components/pdf', () => ({
  PdfViewerLazy: (props: PdfViewerProps) => (
    <div
      data-testid="pdf-viewer"
      data-src={props.src}
      data-page={props.pageRequest?.page ?? ''}
      data-download={String(props.allowDownload ?? false)}
    />
  ),
}));

// Chỉ test dispatch của QuizPage: trả quiz có `paper`.
const learner = vi.hoisted(() => ({ data: null as unknown }));
vi.mock('../../../api/quizzes', () => ({
  useLearnerQuiz: () => ({
    data: learner.data,
    isPending: false,
    isError: false,
    isFetching: false,
    error: null,
    refetch: () => undefined,
  }),
}));

function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.search}</output>;
}

function urlParams(): URLSearchParams {
  return new URLSearchParams(screen.getByTestId('location').textContent ?? '');
}

function renderPage(quiz: PlayerQuiz, opts: { account?: { userId: string } | null } = {}) {
  const router = createMemoryRouter(
    [
      {
        path: '/s/:space/:item',
        element: (
          <>
            <PaperExamPage
              itemId={ITEM}
              title="Đề thi thử THPT"
              summary={null}
              isDraft={false}
              backHref="/s/thpt"
              quiz={quiz}
              account={opts.account ?? null}
              canEdit={false}
            />
            <LocationProbe />
          </>
        ),
      },
    ],
    { initialEntries: ['/s/thpt/de'] },
  );
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

/** Khung nhìn hẹp hơn 1024px (jsdom mặc định rộng 1024px nên `lg` khớp). */
function narrowViewport() {
  vi.spyOn(window, 'matchMedia').mockImplementation(
    (query: string) =>
      ({
        matches: false,
        media: query,
        onchange: null,
        addEventListener: () => undefined,
        removeEventListener: () => undefined,
        addListener: () => undefined,
        removeListener: () => undefined,
        dispatchEvent: () => false,
      }) as MediaQueryList,
  );
}

function savedSession(): Session | null {
  const raw = localStorage.getItem(sessionKey(ITEM));
  return raw ? (JSON.parse(raw) as { session: Session }).session : null;
}

function row(id: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(`[data-question="${id}"]`);
  if (!el) throw new Error(`không thấy dòng ${id}`);
  return el;
}

beforeEach(() => {
  localStorage.clear();
  fake.signed = [];
  keyed = makeQuiz({});
  fake.exam = createFakeExamServer(() => keyed);
  setRevealCacheForTesting(createRevealStore(memoryStore()));
});

afterEach(() => {
  vi.restoreAllMocks();
  setRevealCacheForTesting(null);
  fake.exam = null;
  learner.data = null;
});

/** Đề chỉ thi, mở cho khách, công tắc theo tham số: trang người học nhận bản không có đề (D-74). */
function examOnly(reveal: boolean): PlayerQuiz {
  keyed = makeQuiz({ modes: ['exam'], examAccountsOnly: false, showExplanationInExam: reveal });
  fake.exam = createFakeExamServer(() => keyed);
  return setupSheet(keyed);
}

describe('PaperExamPage', () => {
  it('thi trên đề: cấu hình cố định, tự lưu sau mỗi lần tô, nhảy trang, nộp và xem lại có đáp án', async () => {
    const user = userEvent.setup();
    narrowViewport();
    renderPage(examOnly(true));

    expect(screen.getByRole('heading', { name: 'Đề thi thử THPT' })).toBeInTheDocument();
    expect(screen.getByText('3 câu · đề PDF 4 trang')).toBeInTheDocument();
    // Không có tuỳ chọn trộn / chọn phần / luyện tập; đề chưa hiện trước khi bắt đầu.
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Bắt đầu luyện tập' })).toBeNull();
    expect(screen.queryByTestId('pdf-viewer')).toBeNull();

    await user.click(screen.getByRole('button', { name: '30 phút' }));
    await user.click(screen.getByRole('button', { name: /Bắt đầu thi/ }));

    await waitFor(() => expect(urlParams().get('view')).toBe('play'));
    const start = fake.exam!.calls.find((c) => c.fn === 'start_exam')!;
    const payload = start.args.p_payload as Record<string, unknown>;
    expect(payload.question_ids).toEqual(['q1', 'q2', 'q3']);
    expect(payload.time_limit_s).toBe(1800);
    expect(typeof payload.secret).toBe('string');
    const opened = savedSession()!;
    expect(opened.config).toMatchObject({
      mode: 'exam',
      shuffleQuestions: false,
      shuffleOptions: false,
      count: null,
      sectionIds: [],
      range: null,
      timeLimitSec: 1800,
    });
    expect(opened.exam).toMatchObject({ status: 'open', sessionId: 'exam-session-1' });

    // Ô đề hiện trước (dưới 1024px), PDF ký từ đường dẫn của đề, không cho tải.
    expect(urlParams().get('pane')).toBe('paper');
    const viewer = screen.getByTestId('pdf-viewer');
    expect(viewer).toHaveAttribute('data-src', `https://files.test/${PAPER.storage_path}`);
    expect(viewer).toHaveAttribute('data-download', 'false');
    expect(screen.getByTestId('paper-pane-sheet')).toHaveClass('hidden');

    await user.click(screen.getByRole('button', { name: /Phiếu trả lời \(0\/3\)/ }));
    expect(urlParams().get('pane')).toBe('sheet');
    expect(screen.getByTestId('paper-pane-paper')).toHaveClass('hidden');
    // Ô ẩn vẫn được gắn (trình xem giữ trang).
    expect(screen.getByTestId('pdf-viewer')).toBeInTheDocument();

    await user.click(within(row('q1')).getByRole('radio', { name: 'B' }));
    expect(savedSession()!.answers).toEqual({ q1: 'b' });
    await user.click(within(row('q3')).getByRole('radio', { name: 'C' }));
    expect(savedSession()!.answers).toEqual({ q1: 'b', q3: 'c' });
    expect(screen.getByRole('button', { name: /Phiếu trả lời \(2\/3\)/ })).toBeInTheDocument();
    expect(screen.getByText('Đã tô 2/3')).toBeInTheDocument();

    // Nhảy trang: trình xem nhận trang, dưới 1024px chuyển sang ô đề.
    await user.click(screen.getByRole('button', { name: 'Câu 1: mở trang 3 của đề' }));
    expect(screen.getByTestId('pdf-viewer')).toHaveAttribute('data-page', '3');
    expect(urlParams().get('pane')).toBe('paper');

    // Chưa có điểm: không có vòng đáp án nào trong lúc thi.
    expect(document.querySelector('[data-correct]')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Nộp bài' }));
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog).getByText('Còn 1 câu chưa làm, sẽ tính là bỏ trống.'),
    ).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Nộp bài' }));

    expect(await screen.findByRole('heading', { name: 'Kết quả' })).toBeInTheDocument();
    expect(screen.getByText('Bạn trả lời đúng 1/3 câu.')).toBeInTheDocument();
    const submit = fake.exam!.calls.filter((c) => c.fn === 'submit_exam');
    expect(submit).toHaveLength(1);

    await user.click(screen.getByRole('button', { name: /Xem lại/ }));
    await waitFor(() => expect(urlParams().get('view')).toBe('review'));
    expect(screen.getByRole('heading', { name: 'Xem lại phiếu trả lời' })).toBeInTheDocument();
    // Khách: dòng báo kết quả chỉ giữ 12 giờ ở đầu trang xem lại.
    expect(screen.getByTestId('exam-guest-retention')).toBeInTheDocument();
    expect(urlParams().get('pane')).toBe('sheet');
    expect(row('q1')).toHaveAttribute('data-result', 'correct');
    expect(row('q3')).toHaveAttribute('data-result', 'wrong');
    expect(row('q2')).toHaveAttribute('data-result', 'blank');
    // Công tắc bật: đáp án đúng của mọi câu, kể cả câu bỏ trống, có lời giải.
    expect(within(row('q3')).getByRole('radio', { name: 'A, đáp án đúng' })).toBeInTheDocument();
    expect(within(row('q2')).getByRole('radio', { name: 'C, đáp án đúng' })).toBeInTheDocument();
    await user.click(within(row('q2')).getByRole('button', { name: /Giải thích/ }));
    expect(screen.getByText('Lời giải câu hai.')).toBeInTheDocument();
    // Phiên lưu trên máy không chứa đáp án.
    expect(localStorage.getItem(sessionKey(ITEM))).not.toContain('Lời giải');
  });

  it('công tắc tắt: chỉ điểm và lựa chọn của mình, không đúng / sai, không đáp án', async () => {
    const user = userEvent.setup();
    renderPage(examOnly(false));
    await user.click(screen.getByRole('button', { name: /Bắt đầu thi/ }));
    await waitFor(() => expect(urlParams().get('view')).toBe('play'));
    // Từ 1024px đề và phiếu cùng hiện: nhảy trang không đổi ô trên URL.
    await user.click(screen.getByRole('button', { name: /Phiếu trả lời \(0\/3\)/ }));
    await user.click(screen.getByRole('button', { name: 'Câu 1: mở trang 3 của đề' }));
    expect(screen.getByTestId('pdf-viewer')).toHaveAttribute('data-page', '3');
    expect(urlParams().get('pane')).toBe('sheet');
    await user.click(within(row('q1')).getByRole('radio', { name: 'A' }));
    await user.click(screen.getByRole('button', { name: 'Nộp bài' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Nộp bài' }),
    );

    expect(await screen.findByTestId('quiz-result-no-detail')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Xem lại/ }));
    expect(await screen.findByTestId('quiz-explanations-hidden')).toBeInTheDocument();
    expect(document.querySelector('[data-correct]')).toBeNull();
    expect(document.querySelector('[data-result]')).toBeNull();
    expect(screen.queryByRole('button', { name: /Giải thích/ })).toBeNull();
    expect(within(row('q1')).getByRole('radio', { name: 'A' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });

  it('đề chỉ thi mặc định chỉ cho tài khoản: khách thấy thông báo, không bắt đầu được', () => {
    keyed = makeQuiz({ modes: ['exam'] });
    renderPage(setupSheet(keyed));
    expect(screen.getByTestId('exam-accounts-only')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Bắt đầu thi/ })).toBeNull();
    expect(screen.queryByRole('button', { name: /Bắt đầu luyện tập/ })).toBeNull();
  });

  it('tài khoản thi được đề chỉ cho tài khoản (gửi client_id, không gửi bí mật)', async () => {
    const user = userEvent.setup();
    keyed = makeQuiz({ modes: ['exam'] });
    renderPage(setupSheet(keyed), { account: { userId: 'user-1' } });
    expect(screen.queryByTestId('exam-accounts-only')).toBeNull();
    await user.click(screen.getByRole('button', { name: /Bắt đầu thi/ }));
    await waitFor(() => expect(urlParams().get('view')).toBe('play'));
    const payload = fake.exam!.calls.find((c) => c.fn === 'start_exam')!.args.p_payload as Record<
      string,
      unknown
    >;
    expect(payload.client_id).toBe(savedSession()!.attemptId);
    expect(payload.secret).toBeUndefined();
    await user.click(screen.getByRole('button', { name: 'Nộp bài' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Nộp bài' }),
    );
    await user.click(await screen.findByRole('button', { name: /Xem lại/ }));
    await waitFor(() => expect(urlParams().get('view')).toBe('review'));
    expect(screen.queryByTestId('exam-guest-retention')).toBeNull();
  });

  it('luyện tập trên đề chỉ khi quiz cho luyện tập: tô là biết đúng / sai, kết thúc ra kết quả', async () => {
    const user = userEvent.setup();
    renderPage(keyed);
    expect(screen.getByRole('button', { name: /Bắt đầu thi/ })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Bắt đầu luyện tập/ }));
    await waitFor(() => expect(urlParams().get('view')).toBe('play'));
    expect(fake.exam!.calls).toHaveLength(0);

    await user.click(within(row('q1')).getByRole('radio', { name: 'A' }));
    expect(row('q1')).toHaveAttribute('data-result', 'wrong');
    expect(within(row('q1')).getByRole('radio', { name: 'B, đáp án đúng' })).toBeInTheDocument();
    expect(screen.getByText(/0 đúng · ✗ 1 sai · đã làm 1\/3/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Kết thúc' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Kết thúc' }),
    );
    expect(await screen.findByRole('heading', { name: 'Kết quả' })).toBeInTheDocument();
    expect(savedSession()!.finishedAt).not.toBeNull();
  });

  it('mở lại trang khi đang thi dở: tiếp tục được, giữ lựa chọn', async () => {
    const user = userEvent.setup();
    const sheet = examOnly(false);
    const first = renderPage(sheet);
    await user.click(screen.getByRole('button', { name: /Bắt đầu thi/ }));
    await waitFor(() => expect(urlParams().get('view')).toBe('play'));
    await user.click(within(row('q2')).getByRole('radio', { name: 'D' }));
    first.unmount();

    renderPage(sheet);
    expect(screen.getByRole('heading', { name: 'Tiếp tục phiên dở?' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }));
    expect(within(row('q2')).getByRole('radio', { name: 'D' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });
});

describe('QuizPage chuyển sang đề PDF', () => {
  it('get_quiz_content có paper: trang người học là đề PDF', () => {
    learner.data = setupSheet(makeQuiz({ modes: ['exam'], examAccountsOnly: false }));
    const router = createMemoryRouter(
      [
        {
          path: '/',
          element: (
            <QuizPage itemId={ITEM} title="Đề PDF" summary={null} isDraft={false} backHref="/s/x" />
          ),
        },
      ],
      { initialEntries: ['/'] },
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </QueryClientProvider>,
    );
    return screen.findByRole('button', { name: /Bắt đầu thi/ }).then((btn) => {
      expect(btn).toBeInTheDocument();
      expect(screen.getByText('3 câu · đề PDF 4 trang')).toBeInTheDocument();
    });
  });
  it('bản lưu offline có paper: hiện dải báo offline trên trang đề PDF', async () => {
    const data = setupSheet(makeQuiz({ modes: ['exam'], examAccountsOnly: false }));
    markOfflineCopy(data, Date.now());
    learner.data = data;
    const router = createMemoryRouter(
      [
        {
          path: '/',
          element: (
            <QuizPage itemId={ITEM} title="Đề PDF" summary={null} isDraft={false} backHref="/s/x" />
          ),
        },
      ],
      { initialEntries: ['/'] },
    );
    render(
      <QueryClientProvider client={new QueryClient()}>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </QueryClientProvider>,
    );
    expect(await screen.findByRole('button', { name: /Bắt đầu thi/ })).toBeInTheDocument();
    expect(screen.getByText(/Đang dùng bản đã lưu lúc/)).toBeInTheDocument();
  });
});

describe('đề PDF chỉ giao khi bấm Bắt đầu (D-74)', () => {
  const PDF = `https://files.test/${PAPER.storage_path}`;

  it('trước Bắt đầu không ký file đề; bắt đầu rồi ký theo phiên và bí mật của khách', async () => {
    const user = userEvent.setup();
    renderPage(examOnly(false));
    expect(screen.getByText(/Đề chỉ hiện sau khi bấm Bắt đầu/)).toBeInTheDocument();
    expect(fake.signed).toEqual([]);
    await user.click(screen.getByRole('button', { name: /Bắt đầu thi/ }));
    expect(await screen.findByTestId('pdf-viewer')).toHaveAttribute('data-src', PDF);
    const { sessionId, secret } = savedSession()!.exam!;
    expect(fake.signed.at(-1)).toEqual({
      path: PAPER.storage_path,
      exam: { session_id: sessionId, secret },
    });
    // Đề tới ngay trong phản hồi start_exam, không gọi thêm.
    expect(fake.exam!.calls.map((c) => c.fn)).not.toContain('get_exam_paper');
  });

  it('tải lại giữa giờ, máy không còn đề: lấy lại đề của đúng phiên; mất mạng thì báo và thử lại', async () => {
    const user = userEvent.setup();
    const sheet = examOnly(false);
    const first = renderPage(sheet);
    await user.click(screen.getByRole('button', { name: /Bắt đầu thi/ }));
    await screen.findByTestId('pdf-viewer');
    first.unmount();
    localStorage.removeItem(`${sessionKey(ITEM)}:paper`);

    fake.exam!.intercept = (fn) => (fn === 'get_exam_paper' ? NETWORK_ERROR : null);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    renderPage(sheet);
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }));
    expect(await screen.findByText(/Câu trả lời của bạn vẫn còn/)).toBeInTheDocument();
    expect(screen.queryByTestId('pdf-viewer')).toBeNull();

    fake.exam!.intercept = null;
    vi.restoreAllMocks();
    await user.click(screen.getByRole('button', { name: /Thử lại/ }));
    expect(await screen.findByTestId('pdf-viewer')).toHaveAttribute('data-src', PDF);
    expect(fake.exam!.sessions.size).toBe(1);
  });

  it('người soạn thay file đề trong lúc thi: tải lại thì mở file mới', async () => {
    const user = userEvent.setup();
    const sheet = examOnly(false);
    const first = renderPage(sheet);
    await user.click(screen.getByRole('button', { name: /Bắt đầu thi/ }));
    await screen.findByTestId('pdf-viewer');
    first.unmount();
    keyed = { ...keyed, paper: { ...PAPER, storage_path: `${PAPER.storage_path}.moi` } };
    renderPage(sheet);
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }));
    await waitFor(() =>
      expect(screen.getByTestId('pdf-viewer')).toHaveAttribute('data-src', `${PDF}.moi`),
    );
  });

  it('mất phản hồi khi đã chọn 45 phút: tải lại vẫn giữ 45 phút và vào đúng phiên cũ', async () => {
    const user = userEvent.setup();
    const sheet = examOnly(false);
    const first = renderPage(sheet);
    const server = fake.exam!;
    const handle = server.handle.bind(server);
    server.handle = (fn, args) => {
      const r = handle(fn, args);
      return fn === 'start_exam' ? NETWORK_ERROR : r;
    };
    await user.click(screen.getByRole('button', { name: '45 phút' }));
    await user.click(screen.getByRole('button', { name: /Bắt đầu thi/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/không mất thêm lượt/);
    first.unmount();
    server.handle = handle;
    renderPage(sheet);
    expect(screen.getByRole('button', { name: '45 phút' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: /Bắt đầu thi/ }));
    expect(await screen.findByTestId('pdf-viewer')).toBeInTheDocument();
    expect(server.sessions.size).toBe(1);
  });
});

describe('đề PDF cố định thời gian (D-68)', () => {
  it('không chọn phút; bài mở với giờ của server và cờ strict', async () => {
    const user = userEvent.setup();
    keyed = makeQuiz({
      modes: ['exam'],
      examAccountsOnly: false,
      timeLocked: true,
      defaultTimeMin: 90,
    });
    renderPage(setupSheet(keyed));
    expect(screen.getByTestId('fixed-time')).toHaveTextContent('90 phút, cố định');
    expect(screen.queryByRole('button', { name: '30 phút' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Bắt đầu thi' }));
    await screen.findByTestId('paper-bar');
    expect(savedSession()?.config.timeLimitSec).toBe(5400);
    expect(savedSession()?.exam?.strict).toBe(true);
  });
});
