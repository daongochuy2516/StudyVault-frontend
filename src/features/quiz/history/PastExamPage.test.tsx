import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setRevealCacheForTesting } from '../../../api/offline';
import { queryKeys } from '../../../api/keys';
import { AuthContext, type AuthState } from '../../../auth/AuthContext';
import type { PdfViewerProps } from '../../../components/pdf';
import { ToastProvider } from '../../../components/ui';
import { createRevealStore } from '../../../lib/offline/revealStore';
import { memoryStore } from '../../../lib/offline/store';
import { buildSession, saveSession, sessionKey, type Choice, type Session } from '../engine';
import { q } from '../engine/testing';
import {
  createFakeExamServer,
  NETWORK_ERROR,
  rpcError,
  setupSheet,
  type FakeExamServer,
} from '../exam/testing';
import QuizPage from '../QuizPage';
import { DEFAULT_QUIZ_SETTINGS, type QuizData, type QuizPaper, type QuizSettings } from '../types';

const ITEM = 'quiz-1';
const USER = 'user-1';
const PAPER: QuizPaper = {
  storage_path: 'content/space/quiz-1/de.pdf',
  original_name: 'de.pdf',
  size_bytes: 1000,
  page_count: 4,
  allow_download: false,
};

const h = vi.hoisted(() => ({
  exam: null as FakeExamServer | null,
  account: null as { userId: string } | null,
  quiz: null as unknown,
  signed: [] as { path: string; exam: unknown }[],
}));

vi.mock('../../../auth/AuthContext', async (orig) => ({
  ...(await orig<typeof import('../../../auth/AuthContext')>()),
  useAccountIdentity: () => h.account,
}));
vi.mock('../../../api/client', () => ({
  db: () => ({
    rpc: async (fn: string, args: Record<string, unknown>) => {
      const r = h.exam?.handle(fn, args) ?? rpcError('not_found');
      return { data: r.data ?? null, error: r.error ?? null };
    },
  }),
}));
vi.mock('../../../api/quizzes', () => ({
  useLearnerQuiz: () => ({
    data: h.quiz,
    isPending: false,
    isError: false,
    isFetching: false,
    error: null,
  }),
}));
vi.mock('../../../api/files', async (orig) => ({
  ...(await orig<typeof import('../../../api/files')>()),
  useSignedFileUrl: (path: string, opts?: { exam?: unknown }) => {
    h.signed.push({ path, exam: opts?.exam ?? null });
    return { data: `https://files.test/${path}`, isPending: false, isError: false };
  },
}));
vi.mock('../../../components/pdf', () => ({
  PdfViewerLazy: (props: PdfViewerProps) => <div data-testid="pdf-viewer" data-src={props.src} />,
}));

let quiz: QuizData;

function setQuiz(settings: Partial<QuizSettings>, paper: QuizPaper | null = null) {
  quiz = {
    item_id: ITEM,
    language: 'vi',
    settings: { ...DEFAULT_QUIZ_SETTINGS, modes: ['exam'], ...settings },
    question_count: 3,
    updated_at: '2026-01-01T00:00:00Z',
    sections: [{ id: 's1', key: 'p1', title: 'Phần I', description: null, sort_order: 0 }],
    questions: [
      q({
        id: 'q1',
        number: 1,
        stem_md: 'Đề câu một',
        answer: 'b',
        explanation_md: 'Lời giải một',
      }),
      q({ id: 'q2', number: 2, stem_md: 'Đề câu hai', answer: 'c', sort_order: 2 }),
      q({ id: 'q3', number: 3, stem_md: 'Đề câu ba', answer: 'a', sort_order: 3 }),
    ],
    paper,
  };
  h.quiz = setupSheet(quiz);
}

/** Bài tài khoản đã nộp trên server; trả về mã phiên. */
function submitted(answers: Record<string, Choice>, at: string, ids = ['q1', 'q2', 'q3']): string {
  const start = h.exam!.handle('start_exam', {
    p_payload: { client_id: crypto.randomUUID(), question_ids: ids },
  });
  const id = (start!.data as { session_id: string }).session_id;
  h.exam!.handle('submit_exam', {
    p_payload: {
      session_id: id,
      final: true,
      answers: Object.entries(answers).map(([qid, c]) => ({ q: qid, c })),
    },
  });
  h.exam!.sessions.get(id)!.submittedAt = at;
  return id;
}

/** Bài đang làm dở trên server; trả về mã phiên. */
function openOnServer(): string {
  const start = h.exam!.handle('start_exam', {
    p_payload: { client_id: crypto.randomUUID(), question_ids: ['q1', 'q2', 'q3'], strict: true },
  });
  return (start!.data as { session_id: string }).session_id;
}

/** Bài thi lưu trên máy của tài khoản. */
function saveLocal(patch: Partial<Session>) {
  const built = buildSession(
    h.quiz as QuizData,
    {
      mode: 'exam',
      sectionIds: [],
      range: null,
      count: null,
      shuffleQuestions: false,
      shuffleOptions: false,
      timeLimitSec: null,
    },
    1,
  );
  saveSession(
    localStorage,
    { ...built, attemptId: crypto.randomUUID(), ...patch },
    undefined,
    USER,
  );
}

function renderAt(search: string, auth: AuthState | null = null) {
  const router = createMemoryRouter(
    [
      {
        path: '/s/:space/:item',
        element: (
          <QuizPage
            itemId={ITEM}
            title="Đề ôn tập"
            summary={null}
            isDraft={false}
            backHref="/s/thpt"
            modes={['exam']}
          />
        ),
      },
    ],
    { initialEntries: [`/s/thpt/de${search}`] },
  );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <AuthContext.Provider value={auth}>
      <QueryClientProvider client={client}>
        <ToastProvider>
          <RouterProvider router={router} />
        </ToastProvider>
      </QueryClientProvider>
    </AuthContext.Provider>,
  );
  return { router, client };
}

const pastLinks = () => document.querySelectorAll('a[href*="exam="]');
const item = (text: string) => screen.getByText(text).closest('li')!;

beforeEach(() => {
  localStorage.clear();
  vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
  h.account = { userId: USER };
  h.signed = [];
  h.exam = createFakeExamServer(() => quiz);
  setQuiz({ showExplanationInExam: true });
  setRevealCacheForTesting(createRevealStore(memoryStore()));
});
afterEach(() => {
  vi.restoreAllMocks();
  setRevealCacheForTesting(null);
});

describe('bài đã nộp', () => {
  it('Thiết lập → danh sách mới nộp trước → xem lại bài cũ có đáp án → về danh sách', async () => {
    const user = userEvent.setup();
    submitted({ q1: 'a', q2: 'c' }, '2026-12-01T03:00:00Z');
    submitted({ q1: 'b', q2: 'c', q3: 'a' }, '2026-12-05T03:00:00Z');
    const { router } = renderAt('');

    await user.click(await screen.findByRole('link', { name: 'Bài đã nộp (2)' }));
    expect(await screen.findByRole('heading', { name: 'Bài đã nộp' })).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2));
    const rows = screen.getAllByRole('listitem');
    expect(rows[0]).toHaveTextContent('100%');
    expect(rows[0]).toHaveTextContent('05/12/2026');
    expect(rows[1]).toHaveTextContent('1/3 đúng');

    await user.click(within(rows[1]!).getByRole('link'));
    expect(await screen.findByRole('heading', { name: 'Đề ôn tập' })).toBeInTheDocument();
    expect(await screen.findByText('Bạn trả lời đúng 1/3 câu.')).toBeInTheDocument();
    expect(screen.getByText(/1 sai · 1 bỏ trống/)).toBeInTheDocument();
    expect(within(item('Đề câu một')).getByText('Sai')).toBeInTheDocument();
    expect(within(item('Đề câu một')).getByText('Lời giải một')).toBeInTheDocument();
    expect(within(item('Đề câu ba')).getByText('Bỏ trống')).toBeInTheDocument();
    // Câu đánh dấu chỉ có trên máy đã làm bài: không có bộ lọc đó.
    expect(screen.queryByRole('button', { name: /^Đánh dấu/ })).toBeNull();
    await user.click(screen.getByRole('button', { name: /^Sai/ }));
    expect(router.state.location.search).toContain('filter=wrong');
    expect(screen.queryByText('Đề câu hai')).toBeNull();

    await user.click(screen.getByRole('link', { name: 'Bài đã nộp' }));
    expect(router.state.location.search).toBe('?view=history');
    await user.click(await screen.findByRole('link', { name: 'Thiết lập' }));
    expect(await screen.findByRole('button', { name: /^Bắt đầu/ })).toBeInTheDocument();
    // Chỉ đọc: không để lại phiên nào trên máy.
    expect(localStorage.getItem(sessionKey(ITEM))).toBeNull();
  });

  it('mở từ /me: không có nút về danh sách của quiz, đổi bộ lọc vẫn nhớ chỗ mở', async () => {
    const user = userEvent.setup();
    const id = submitted({ q1: 'a' }, '2026-12-01T03:00:00Z');
    const { router } = renderAt(`?view=history&exam=${id}&from=me`);
    await screen.findByText('Đề câu một');
    expect(screen.queryByRole('link', { name: 'Bài đã nộp' })).toBeNull();
    await user.click(screen.getByRole('button', { name: /^Sai/ }));
    expect(router.state.location.search).toBe(`?view=history&exam=${id}&from=me&filter=wrong`);
  });

  it('chưa nộp bài nào: không có nút', async () => {
    renderAt('');
    await screen.findByRole('button', { name: /^Bắt đầu/ });
    await waitFor(() => expect(h.exam!.calls.map((c) => c.fn)).toContain('my_exam_history'));
    expect(screen.queryByRole('link', { name: /Bài đã nộp/ })).toBeNull();
  });

  it('khách mở link: nhắc đăng nhập, không hỏi server', async () => {
    h.account = null;
    renderAt('?view=history&exam=exam-session-1');
    expect(await screen.findByText('Đăng nhập để xem bài đã nộp')).toBeInTheDocument();
    expect(h.exam!.calls).toEqual([]);
  });

  it('công tắc tắt: chỉ có điểm và lựa chọn của mình', async () => {
    setQuiz({ showExplanationInExam: false });
    const id = submitted({ q1: 'a' }, '2026-12-01T03:00:00Z');
    renderAt(`?view=history&exam=${id}`);
    expect(await screen.findByTestId('quiz-explanations-hidden')).toBeInTheDocument();
    expect(screen.getByText('Đề câu một')).toBeInTheDocument();
    expect(screen.queryByText('Lời giải một')).toBeNull();
    expect(within(item('Đề câu một')).queryByText('Sai')).toBeNull();
  });

  it('đang thi dở quiz này: không mở bài cũ, không xin đáp án của bài đó', async () => {
    const id = submitted({ q1: 'a' }, '2026-12-01T03:00:00Z');
    saveLocal({ exam: { status: 'open', sessionId: openOnServer() } });
    renderAt(`?view=history&exam=${id}`);
    expect(await screen.findByText('Đang thi thử dở')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Tiếp tục' })).toHaveAttribute(
      'href',
      '/s/thpt/de?view=play',
    );
    expect(h.exam!.calls.map((c) => c.fn)).not.toContain('get_exam_review');
  });

  it('máy đã làm bài: giữ thứ tự phương án đã trộn và câu đánh dấu của đúng bài đó', async () => {
    const id = submitted({ q1: 'a' }, '2026-12-01T03:00:00Z');
    saveLocal({
      finishedAt: 5,
      flagged: ['q2'],
      optionOrder: { q1: ['c', 'b', 'a', 'd'] },
      exam: { status: 'graded', sessionId: id },
    });
    renderAt(`?view=history&exam=${id}`);
    await screen.findByText('Đề câu một');
    expect(screen.getByRole('button', { name: /^Đánh dấu/ })).toHaveTextContent('1');
    const text = item('Đề câu một').textContent!;
    const options = quiz.questions[0]!.options;
    const at = (o: string) => text.indexOf(options.find((x) => x.id === o)!.md);
    expect(at('c')).toBeLessThan(at('b'));
    expect(at('b')).toBeLessThan(at('a'));
  });

  it('câu đã bị gỡ khỏi quiz: điểm giữ nguyên, báo số câu không hiện được', async () => {
    const id = submitted({ q1: 'b' }, '2026-12-01T03:00:00Z');
    const paper = h.exam!.handle('get_exam_paper', { p_session_id: id })!;
    const content = (paper.data as { content: { questions: { id: string }[] } }).content;
    content.questions = content.questions.filter((x) => x.id !== 'q3');
    h.exam!.intercept = (fn) => (fn === 'get_exam_paper' ? paper : null);
    renderAt(`?view=history&exam=${id}`);
    expect(await screen.findByText('Bạn trả lời đúng 1/3 câu.')).toBeInTheDocument();
    expect(screen.getByText(/^1 câu đã bị gỡ khỏi quiz/)).toBeInTheDocument();
    expect(screen.queryByText('Đề câu ba')).toBeNull();
    // Bộ lọc đếm câu đang hiện (server tính 2 câu trống, một câu đã bị gỡ).
    expect(screen.getByRole('button', { name: /^Bỏ trống/ })).toHaveTextContent('1');
  });

  it('bài chờ gửi vẫn tự gửi khi đang xem danh sách, và hiện ngay trong danh sách', async () => {
    submitted({ q1: 'a' }, '2026-12-01T03:00:00Z');
    saveLocal({
      answers: { q1: 'b' },
      finishedAt: Date.now(),
      exam: { status: 'pending', sessionId: openOnServer() },
    });
    h.exam!.intercept = (fn) => (fn === 'submit_exam' ? NETWORK_ERROR : null);
    renderAt('?view=history');
    await waitFor(() => expect(pastLinks()).toHaveLength(1));
    await waitFor(() => expect(h.exam!.calls.some((c) => c.fn === 'submit_exam')).toBe(true));
    h.exam!.intercept = null;
    window.dispatchEvent(new Event('online'));
    await waitFor(() => expect(pastLinks()).toHaveLength(2));
  });

  it('ghé danh sách rồi quay lại: lựa chọn ở màn Thiết lập còn nguyên', async () => {
    const user = userEvent.setup();
    submitted({ q1: 'a' }, '2026-12-01T03:00:00Z');
    renderAt('');
    const count = await screen.findByRole('textbox', { name: 'Nhập số câu khác' });
    await user.type(count, '2');
    await user.click(await screen.findByRole('link', { name: 'Bài đã nộp (1)' }));
    await user.click(await screen.findByRole('link', { name: 'Thiết lập' }));
    expect(await screen.findByRole('textbox', { name: 'Nhập số câu khác' })).toHaveValue('2');
  });

  it('tác giả sửa đáp án sau khi nộp: báo điểm theo đáp án lúc nộp', async () => {
    const id = submitted({ q1: 'b', q2: 'c' }, '2026-12-01T03:00:00Z');
    const review = h.exam!.handle('get_exam_review', { p_session_id: id })!;
    renderAt(`?view=history&exam=${id}`);
    await screen.findByText('Đề câu một');
    expect(screen.queryByText(/được sửa đáp án sau khi bạn nộp/)).toBeNull();
    cleanup();

    const data = structuredClone(review.data) as { results: { q: string; answer: unknown }[] };
    data.results.find((r) => r.q === 'q1')!.answer = 'c';
    h.exam!.intercept = (fn) => (fn === 'get_exam_review' ? { data, error: null } : null);
    renderAt(`?view=history&exam=${id}`);
    expect(
      await screen.findByText(/^1 câu đã được sửa đáp án sau khi bạn nộp/),
    ).toBeInTheDocument();
    expect(screen.getByText('Bạn trả lời đúng 2/3 câu.')).toBeInTheDocument();
  });

  it('tab khác vừa bắt đầu bài mới: mở bài cũ hay màn kết quả ở tab này không đè bài đó', async () => {
    const user = userEvent.setup();
    const old = submitted({ q1: 'a' }, '2026-12-01T03:00:00Z');
    // Điểm lưu trên máy khác câu trả lời của server: màn kết quả sẽ muốn ghi lại.
    saveLocal({ finishedAt: 5, exam: { status: 'graded', sessionId: old } });
    const { router } = renderAt('?view=history');
    await waitFor(() => expect(pastLinks()).toHaveLength(1));
    const live = openOnServer();
    saveLocal({ answers: { q1: 'b' }, exam: { status: 'open', sessionId: live } });
    const written = localStorage.getItem(sessionKey(ITEM));

    await user.click(pastLinks()[0]!);
    await screen.findByText('Đề câu một');
    expect(localStorage.getItem(sessionKey(ITEM))).toBe(written);

    await router.navigate('/s/thpt/de?view=result');
    await waitFor(() => expect(screen.queryByText('Đề câu một')).toBeNull());
    expect(localStorage.getItem(sessionKey(ITEM))).toBe(written);
  });

  it('màn kết quả vẫn cập nhật điểm lưu trên máy theo server', async () => {
    const id = submitted({ q1: 'b' }, '2026-12-01T03:00:00Z');
    saveLocal({ finishedAt: 5, exam: { status: 'graded', sessionId: id } });
    renderAt('?view=result');
    await waitFor(() =>
      expect(JSON.parse(localStorage.getItem(sessionKey(ITEM))!).session.exam.grade).toMatchObject({
        sessionId: id,
      }),
    );
  });

  it('bài đã mở rồi bị xoá: lần hỏi lại báo không tìm thấy, không hiện bản trong cache', async () => {
    const id = submitted({ q1: 'b' }, '2026-12-01T03:00:00Z');
    const { client } = renderAt(`?view=history&exam=${id}`);
    expect(await screen.findByText('Đề câu một')).toBeInTheDocument();
    h.exam!.sessions.delete(id);
    await client.invalidateQueries({ queryKey: queryKeys.exams.all });
    expect(await screen.findByText('Không tìm thấy bài này')).toBeInTheDocument();
    expect(screen.queryByText('Đề câu một')).toBeNull();
  });

  it('có đăng nhập mà chưa đọc được hồ sơ: báo lỗi mạng, không bảo đăng nhập', async () => {
    h.account = null;
    const refreshProfile = vi.fn<() => Promise<void>>(async () => undefined);
    renderAt('?view=history', {
      status: 'ready',
      user: { id: USER },
      isAnonymous: false,
      profile: null,
      refreshProfile,
    } as unknown as AuthState);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Thử lại' }));
    expect(refreshProfile).toHaveBeenCalledOnce();
    expect(screen.queryByText('Đăng nhập để xem bài đã nộp')).toBeNull();
  });

  it('bài không còn / của người khác: báo không tìm thấy; mất mạng: báo lỗi, thử lại được', async () => {
    const user = userEvent.setup();
    const id = submitted({ q1: 'b' }, '2026-12-01T03:00:00Z');
    h.exam!.intercept = () => rpcError('not_found');
    const { router } = renderAt(`?view=history&exam=${id}`);
    expect(await screen.findByText('Không tìm thấy bài này')).toBeInTheDocument();

    h.exam!.intercept = () => NETWORK_ERROR;
    await router.navigate('/s/thpt/de?view=history');
    const retry = await screen.findByRole('button', { name: 'Thử lại' });
    h.exam!.intercept = null;
    await user.click(retry);
    expect(await screen.findByText('33.3%')).toBeInTheDocument();
  });

  it('đề PDF: đề ký theo đúng phiên cũ, phiếu trả lời chỉ đọc có đúng / sai', async () => {
    setQuiz({ showExplanationInExam: true }, PAPER);
    const id = submitted({ q1: 'b', q2: 'a' }, '2026-12-01T03:00:00Z');
    renderAt(`?view=history&exam=${id}`);
    expect(await screen.findByTestId('pdf-viewer')).toHaveAttribute(
      'data-src',
      `https://files.test/${PAPER.storage_path}`,
    );
    expect(h.signed.every((s) => JSON.stringify(s.exam) === `{"session_id":"${id}"}`)).toBe(true);
    const row = (qid: string) => document.querySelector(`[data-question="${qid}"]`);
    expect(row('q1')).toHaveAttribute('data-result', 'correct');
    expect(row('q2')).toHaveAttribute('data-result', 'wrong');
    expect(row('q3')).toHaveAttribute('data-result', 'blank');
    expect(screen.getByTestId('past-exam-score')).toHaveTextContent('Bạn trả lời đúng 1/3 câu.');
  });

  it('đề PDF: nút Bài đã nộp có ở màn Thiết lập', async () => {
    setQuiz({}, PAPER);
    submitted({ q1: 'b' }, '2026-12-01T03:00:00Z');
    renderAt('');
    expect(await screen.findByRole('link', { name: 'Bài đã nộp (1)' })).toBeInTheDocument();
  });
});
