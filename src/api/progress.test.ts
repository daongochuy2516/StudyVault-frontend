import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ATTEMPT_CHUNK_MAX_ANSWERS,
  DUE_SESSION_LIMIT,
  chunkAttemptPayload,
  getMyDueQuestions,
  getMyDueSummary,
  getMyReviewStatus,
  submitAttempt,
  type AttemptPayload,
} from './progress';

type RpcResult = { data: unknown; error: { code?: string; message?: string } | null };

const h = vi.hoisted(() => ({
  calls: [] as { fn: string; args: Record<string, unknown> }[],
  /** Kết quả cố định theo tên RPC (không phải submit_attempt). */
  results: {} as Record<string, RpcResult>,
}));

vi.mock('./client', () => ({
  db: () => ({
    rpc: (fn: string, args: Record<string, unknown>) => {
      h.calls.push({ fn, args });
      const fixed = h.results[fn];
      if (fixed) return Promise.resolve({ ...fixed, status: fixed.error ? 400 : 200 });
      const p = args.p_payload as AttemptPayload;
      const n = h.calls.length;
      return Promise.resolve({
        data: {
          attempt_id: 'a1',
          final: p.final,
          replayed: false,
          correct: n,
          wrong: 0,
          blank: 0,
          total: n,
          score_pct: 100,
          results: p.answers.map((a) => ({ q: a.q, ok: true })),
        },
        error: null,
        status: 200,
      });
    },
  }),
}));

function payload(n: number, final = true, c: string | null = 'a'): AttemptPayload {
  return {
    quiz_id: 'quiz-1',
    client_id: 'client-1',
    mode: 'exam',
    final,
    config: {},
    answers: Array.from({ length: n }, (_, i) => ({ q: `q${i}`, c })),
    duration_s: 10,
    started_at: '2026-12-21T00:00:00.000Z',
  };
}

describe('chunkAttemptPayload', () => {
  it('lượt nhỏ: gửi nguyên một lần', () => {
    const p = payload(3);
    expect(chunkAttemptPayload(p)).toEqual([p]);
  });

  it('lượt rỗng: vẫn một lần gửi (server không coi là đã nộp)', () => {
    expect(chunkAttemptPayload(payload(0))).toHaveLength(1);
  });

  it('chia theo số câu: các phần đầu final = false, phần cuối giữ final, đủ mọi câu theo thứ tự', () => {
    const parts = chunkAttemptPayload(payload(ATTEMPT_CHUNK_MAX_ANSWERS * 2 + 1));
    expect(parts.map((p) => p.answers.length)).toEqual([
      ATTEMPT_CHUNK_MAX_ANSWERS,
      ATTEMPT_CHUNK_MAX_ANSWERS,
      1,
    ]);
    expect(parts.map((p) => p.final)).toEqual([false, false, true]);
    expect(parts.every((p) => p.client_id === 'client-1')).toBe(true);
    expect(parts.flatMap((p) => p.answers.map((a) => a.q))).toEqual(
      payload(ATTEMPT_CHUNK_MAX_ANSWERS * 2 + 1).answers.map((a) => a.q),
    );
  });

  it('chia theo dung lượng (câu trả lời dài, chữ có dấu)', () => {
    const parts = chunkAttemptPayload(payload(10, true, 'ệ'.repeat(500)), 500, 5000);
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) {
      expect(new TextEncoder().encode(JSON.stringify(p.answers)).length).toBeLessThanOrEqual(5000);
    }
    expect(parts.at(-1)?.final).toBe(true);
  });

  it('ghi dần (final = false): mọi phần đều final = false', () => {
    const parts = chunkAttemptPayload(payload(1001, false));
    expect(parts.every((p) => !p.final)).toBe(true);
  });
});

describe('submitAttempt', () => {
  beforeEach(() => {
    h.calls = [];
  });

  it('lượt lớn: gọi submit_attempt nhiều lần, kết quả của lần cuối, results gộp', async () => {
    const r = await submitAttempt(payload(1200));
    expect(h.calls.map((c) => (c.args.p_payload as AttemptPayload).final)).toEqual([
      false,
      false,
      true,
    ]);
    expect(r.final).toBe(true);
    expect(r.total).toBe(3);
    expect(r.results).toHaveLength(1200);
  });
});

describe('ôn tập ngắt quãng (013): RPC có kiểu, kết quả qua zod', () => {
  beforeEach(() => {
    h.calls = [];
    h.results = {};
  });

  it('getMyDueSummary gọi my_due_summary không tham số', async () => {
    h.results.my_due_summary = { data: [], error: null };
    await expect(getMyDueSummary()).resolves.toEqual([]);
    expect(h.calls).toEqual([{ fn: 'my_due_summary', args: {} }]);
  });

  it('getMyDueQuestions gửi quiz + giới hạn mặc định, trả mảng id', async () => {
    h.results.my_due_questions = { data: ['q1', 'q2'], error: null };
    await expect(getMyDueQuestions('item1')).resolves.toEqual(['q1', 'q2']);
    expect(h.calls[0]).toEqual({
      fn: 'my_due_questions',
      args: { p_quiz_id: 'item1', p_limit: DUE_SESSION_LIMIT },
    });
    h.results.my_due_questions = { data: [1], error: null };
    await expect(getMyDueQuestions('item1', 5)).rejects.toMatchObject({ code: 'invalid_input' });
  });

  it('getMyReviewStatus: lỗi RPC thành ApiError có mã', async () => {
    h.results.my_review_status = { data: null, error: { code: 'P0001', message: 'not_found' } };
    await expect(getMyReviewStatus('item1')).rejects.toMatchObject({ code: 'not_found' });
    expect(h.calls[0]).toEqual({ fn: 'my_review_status', args: { p_quiz_id: 'item1' } });
  });
});
