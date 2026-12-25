import { renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RevealRecord } from '../../../lib/offline/revealStore';
import type { Session } from '../engine';
import { useBankReveals, useSessionReveal } from './useReveals';

// Kho đáp án (useBankReveals): công tắc showExplanationInExam đọc lúc xem; bản lưu trên máy chỉ là
// lối lui khi không hỏi được server (rà soát bảo mật batch E).

const state = vi.hoisted(() => ({
  server: null as null | { reveal: boolean; answers: unknown[]; assets: unknown[] },
  serverError: false,
  reviewReveal: false,
  reviewCalls: 0,
  /** Phiên server báo not_found (phiên khách đã bị xoá sau 12 giờ). */
  gone: new Set<string>(),
  /** Phiên mà hỏi lại gặp lỗi mạng (không phải not_found). */
  failing: new Set<string>(),
  dropped: [] as string[],
  /** useExamReview (màn xem lại): lỗi trả về. */
  reviewError: null as Error | null,
  stored: null as RevealRecord | null,
  records: [] as RevealRecord[],
}));

vi.mock('../../../api/exams', async (orig) => {
  const real = await orig<Record<string, unknown>>();
  return {
    ...real,
    useMyRevealedAnswers: () => ({
      data: state.serverError ? undefined : (state.server ?? undefined),
      isPending: state.serverError,
      fetchStatus: 'idle',
    }),
    useInvalidateAfterGrading: () => () => undefined,
    useExamReview: () => ({ data: undefined, error: state.reviewError }),
    getExamReview: async (sessionId: string) => {
      state.reviewCalls++;
      const { ApiError } = await import('../../../api/errors');
      if (state.gone.has(sessionId)) throw new ApiError('not_found');
      if (state.failing.has(sessionId)) throw new ApiError('network');
      return {
        session_id: sessionId,
        reveal: state.reviewReveal,
        results: state.reviewReveal
          ? [{ q: 'q1', c: 'A', ok: true, answer: 'A', explanation_md: 'Lời giải' }]
          : [{ q: 'q1', c: 'A' }],
        assets: [],
      };
    },
  };
});
vi.mock('../../../api/offline', () => ({
  offlineIdentity: async () => 'guest',
  readQuizReveals: async () => state.records,
  readReveal: async () => state.stored,
  saveReveal: async () => undefined,
  dropReveal: async (_quizId: string, sessionId: string) => {
    state.dropped.push(sessionId);
    state.records = state.records.filter((r) => r.sessionId !== sessionId);
  },
}));

function rec(sessionId: string, reveal: boolean): RevealRecord {
  return {
    quizId: 'qz',
    sessionId,
    secret: (reveal ? 'a' : 'b').repeat(64),
    reveal,
    key: reveal ? [{ q: 'q1', answer: 'A', explanation_md: 'BÍ_MẬT' }] : [],
    assets: reveal ? [{ name: 'giai.png', storage_path: 'x/giai.png' }] : [],
    savedAt: 1,
    usedAt: 1,
  };
}

beforeEach(() => {
  state.server = null;
  state.serverError = false;
  state.reviewReveal = false;
  state.reviewCalls = 0;
  state.gone = new Set();
  state.failing = new Set();
  state.dropped = [];
  state.reviewError = null;
  state.stored = null;
  state.records = [];
});

describe('useBankReveals', () => {
  it('tài khoản: server nói công tắc tắt → không hiện đáp án đã lưu trên máy', async () => {
    state.records = [rec('s1', true)];
    state.server = { reveal: false, answers: [], assets: [] };
    const { result } = renderHook(() =>
      useBankReveals({ quizId: 'qz', isAccount: true, enabled: true }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(result.current.key).toEqual({});
    expect(result.current.assets).toEqual([]);
  });

  it('tài khoản: không hỏi được server (lỗi / mất mạng) → dùng bản đã lưu', async () => {
    state.records = [rec('s1', true)];
    state.serverError = true;
    const { result } = renderHook(() =>
      useBankReveals({ quizId: 'qz', isAccount: true, enabled: true }),
    );
    await waitFor(() => expect(Object.keys(result.current.key)).toEqual(['q1']));
  });

  it('khách: có mạng, công tắc đã tắt → hỏi lại cả phiên đã có đáp án, kho trống', async () => {
    state.records = [rec('s1', true), rec('s2', true)];
    state.reviewReveal = false;
    const { result } = renderHook(() =>
      useBankReveals({ quizId: 'qz', isAccount: false, enabled: true }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(state.reviewCalls).toBe(1);
    expect(result.current.key).toEqual({});
    expect(result.current.assets).toEqual([]);
    expect(result.current.latest).toBeNull();
  });

  it('khách: công tắc bật → giữ phiên đã có đáp án, chỉ làm mới phiên lưu lúc tắt', async () => {
    state.records = [rec('s1', true), rec('s2', false)];
    state.reviewReveal = true;
    const { result } = renderHook(() =>
      useBankReveals({ quizId: 'qz', isAccount: false, enabled: true }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    // s1 (biết công tắc bật) + s2 (lưu lúc tắt).
    expect(state.reviewCalls).toBe(2);
    expect(Object.keys(result.current.key)).toEqual(['q1']);
  });

  it('khách: server báo phiên không còn (not_found, hết 12 giờ) → bỏ bản trên máy, không lỗi', async () => {
    state.records = [rec('s1', false), rec('s2', true)];
    state.gone = new Set(['s1']);
    state.reviewReveal = true;
    const { result } = renderHook(() =>
      useBankReveals({ quizId: 'qz', isAccount: false, enabled: true }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(state.dropped).toEqual(['s1']);
    expect(state.records.map((r) => r.sessionId)).toEqual(['s2']);
    expect(Object.keys(result.current.key)).toEqual(['q1']);
  });

  it('khách: mất mạng / lỗi khác khi hỏi lại → giữ bản cũ', async () => {
    state.records = [rec('s1', true)];
    state.failing = new Set(['s1']);
    const { result } = renderHook(() =>
      useBankReveals({ quizId: 'qz', isAccount: false, enabled: true }),
    );
    await waitFor(() => expect(result.current.loading).toBe(false));
    expect(state.reviewCalls).toBe(1);
    expect(state.dropped).toEqual([]);
    expect(Object.keys(result.current.key)).toEqual(['q1']);
  });
});

function gradedSession(secret?: string): Session {
  return {
    config: { mode: 'exam' },
    exam: { status: 'graded', sessionId: 's1', ...(secret ? { secret } : {}) },
  } as unknown as Session;
}

describe('useSessionReveal', () => {
  it('khách: server báo phiên không còn (not_found) → bỏ bản trên máy, không hiện đáp án', async () => {
    const { ApiError } = await import('../../../api/errors');
    state.stored = rec('s1', true);
    const { result, rerender } = renderHook(() =>
      useSessionReveal({
        session: gradedSession('a'.repeat(64)),
        quizId: 'qz',
        storage: localStorage,
        owner: 'u1',
        active: true,
        commit: () => undefined,
      }),
    );
    await waitFor(() => expect(Object.keys(result.current.key)).toEqual(['q1']));
    state.reviewError = new ApiError('not_found');
    rerender();
    await waitFor(() => expect(state.dropped).toEqual(['s1']));
    expect(result.current.key).toEqual({});
  });

  it('khách: lỗi mạng khi hỏi lại → giữ bản trên máy', async () => {
    const { ApiError } = await import('../../../api/errors');
    state.stored = rec('s1', true);
    state.reviewError = new ApiError('network');
    const { result } = renderHook(() =>
      useSessionReveal({
        session: gradedSession('a'.repeat(64)),
        quizId: 'qz',
        storage: localStorage,
        owner: 'u1',
        active: true,
        commit: () => undefined,
      }),
    );
    await waitFor(() => expect(Object.keys(result.current.key)).toEqual(['q1']));
    expect(state.dropped).toEqual([]);
  });

  it('tài khoản: not_found không xoá bản trên máy', async () => {
    const { ApiError } = await import('../../../api/errors');
    state.stored = rec('s1', true);
    state.reviewError = new ApiError('not_found');
    const { result } = renderHook(() =>
      useSessionReveal({
        session: gradedSession(),
        quizId: 'qz',
        storage: localStorage,
        owner: 'u1',
        active: true,
        commit: () => undefined,
      }),
    );
    await waitFor(() => expect(Object.keys(result.current.key)).toEqual(['q1']));
    expect(state.dropped).toEqual([]);
  });
});
