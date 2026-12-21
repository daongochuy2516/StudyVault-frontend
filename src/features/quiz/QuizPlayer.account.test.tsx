import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/ui';
import { buildSession, PROGRESS_KEY, saveSession, sessionKey, type Session } from './engine';
import { config, q } from './engine/testing';
import { createFakeProgressServer, type FakeProgressServer } from './progress/testing';
import { QuizPlayer } from './QuizPage';
import { DEFAULT_QUIZ_SETTINGS, type QuizData } from './types';

// Trình làm quiz với tài khoản: tiến độ đi qua tầng api thật tới server giả (thay client Supabase).
const fake = vi.hoisted(() => ({ server: null as FakeProgressServer | null }));
vi.mock('../../api/client', () => ({
  db: () => {
    if (!fake.server) throw new Error('chưa dựng server giả');
    return fake.server.client;
  },
}));

const ITEM = 'item-acc';
const quiz: QuizData = {
  item_id: ITEM,
  language: 'vi',
  settings: DEFAULT_QUIZ_SETTINGS,
  question_count: 2,
  updated_at: '2026-01-01T00:00:00Z',
  sections: [{ id: 's1', key: 'c1', title: 'Chương 1', description: null, sort_order: 0 }],
  questions: [
    q({
      id: 'q1',
      number: 1,
      stem_md: 'Vật chất là gì?',
      options: [
        { id: 'a', md: 'Phạm trù triết học' },
        { id: 'b', md: 'Một đồ vật' },
      ],
      answer: 'a',
    }),
    q({
      id: 'q2',
      number: 2,
      sort_order: 2,
      stem_md: 'Ý thức là gì?',
      options: [
        { id: 'a', md: 'Năng lượng' },
        { id: 'b', md: 'Sự phản ánh thế giới' },
      ],
      answer: 'b',
    }),
  ],
};

function seedPrefs() {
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
    }),
  );
}

function renderPlayer(initial = '/', opts: { serverExam?: boolean } = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const router = createMemoryRouter(
    [
      {
        path: '/',
        element: (
          <QuizPlayer
            quiz={quiz}
            itemId={ITEM}
            title="Triết học"
            summary={null}
            isDraft={false}
            backHref="/s/triet"
            account={{ userId: 'user-1' }}
            serverExam={opts.serverExam}
          />
        ),
      },
    ],
    { initialEntries: [initial] },
  );
  render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <RouterProvider router={router} />
      </ToastProvider>
    </QueryClientProvider>,
  );
  return client;
}

function savedSession(): Session {
  return (JSON.parse(localStorage.getItem(sessionKey(ITEM)) ?? '{}') as { session: Session })
    .session;
}

function submitCalls(server: FakeProgressServer) {
  return server.calls
    .filter((c) => c.fn === 'submit_attempt')
    .map(
      (c) => c.args.p_payload as { final: boolean; client_id: string; answers: { q: string }[] },
    );
}

beforeEach(() => {
  localStorage.clear();
  fake.server = createFakeProgressServer(quiz);
});
afterEach(() => {
  fake.server = null;
});

describe('QuizPlayer với tài khoản', () => {
  it('đọc câu sai / đánh dấu từ server, ghi từng câu rồi nộp cùng client_id, không ghi tập sai của khách', async () => {
    const server = fake.server!;
    server.stats.set('q2', { seen: 1, correct: 0, wrong: 1, lastOk: false, flagged: false });
    server.stats.set('q1', { seen: 0, correct: 0, wrong: 0, lastOk: null, flagged: true });
    const user = userEvent.setup();
    seedPrefs();
    const client = renderPlayer();

    expect(
      await screen.findByRole('button', { name: 'Làm lại 1 câu sai (mọi thiết bị)' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Chỉ câu đã đánh dấu (1)' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Bắt đầu/ }));

    const session = savedSession();
    expect(session.attemptId).toMatch(/^[0-9a-f-]{36}$/);
    expect(session.flagged).toEqual(['q1']);

    await user.click(screen.getByRole('radio', { name: /Một đồ vật/ })); // q1 sai
    await waitFor(() => expect(client.isMutating()).toBe(0));
    expect(submitCalls(server)).toEqual([
      expect.objectContaining({
        final: false,
        client_id: session.attemptId,
        answers: [{ q: 'q1', c: 'b', f: true }],
      }),
    ]);
    expect(server.stats.get('q1')).toMatchObject({ seen: 1, wrong: 1, lastOk: false });

    await user.click(screen.getAllByRole('button', { name: /Kết thúc/ })[0]!);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Kết thúc' }));
    expect(screen.getByRole('heading', { name: 'Kết quả' })).toBeInTheDocument();
    await waitFor(() => expect(server.attempts.get(session.attemptId!)?.finished).toBe(true));
    const final = submitCalls(server).at(-1);
    expect(final).toMatchObject({ final: true, client_id: session.attemptId });
    expect(final?.answers.map((a) => a.q)).toEqual(['q1', 'q2']);
    // Câu đã ghi lúc luyện tập không bị tính lại
    expect(server.stats.get('q1')?.seen).toBe(1);
    expect(await screen.findByText('Đã lưu vào tài khoản')).toBeInTheDocument();

    const guest = JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? '{}') as {
      wrong: Record<string, string[]>;
    };
    expect(guest.wrong).toEqual({});
  });

  it('phiên dở lưu từ trước chưa có attemptId thì được gán khi mở lại', async () => {
    saveSession(localStorage, buildSession(quiz, config(), 1, Date.now()), undefined, 'user-1');
    renderPlayer('/?view=play');
    expect(await screen.findByText('Câu 1/2')).toBeInTheDocument();
    expect(savedSession().attemptId).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('phiên dở của người khác trên cùng máy (tài khoản khác, khách) không mở lại được', async () => {
    saveSession(localStorage, buildSession(quiz, config(), 1, Date.now()), undefined, 'user-2');
    renderPlayer('/?view=play');
    // Không có phiên của user-1: về màn thiết lập, phiên của user-2 còn nguyên.
    expect(await screen.findByRole('button', { name: /Bắt đầu/ })).toBeInTheDocument();
    expect(screen.queryByText('Câu 1/2')).toBeNull();
    expect(
      (JSON.parse(localStorage.getItem(sessionKey(ITEM)) ?? '{}') as { owner?: string }).owner,
    ).toBe('user-2');
  });

  it('thi thử chấm trên máy chủ: start_exam theo client_id, submit_exam, không bao giờ submit_attempt', async () => {
    const server = fake.server!;
    const user = userEvent.setup();
    localStorage.setItem(
      PROGRESS_KEY,
      JSON.stringify({
        version: 1,
        wrong: {},
        prefs: {
          mode: 'exam',
          count: null,
          timeMin: null,
          shuffleQuestions: false,
          shuffleOptions: false,
        },
      }),
    );
    renderPlayer('/', { serverExam: true });
    await user.click(await screen.findByRole('button', { name: /Bắt đầu/ }));
    expect(await screen.findByText('Câu 1/2')).toBeInTheDocument();
    const start = server.calls.find((c) => c.fn === 'start_exam')!;
    const payload = start.args.p_payload as { client_id?: string; secret?: string };
    expect(payload.client_id).toBe(savedSession().attemptId);
    expect(payload.secret).toBeUndefined();

    await user.click(screen.getByRole('radio', { name: /Phạm trù triết học/ }));
    await user.click(screen.getAllByRole('button', { name: /Nộp bài/ })[0]!);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Nộp bài' }));
    expect(await screen.findByText('Bạn trả lời đúng 1/2 câu.')).toBeInTheDocument();
    expect(server.calls.filter((c) => c.fn === 'submit_exam')).toHaveLength(1);
    expect(submitCalls(server)).toEqual([]);
    expect(savedSession().exam?.status).toBe('graded');
    // Bài thi đã chấm của tài khoản nằm trên server: báo đã lưu (FA review #3).
    expect(screen.getByText('Đã lưu vào tài khoản')).toBeInTheDocument();
    // Tài khoản: kết quả giữ lâu dài, không có dòng "khách chỉ giữ 12 giờ".
    expect(screen.queryByTestId('exam-guest-retention')).not.toBeInTheDocument();
  });
});
