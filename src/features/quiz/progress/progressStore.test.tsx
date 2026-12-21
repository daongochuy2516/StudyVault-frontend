import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../../components/ui';
import {
  answer,
  buildSession,
  createMemoryStorage,
  finish,
  summarize,
  type Session,
} from '../engine';
import { config } from '../engine/testing';
import { useGuestProgress } from '../storage';
import { GRADED_REFRESH_MS, useAccountProgressStore } from './account';
import { useLocalProgressStore } from './local';
import { outboxKey, readOutbox } from './outbox';
import {
  CONTRACT_ITEM,
  CONTRACT_QUIZ,
  describeProgressStore,
  type MountedStore,
  type ProgressStoreHarness,
} from './progressStore.contract';
import { createFakeProgressServer, type FakeProgressServer } from './testing';

// Kho tài khoản chạy qua toàn bộ tầng api thật (zod, lỗi, hook), chỉ thay client Supabase.
const fake = vi.hoisted(() => ({ server: null as FakeProgressServer | null }));
vi.mock('../../../api/client', () => ({
  db: () => {
    if (!fake.server) throw new Error('chưa dựng server giả');
    return fake.server.client;
  },
}));

const USER = { userId: 'user-1' };

function newClient() {
  return new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
}

function wrapperFor(client: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return (
      <QueryClientProvider client={client}>
        <ToastProvider>{children}</ToastProvider>
      </QueryClientProvider>
    );
  };
}

function mounted<T>(r: { result: { current: T }; unmount: () => void }) {
  return { result: () => r.result.current, unmount: r.unmount };
}

function localHarness(): ProgressStoreHarness {
  const storage = createMemoryStorage();
  const render = (itemId: string): MountedStore =>
    mounted(renderHook(() => useLocalProgressStore(itemId, useGuestProgress(storage))));
  return { render, renderSecond: render };
}

function accountHarness(): ProgressStoreHarness {
  fake.server = createFakeProgressServer(CONTRACT_QUIZ);
  const clients: QueryClient[] = [];
  const render = (itemId: string): MountedStore => {
    const client = newClient();
    clients.push(client);
    return mounted(
      renderHook(() => useAccountProgressStore(itemId, USER), { wrapper: wrapperFor(client) }),
    );
  };
  return {
    render,
    renderSecond: render,
    settle: () => waitFor(() => expect(clients.every((c) => c.isMutating() === 0)).toBe(true)),
  };
}

beforeEach(() => localStorage.clear());
afterEach(() => {
  fake.server = null;
});

describeProgressStore('local (khách, localStorage)', localHarness);
describeProgressStore('account (tài khoản, server giả)', accountHarness);

describe('local: giữ đúng hành vi Phase 2', () => {
  it('ghi vào sv:progress:v1 của kho được truyền, không có cờ, luôn idle', () => {
    const storage = createMemoryStorage();
    const { result } = renderHook(() =>
      useLocalProgressStore(CONTRACT_ITEM, useGuestProgress(storage)),
    );
    act(() =>
      result.current.recordGraded(buildSession(CONTRACT_QUIZ, config(), 1), {
        correctIds: [],
        wrongIds: ['s1-1'],
      }),
    );
    expect(JSON.parse(storage.getItem('sv:progress:v1') ?? '{}').wrong).toEqual({
      [CONTRACT_ITEM]: ['s1-1'],
    });
    expect(result.current.syncState).toBe('idle');
    expect(result.current.supportsFlags).toBe(false);
  });
});

describe('account: đồng bộ lên server', () => {
  const ATTEMPT = '11111111-2222-4333-8444-555555555555';

  /**
   * Lượt thi chấm trên máy khách (không có `session.exam`): từ 026 (P6-33) server chỉ nhận qua
   * submit_attempt khi người gọi sửa được quiz, nên các ca hợp đồng đồng bộ dưới đây bật
   * `examAttemptAllowed` (đóng vai người sửa được); người học bị từ chối, xem ca exam_server_only.
   */
  function exam() {
    let s: Session = {
      ...buildSession(CONTRACT_QUIZ, config({ mode: 'exam' }), 1),
      attemptId: ATTEMPT,
    };
    s = answer(s, 's1-1', 'b');
    s = answer(s, 's1-2', 'a');
    return finish(s);
  }

  function renderAccount(account: { userId: string } | null = USER) {
    const client = newClient();
    const hook = renderHook(() => useAccountProgressStore(CONTRACT_ITEM, account), {
      wrapper: wrapperFor(client),
    });
    return { ...hook, client };
  }

  it('nộp bài: saving → saved, server chấm lại, gửi lại không tính trùng', async () => {
    const server = (fake.server = createFakeProgressServer(CONTRACT_QUIZ));
    server.examAttemptAllowed = true;
    const { result } = renderAccount();
    await waitFor(() => expect(result.current.ready).toBe(true));
    const done = exam();
    act(() => result.current.recordFinished(done, summarize(done, CONTRACT_QUIZ)));
    expect(result.current.syncState).toBe('saving');
    await waitFor(() => expect(result.current.syncState).toBe('saved'));
    expect(server.stats.get('s1-1')).toMatchObject({ seen: 1, wrong: 1, lastOk: false });

    act(() => result.current.recordFinished(done, summarize(done, CONTRACT_QUIZ)));
    await waitFor(() => expect(result.current.syncState).toBe('saved'));
    expect(server.stats.get('s1-1')?.seen).toBe(1);
    expect(server.attempts.size).toBe(1);
    const sent = server.calls.find((c) => c.fn === 'submit_attempt')?.args.p_payload as {
      client_id: string;
      final: boolean;
    };
    expect(sent).toMatchObject({ client_id: ATTEMPT, final: true });
  });

  it('mất mạng: báo lỗi, giữ trong hàng chờ, có mạng lại thì gửi và báo đã lưu', async () => {
    const server = (fake.server = createFakeProgressServer(CONTRACT_QUIZ));
    server.examAttemptAllowed = true;
    const { result } = renderAccount();
    await waitFor(() => expect(result.current.ready).toBe(true));
    server.offline = true;
    const done = exam();
    act(() => result.current.recordFinished(done, summarize(done, CONTRACT_QUIZ)));
    await waitFor(() => expect(result.current.syncState).toBe('error'));
    // Cập nhật lạc quan vẫn hiện câu sai ngay
    expect(result.current.wrongIds).toEqual(['s1-1']);
    expect(readOutbox(localStorage, USER.userId)).toHaveLength(1);
    expect(localStorage.getItem(outboxKey('someone-else'))).toBeNull();

    server.offline = false;
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await waitFor(() => expect(result.current.syncState).toBe('saved'));
    expect(readOutbox(localStorage, USER.userId)).toEqual([]);
    expect(server.attempts.get(ATTEMPT)?.finished).toBe(true);
  });

  it('mở trang quiz thì gửi hàng chờ còn lại', async () => {
    const server = (fake.server = createFakeProgressServer(CONTRACT_QUIZ));
    server.examAttemptAllowed = true;
    server.offline = true;
    const first = renderAccount();
    const done = exam();
    act(() => first.result.current.recordFinished(done, summarize(done, CONTRACT_QUIZ)));
    await waitFor(() => expect(first.result.current.syncState).toBe('error'));
    first.unmount();

    server.offline = false;
    const second = renderAccount();
    await waitFor(() => expect(readOutbox(localStorage, USER.userId)).toEqual([]));
    expect(server.attempts.get(ATTEMPT)?.finished).toBe(true);
    await waitFor(() => expect(second.result.current.wrongIds).toEqual(['s1-1']));
  });

  it('người học: lượt thi cũ trong hàng chờ bị từ chối exam_server_only (026) thì bỏ, không kẹt', async () => {
    const server = (fake.server = createFakeProgressServer(CONTRACT_QUIZ));
    server.offline = true;
    const first = renderAccount();
    const done = exam();
    act(() => first.result.current.recordFinished(done, summarize(done, CONTRACT_QUIZ)));
    await waitFor(() => expect(first.result.current.syncState).toBe('error'));
    expect(readOutbox(localStorage, USER.userId)).toHaveLength(1);
    first.unmount();

    server.offline = false;
    renderAccount();
    await waitFor(() => expect(readOutbox(localStorage, USER.userId)).toEqual([]));
    expect(server.attempts.size).toBe(0);
    expect(server.calls.some((c) => c.fn === 'submit_attempt')).toBe(true);
  });

  it('luyện tập: mỗi câu vừa chấm gửi một lần ghi dần (final=false) cùng client_id', async () => {
    const server = (fake.server = createFakeProgressServer(CONTRACT_QUIZ));
    const { result, client } = renderAccount();
    await waitFor(() => expect(result.current.ready).toBe(true));
    const s = {
      ...answer(buildSession(CONTRACT_QUIZ, config(), 1), 's1-3', 'c'),
      attemptId: ATTEMPT,
    };
    act(() => result.current.recordGraded(s, { correctIds: [], wrongIds: ['s1-3'] }));
    await waitFor(() => expect(result.current.wrongIds).toEqual(['s1-3']));
    await waitFor(() => expect(client.isMutating()).toBe(0));
    const payload = server.calls.find((c) => c.fn === 'submit_attempt')?.args.p_payload as {
      final: boolean;
      answers: { q: string }[];
      client_id: string;
    };
    expect(payload.final).toBe(false);
    expect(payload.client_id).toBe(ATTEMPT);
    expect(payload.answers.map((a) => a.q)).toEqual(['s1-3']);
    expect(server.attempts.get(ATTEMPT)?.finished).toBe(false);
  });

  it('server từ chối hẳn (lượt quá lớn): báo "rejected", không đưa vào hàng chờ', async () => {
    const server = (fake.server = createFakeProgressServer(CONTRACT_QUIZ));
    const { result } = renderAccount();
    await waitFor(() => expect(result.current.ready).toBe(true));
    server.rejectSubmit = { code: 'P0001', message: 'too_large' };
    const done = exam();
    act(() => result.current.recordFinished(done, summarize(done, CONTRACT_QUIZ)));
    await waitFor(() => expect(result.current.syncState).toBe('rejected'));
    expect(readOutbox(localStorage, USER.userId)).toEqual([]);
    // Bản lạc quan bị bỏ, lấy lại số liệu thật từ server
    await waitFor(() => expect(result.current.wrongIds).toEqual([]));
  });

  it('tải tóm tắt lỗi: có error, reload() tải lại được', async () => {
    const server = (fake.server = createFakeProgressServer(CONTRACT_QUIZ));
    server.offline = true;
    const { result } = renderAccount();
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.ready).toBe(false);
    server.offline = false;
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(result.current.error).toBeNull();
  });

  it('luyện tập: gửi xong từng câu thì tải lại tóm tắt từ server (thay bản lạc quan)', async () => {
    const server = (fake.server = createFakeProgressServer(CONTRACT_QUIZ));
    const { result } = renderAccount();
    await waitFor(() => expect(result.current.ready).toBe(true));
    const summaries = () => server.calls.filter((c) => c.fn === 'my_quiz_summary').length;
    const before = summaries();
    const s = {
      ...answer(buildSession(CONTRACT_QUIZ, config(), 1), 's1-3', 'c'),
      attemptId: ATTEMPT,
    };
    act(() => result.current.recordGraded(s, { correctIds: [], wrongIds: ['s1-3'] }));
    await waitFor(() => expect(summaries()).toBe(before + 1), {
      timeout: GRADED_REFRESH_MS + 2000,
    });
    expect(result.current.wrongIds).toEqual(['s1-3']);
  });

  it('bật rồi tắt đánh dấu thật nhanh: server xử lý theo thứ tự, kết quả cuối là tắt', async () => {
    const server = (fake.server = createFakeProgressServer(CONTRACT_QUIZ));
    const { result, client } = renderAccount();
    await waitFor(() => expect(result.current.ready).toBe(true));
    // Lần bật chậm hơn lần tắt: không xếp hàng thì lần bật về sau và đè lên.
    server.latency = (fn, args) => (fn === 'toggle_flag' && args.p_flagged === true ? 60 : 0);
    act(() => result.current.setFlag('s1-1', true));
    act(() => result.current.setFlag('s1-1', false));
    await waitFor(() => expect(client.isMutating()).toBe(0));
    expect(server.stats.get('s1-1')?.flagged).toBe(false);
    expect(result.current.flaggedIds).toEqual([]);
  });

  it('đánh dấu trước khi tải xong tóm tắt: không làm kẹt lần tải đầu', async () => {
    const server = (fake.server = createFakeProgressServer(CONTRACT_QUIZ));
    server.latency = (fn) => (fn === 'my_quiz_summary' ? 40 : 0);
    const { result } = renderAccount();
    act(() => result.current.setFlag('s1-1', true));
    await waitFor(() => expect(result.current.ready).toBe(true));
    await waitFor(() => expect(server.stats.get('s1-1')?.flagged).toBe(true));
  });

  it('account null: không gọi server, không ghi', async () => {
    const server = (fake.server = createFakeProgressServer(CONTRACT_QUIZ));
    const { result } = renderAccount(null);
    const done = exam();
    act(() => result.current.recordFinished(done, summarize(done, CONTRACT_QUIZ)));
    act(() => result.current.setFlag('s1-1', true));
    await Promise.resolve();
    expect(server.calls).toEqual([]);
    expect(result.current.ready).toBe(false);
  });
});
