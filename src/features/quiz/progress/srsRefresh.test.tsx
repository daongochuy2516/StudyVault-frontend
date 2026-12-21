import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DUE_REFRESH_MS, useMyDueQuestions, useMyDueSummary } from '../../../api/progress';

// Câu đến hạn theo đồng hồ (câu sai đến hạn sau 10 phút): thẻ /me và màn Thiết lập phải tự tải
// lại khi trang còn mở, không đợi người dùng vào lại trang (P6-12).
const h = vi.hoisted(() => ({ calls: [] as string[] }));

vi.mock('../../../api/client', () => ({
  db: () => ({
    rpc: (fn: string) => {
      h.calls.push(fn);
      return Promise.resolve({
        data: fn === 'my_due_summary' ? [] : ['a'],
        error: null,
        status: 200,
      });
    },
  }),
}));

function wrapper({ children }: { children: ReactNode }) {
  // Giống queryClient.ts: không tải lại khi focus theo mặc định; hook tự bật.
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, refetchOnWindowFocus: false, staleTime: 30_000 } },
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}

beforeEach(() => {
  h.calls = [];
  vi.useFakeTimers({ shouldAdvanceTime: true });
});

afterEach(() => {
  vi.useRealTimers();
});

describe('làm mới danh sách đến hạn theo thời gian', () => {
  it('useMyDueSummary tải lại sau mỗi DUE_REFRESH_MS', async () => {
    const { result } = renderHook(() => useMyDueSummary(), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(h.calls).toEqual(['my_due_summary']);
    await vi.advanceTimersByTimeAsync(DUE_REFRESH_MS);
    await waitFor(() => expect(h.calls).toEqual(['my_due_summary', 'my_due_summary']));
  });

  it('useMyDueQuestions tải lại sau mỗi DUE_REFRESH_MS', async () => {
    const { result } = renderHook(() => useMyDueQuestions('q-1', true), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    await vi.advanceTimersByTimeAsync(DUE_REFRESH_MS);
    await waitFor(() => expect(h.calls).toEqual(['my_due_questions', 'my_due_questions']));
  });

  it('chu kỳ 1 phút, ngắn hơn khoảng ôn lại câu sai (10 phút)', () => {
    expect(DUE_REFRESH_MS).toBe(60_000);
  });
});
