import { describe, expect, it } from 'vitest';
import { ApiError, fromPostgrest } from '../../../api/errors';
import type { AttemptPayload } from '../../../api/progress';
import { createMemoryStorage, isGuestDataKey } from '../engine';
import { flushOutbox, outboxKey, OUTBOX_MAX, pushOutbox, readOutbox } from './outbox';

function payload(n: number): AttemptPayload {
  return {
    quiz_id: 'quiz',
    client_id: `client-${n}`,
    mode: 'exam',
    final: true,
    config: {},
    answers: [{ q: 'q1', c: 'a' }],
    duration_s: 1,
    started_at: '2026-01-01T00:00:00.000Z',
  };
}

describe('outbox', () => {
  it('khoá theo người dùng, không thuộc dữ liệu của khách', () => {
    expect(outboxKey('u1')).toBe('sv:progress-outbox:v1:u1');
    expect(isGuestDataKey(outboxKey('u1'))).toBe(false);
  });

  it('thay mục cùng client_id, giữ tối đa OUTBOX_MAX mục mới nhất', () => {
    const s = createMemoryStorage();
    for (let i = 0; i < OUTBOX_MAX + 5; i++) pushOutbox(s, 'u1', payload(i));
    pushOutbox(s, 'u1', { ...payload(OUTBOX_MAX + 4), duration_s: 9 });
    const list = readOutbox(s, 'u1');
    expect(list).toHaveLength(OUTBOX_MAX);
    expect(list[0]?.client_id).toBe('client-5');
    expect(list.at(-1)?.duration_s).toBe(9);
    expect(readOutbox(s, 'u2')).toEqual([]);
  });

  it('dữ liệu hỏng: bỏ mục hỏng, không ném lỗi', () => {
    const s = createMemoryStorage({ [outboxKey('u1')]: JSON.stringify([{ x: 1 }, payload(1)]) });
    expect(readOutbox(s, 'u1').map((p) => p.client_id)).toEqual(['client-1']);
    s.setItem(outboxKey('u1'), '{nope');
    expect(readOutbox(s, 'u1')).toEqual([]);
  });

  it('flush: thành công / bị từ chối hẳn thì bỏ; mất mạng thì dừng và giữ phần còn lại', async () => {
    const s = createMemoryStorage();
    for (const n of [1, 2, 3, 4]) pushOutbox(s, 'u1', payload(n));
    const sent = await flushOutbox(s, 'u1', (p) => {
      if (p.client_id === 'client-2') return Promise.reject(new ApiError('invalid_input'));
      if (p.client_id === 'client-3') return Promise.reject(new ApiError('network'));
      return Promise.resolve();
    });
    expect(sent).toEqual(['client-1']);
    expect(readOutbox(s, 'u1').map((p) => p.client_id)).toEqual(['client-3', 'client-4']);
  });

  it('mô phỏng hàng chờ cũ (trước batch E) gặp server 023: bài thi bị từ chối hẳn thì bỏ, rate_limited giữ', async () => {
    // Hàng chờ ghi bởi bản cũ: có lượt thi thử (chấm trên máy) và lượt luyện tập của quiz nay đã kín.
    const old = [
      payload(1),
      { ...payload(2), mode: 'practice' },
      payload(3),
      { ...payload(4), mode: 'practice' },
      { ...payload(5), mode: 'practice' },
    ];
    const s = createMemoryStorage({ [outboxKey('u1')]: JSON.stringify(old) });
    let limited = true;
    const server = (p: AttemptPayload) => {
      // 023: submit_attempt không nhận thi thử nữa (forbidden kèm lý do ở detail).
      if (p.mode === 'exam')
        return Promise.reject(
          fromPostgrest({ code: '42501', message: 'forbidden', details: 'exam_server_only' }),
        );
      if (p.client_id === 'client-2')
        return Promise.reject(
          fromPostgrest({
            code: '42501',
            message: 'forbidden',
            details: 'mode_not_allowed:practice',
          }),
        );
      if (p.client_id === 'client-4' && limited)
        return Promise.reject(
          fromPostgrest({ code: 'P0001', message: 'rate_limited', details: '30' }),
        );
      return Promise.resolve();
    };

    expect(await flushOutbox(s, 'u1', server)).toEqual([]);
    // Lượt 1–3 bị từ chối hẳn: bỏ; lượt 4 bị giới hạn: dừng, giữ lượt 4 và 5.
    expect(readOutbox(s, 'u1').map((p) => p.client_id)).toEqual(['client-4', 'client-5']);

    limited = false;
    expect(await flushOutbox(s, 'u1', server)).toEqual(['client-4', 'client-5']);
    expect(readOutbox(s, 'u1')).toEqual([]);
  });
});
