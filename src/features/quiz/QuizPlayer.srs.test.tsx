import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/ui';
import { PROGRESS_KEY, sessionKey, type Session } from './engine';
import { q } from './engine/testing';
import { createFakeProgressServer, type FakeProgressServer } from './progress/testing';
import { QuizPlayer } from './QuizPage';
import { DEFAULT_QUIZ_SETTINGS, type QuizData } from './types';

// P6-12: "Ôn tập đến hạn" trên màn Thiết lập và "Lần ôn tới" ở màn kết quả (tài khoản), qua tầng
// api thật tới server giả. Khách không có thẻ này.
const fake = vi.hoisted(() => ({ server: null as FakeProgressServer | null }));
vi.mock('../../api/client', () => ({
  db: () => {
    if (!fake.server) throw new Error('chưa dựng server giả');
    return fake.server.client;
  },
}));

const ITEM = 'item-srs';
const quiz: QuizData = {
  item_id: ITEM,
  language: 'vi',
  settings: DEFAULT_QUIZ_SETTINGS,
  question_count: 3,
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
      tags: ['khai-niem'],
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
    q({
      id: 'q3',
      number: 3,
      sort_order: 3,
      type: 'short_text',
      stem_md: 'Ai viết Tuyên ngôn độc lập 1945?',
      options: [],
      answer: ['Hồ Chí Minh'],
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

function renderPlayer(initial = '/', account: { userId: string } | null = { userId: 'user-1' }) {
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
            account={account}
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
  return { client, router };
}

function savedSession(): Session {
  return (JSON.parse(localStorage.getItem(sessionKey(ITEM)) ?? '{}') as { session: Session })
    .session;
}

beforeEach(() => {
  localStorage.clear();
  seedPrefs();
  fake.server = createFakeProgressServer(quiz);
});
afterEach(() => {
  fake.server = null;
});

describe('Ôn tập đến hạn (tài khoản)', () => {
  it('có câu đến hạn: thẻ hiện số câu, bấm thì phiên chỉ gồm các câu đó (bỏ câu không còn trong quiz)', async () => {
    const server = fake.server!;
    server.due = ['q3', 'ghost', 'q1'];
    const user = userEvent.setup();
    renderPlayer();

    const start = await screen.findByRole('button', { name: 'Ôn tập đến hạn (2)' });
    expect(screen.getByTestId('due-review-card')).toHaveTextContent('2 câu đến hạn ôn');
    expect(server.calls).toContainEqual({
      fn: 'my_due_questions',
      args: { p_quiz_id: ITEM, p_limit: 200 },
    });
    await user.click(start);

    const session = savedSession();
    expect([...session.questionOrder].sort()).toEqual(['q1', 'q3']);
    // Giữ thứ tự server trả (quá hạn lâu nhất trước); phiên tự sắp theo quiz / trộn.
    expect(session.config.onlyQuestionIds).toEqual(['q3', 'q1']);
    expect(screen.getByText('Câu 1/2')).toBeInTheDocument();
  });

  it('bộ lọc thẻ đang chọn không làm phiên ôn ít câu hơn số trên nút', async () => {
    const server = fake.server!;
    server.due = ['q2'];
    const user = userEvent.setup();
    renderPlayer();
    await screen.findByRole('button', { name: 'Ôn tập đến hạn (1)' });
    await user.click(screen.getByRole('button', { name: 'khai-niem' }));
    await user.click(screen.getByRole('button', { name: 'Ôn tập đến hạn (1)' }));
    expect(savedSession().questionOrder).toEqual(['q2']);
  });

  it('không có câu đến hạn: không hiện thẻ (trừ khi vào từ /me)', async () => {
    renderPlayer();
    await waitFor(() =>
      expect(fake.server!.calls.some((c) => c.fn === 'my_due_questions')).toBe(true),
    );
    expect(await screen.findByRole('button', { name: /Bắt đầu/ })).toBeInTheDocument();
    expect(screen.queryByTestId('due-review-card')).not.toBeInTheDocument();
  });

  it('?preset=due mà không còn câu nào: báo trống kèm lần ôn tới', async () => {
    fake.server!.review = { next_due_at: new Date(Date.now() + 3 * 86_400_000).toISOString() };
    renderPlayer('/?preset=due');
    const card = await screen.findByTestId('due-review-card');
    expect(
      await within(card).findByText('Hôm nay không còn câu nào cần ôn ở quiz này.'),
    ).toBeInTheDocument();
    expect(await within(card).findByText(/sau 3 ngày nữa/)).toBeInTheDocument();
    expect(within(card).queryByRole('button', { name: /Ôn tập đến hạn/ })).not.toBeInTheDocument();
  });

  it('?preset=due bị bỏ khỏi URL khi bắt đầu làm bài', async () => {
    fake.server!.due = ['q1'];
    const user = userEvent.setup();
    const { router } = renderPlayer('/?preset=due');
    await user.click(await screen.findByRole('button', { name: 'Ôn tập đến hạn (1)' }));
    expect(router.state.location.search).toBe('?view=play');
  });

  it('tải câu đến hạn lỗi khi vào từ /me: báo lỗi, thử lại được', async () => {
    const server = fake.server!;
    server.offline = true;
    const user = userEvent.setup();
    renderPlayer('/?preset=due');
    const card = await screen.findByTestId('due-review-card');
    expect(await within(card).findByText('Không tải được câu đến hạn ôn.')).toBeInTheDocument();
    server.offline = false;
    server.due = ['q2'];
    await user.click(within(card).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('button', { name: 'Ôn tập đến hạn (1)' })).toBeInTheDocument();
  });

  it('màn kết quả: "Lần ôn tới" sau khi lượt đã lưu', async () => {
    const server = fake.server!;
    server.review = { due: 0, next_due_at: new Date(Date.now() + 10 * 60_000).toISOString() };
    const user = userEvent.setup();
    renderPlayer();
    await user.click(await screen.findByRole('button', { name: /Bắt đầu/ }));
    await user.click(screen.getByRole('radio', { name: /Phạm trù triết học/ }));
    await user.click(screen.getAllByRole('button', { name: /Kết thúc/ })[0]!);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Kết thúc' }));
    expect(await screen.findByText('Đã lưu vào tài khoản')).toBeInTheDocument();
    const line = await screen.findByTestId('next-review');
    expect(line).toHaveTextContent('Lần ôn tới: sau 10 phút nữa');
  });

  it('màn kết quả: còn câu đến hạn thì báo số câu', async () => {
    const server = fake.server!;
    server.due = ['q1', 'q2'];
    server.review = { due: 2, next_due_at: null };
    const user = userEvent.setup();
    renderPlayer();
    await user.click(await screen.findByRole('button', { name: /Bắt đầu/ }));
    await user.click(screen.getByRole('radio', { name: /Một đồ vật/ }));
    await user.click(screen.getAllByRole('button', { name: /Kết thúc/ })[0]!);
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Kết thúc' }));
    expect(await screen.findByTestId('next-review')).toHaveTextContent('Còn 2 câu đến hạn ôn');
  });

  it('khách: không gọi RPC ôn tập, không có thẻ', async () => {
    renderPlayer('/?preset=due', null);
    expect(await screen.findByRole('button', { name: /Bắt đầu/ })).toBeInTheDocument();
    expect(screen.queryByTestId('due-review-card')).not.toBeInTheDocument();
    expect(fake.server!.calls).toEqual([]);
  });
});

describe('short_text với tài khoản (P6-11)', () => {
  it('ô trả lời giới hạn 500 ký tự (server từ chối cả lượt nếu dài hơn), chấm giống server', async () => {
    const user = userEvent.setup();
    const server = fake.server!;
    renderPlayer();
    await user.click(await screen.findByRole('button', { name: /Bắt đầu/ }));
    // Tới câu 3 (short_text): bỏ qua hai câu đầu.
    await user.click(screen.getAllByRole('button', { name: /Bỏ qua/ })[0]!);
    await user.click(screen.getAllByRole('button', { name: /Bỏ qua/ })[0]!);
    expect(screen.getByText('Câu 3/3')).toBeInTheDocument();
    const input = screen.getByRole('textbox', { name: /Câu trả lời/ });
    expect(input).toHaveAttribute('maxLength', '500');
    await user.type(input, '  ho\u00a0chi   MINH ');
    await user.click(screen.getByRole('button', { name: /Kiểm tra/ }));
    expect(screen.getAllByText('Chính xác!').length).toBeGreaterThan(0);
    await waitFor(() => expect(server.stats.get('q3')).toMatchObject({ correct: 1, lastOk: true }));
  });
});
