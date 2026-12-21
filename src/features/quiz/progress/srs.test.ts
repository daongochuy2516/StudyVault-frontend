import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../api/errors';
import {
  DUE_SESSION_LIMIT,
  getMyDueQuestions,
  getMyDueSummary,
  getMyReviewStatus,
} from '../../../api/progress';

// Gọi RPC ôn tập ngắt quãng (013_srs) qua tầng api: tên hàm, tham số, zod chặn dữ liệu lạ, lỗi
// Postgres thành ApiError.
const h = vi.hoisted(() => ({
  calls: [] as { fn: string; args: Record<string, unknown> }[],
  reply: { data: null as unknown, error: null as { code?: string; message: string } | null },
}));

vi.mock('../../../api/client', () => ({
  db: () => ({
    rpc: (fn: string, args: Record<string, unknown>) => {
      h.calls.push({ fn, args });
      return Promise.resolve({ ...h.reply, status: h.reply.error ? 400 : 200 });
    },
  }),
}));

const ROW = {
  quiz_id: 'q-1',
  item_id: 'q-1',
  title: 'Quiz',
  space_slug: 'triet-hoc',
  space_title: 'Triết học',
  item_slug: 'trac-nghiem',
  due: 3,
  oldest_due_at: '2026-12-20T08:00:00+00:00',
  total_due: 3,
  total_quizzes: 1,
};

beforeEach(() => {
  h.calls = [];
  h.reply = { data: null, error: null };
});

describe('getMyDueSummary', () => {
  it('gọi my_due_summary không tham số, trả danh sách đã kiểm', async () => {
    h.reply.data = [ROW];
    await expect(getMyDueSummary()).resolves.toEqual([ROW]);
    expect(h.calls).toEqual([{ fn: 'my_due_summary', args: {} }]);
  });

  it('thiếu tổng (total_due / total_quizzes) → ApiError invalid_input', async () => {
    const { total_due: _omit, ...partial } = ROW;
    h.reply.data = [partial];
    await expect(getMyDueSummary()).rejects.toMatchObject({ code: 'invalid_input' });
  });

  it('dữ liệu sai dạng (due = 0) → ApiError invalid_input', async () => {
    h.reply.data = [{ ...ROW, due: 0 }];
    await expect(getMyDueSummary()).rejects.toMatchObject({ code: 'invalid_input' });
  });

  it('lỗi forbidden (phiên ẩn danh) → ApiError', async () => {
    h.reply.error = { code: '42501', message: 'forbidden' };
    const error = await getMyDueSummary().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
  });
});

describe('getMyDueQuestions', () => {
  it('mặc định xin tối đa DUE_SESSION_LIMIT câu', async () => {
    h.reply.data = ['a', 'b'];
    await expect(getMyDueQuestions('q-1')).resolves.toEqual(['a', 'b']);
    expect(h.calls).toEqual([
      { fn: 'my_due_questions', args: { p_quiz_id: 'q-1', p_limit: DUE_SESSION_LIMIT } },
    ]);
    expect(DUE_SESSION_LIMIT).toBe(200);
  });

  it('not_found (mục đã xoá / không xem được) → ApiError not_found', async () => {
    h.reply.error = { code: 'P0001', message: 'not_found' };
    await expect(getMyDueQuestions('q-1', 5)).rejects.toMatchObject({ code: 'not_found' });
    expect(h.calls[0]?.args).toEqual({ p_quiz_id: 'q-1', p_limit: 5 });
  });

  it('phần tử không phải chuỗi → invalid_input', async () => {
    h.reply.data = [1];
    await expect(getMyDueQuestions('q-1')).rejects.toMatchObject({ code: 'invalid_input' });
  });
});

describe('getMyReviewStatus', () => {
  it('trả số câu đến hạn, có lịch, lần ôn tới', async () => {
    h.reply.data = {
      quiz_id: 'q-1',
      due: 0,
      scheduled: 4,
      next_due_at: '2026-12-22T08:00:00+00:00',
    };
    await expect(getMyReviewStatus('q-1')).resolves.toMatchObject({ scheduled: 4, due: 0 });
    expect(h.calls).toEqual([{ fn: 'my_review_status', args: { p_quiz_id: 'q-1' } }]);
  });

  it('thiếu trường → invalid_input', async () => {
    h.reply.data = { quiz_id: 'q-1', due: 0 };
    await expect(getMyReviewStatus('q-1')).rejects.toMatchObject({ code: 'invalid_input' });
  });
});
