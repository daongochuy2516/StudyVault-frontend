import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ATTEMPT_CHUNK_MAX_ANSWERS,
  chunkAttemptPayload,
  submitAttempt,
  type AttemptPayload,
} from './progress';

const h = vi.hoisted(() => ({
  calls: [] as { fn: string; args: Record<string, unknown> }[],
}));

vi.mock('./client', () => ({
  db: () => ({
    rpc: (fn: string, args: Record<string, unknown>) => {
      h.calls.push({ fn, args });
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
