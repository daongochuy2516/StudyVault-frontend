import { beforeEach, describe, expect, it, vi } from 'vitest';
import { errorKey, fromPostgrest, ApiError, isAmbiguousError } from './errors';
import {
  classifyExamError,
  examAnswerChunks,
  examResultKey,
  getExamReview,
  getMyRevealedAnswers,
  isExamSecret,
  newExamSecret,
  revealedKey,
  startExam,
  submitExam,
  submitExamChunked,
  type ExamAnswer,
  type ExamResult,
} from './exams';

const rpc = vi.hoisted(() => ({
  call: vi.fn<(fn: string, args: Record<string, unknown>) => Promise<unknown>>(),
}));
vi.mock('./untyped', () => ({ callRpc: rpc.call }));

const SESSION = '11111111-1111-4111-8111-111111111111';
const QUIZ = '22222222-2222-4222-8222-222222222222';

function result(extra: Partial<ExamResult> = {}): ExamResult {
  return {
    session_id: SESSION,
    quiz_id: QUIZ,
    attempt_id: null,
    final: true,
    replayed: false,
    submitted_at: '2026-12-21T00:00:00Z',
    late: false,
    time_unverified: false,
    duration_s: 30,
    correct: 1,
    wrong: 0,
    blank: 1,
    total: 2,
    score_pct: 50,
    reveal: false,
    results: [
      { q: 'q1', c: 'a' },
      { q: 'q2', c: null },
    ],
    per_section: [],
    assets: [],
    ...extra,
  };
}

function answers(n: number): ExamAnswer[] {
  return Array.from({ length: n }, (_, i) => ({ q: `q${i}`, c: 'a' }));
}

beforeEach(() => {
  rpc.call.mockReset();
});

describe('startExam', () => {
  it('gửi p_payload, parse kết quả', async () => {
    rpc.call.mockResolvedValueOnce({
      session_id: SESSION,
      started_at: '2026-12-21T00:00:00Z',
      deadline_at: null,
      server_now: '2026-12-21T00:00:01Z',
      question_ids: ['q1'],
    });
    const out = await startExam({
      quiz_id: QUIZ,
      secret: 'f'.repeat(64),
      question_ids: ['q1', 'q2'],
      time_limit_s: null,
      config: { mode: 'exam' },
    });
    expect(out.question_ids).toEqual(['q1']);
    expect(rpc.call).toHaveBeenCalledWith('start_exam', {
      p_payload: {
        quiz_id: QUIZ,
        secret: 'f'.repeat(64),
        question_ids: ['q1', 'q2'],
        time_limit_s: null,
        strict: true,
        config: { mode: 'exam' },
      },
    });
  });

  it('kết quả sai dạng → bad_response', async () => {
    rpc.call.mockResolvedValueOnce({ session_id: 1 });
    await expect(
      startExam({
        quiz_id: QUIZ,
        client_id: 'c',
        question_ids: ['q'],
        time_limit_s: 60,
        config: {},
      }),
    ).rejects.toMatchObject({ code: 'bad_response' });
  });

  it('phiên đã nộp (client_id / bí mật dùng lại): giữ submitted, time_unverified', async () => {
    rpc.call.mockResolvedValueOnce({
      session_id: SESSION,
      quiz_id: QUIZ,
      started_at: '2026-12-21T00:00:00Z',
      deadline_at: null,
      time_limit_s: null,
      server_now: '2026-12-21T00:00:01Z',
      question_ids: ['q1'],
      time_unverified: true,
      submitted: true,
    });
    const out = await startExam({
      quiz_id: QUIZ,
      client_id: SESSION,
      question_ids: ['q1'],
      time_limit_s: null,
      config: {},
    });
    expect(out).toMatchObject({ submitted: true, time_unverified: true, quiz_id: QUIZ });
  });
});

describe('submitExam / submitExamChunked', () => {
  it('lưu nháp không có điểm; nộp có điểm', async () => {
    rpc.call.mockResolvedValueOnce({ session_id: SESSION, final: false, saved: 1 });
    const save = await submitExam({ session_id: SESSION, answers: answers(2) }, false);
    expect(save).toEqual({ session_id: SESSION, final: false, saved: 1 });
    expect(rpc.call.mock.calls[0]![1]).toEqual({
      p_payload: { session_id: SESSION, answers: answers(2), final: false },
    });
  });

  it('quá 500 câu một lần gọi → too_large, không gọi server', async () => {
    await expect(
      submitExam({ session_id: SESSION, answers: answers(501) }, true),
    ).rejects.toMatchObject({ code: 'too_large' });
    await expect(submitExam({ answers: [] }, true)).rejects.toMatchObject({
      code: 'invalid_input',
    });
    expect(rpc.call).not.toHaveBeenCalled();
  });

  it('1201 câu: 2 lô nháp + lô cuối final; tạo muộn ở lô đầu rồi dùng session_id', async () => {
    rpc.call.mockImplementation(async (_fn, args) => {
      const p = args.p_payload as Record<string, unknown>;
      return p.final ? result() : { session_id: SESSION, final: false, saved: 1 };
    });
    const progress: number[] = [];
    const out = await submitExamChunked(
      {
        secret: 'a'.repeat(64),
        answers: answers(1201),
        duration_s: 99,
        start: {
          quiz_id: QUIZ,
          secret: 'a'.repeat(64),
          question_ids: answers(1201).map((a) => a.q),
          time_limit_s: null,
          config: {},
          started_at: '2026-12-21T00:00:00Z',
        },
      },
      (sent) => progress.push(sent),
    );
    expect(out.final).toBe(true);
    const payloads = rpc.call.mock.calls.map(([, a]) => a.p_payload as Record<string, unknown>);
    expect(payloads.map((p) => [(p.answers as unknown[]).length, p.final])).toEqual([
      [500, false],
      [500, false],
      [201, true],
    ]);
    expect(payloads[0]).toMatchObject({ quiz_id: QUIZ, started_at: '2026-12-21T00:00:00Z' });
    expect(payloads[0]!.session_id).toBeUndefined();
    for (const p of payloads.slice(1)) {
      expect(p.session_id).toBe(SESSION);
      expect(p.quiz_id).toBeUndefined();
      expect(p.secret).toBe('a'.repeat(64));
    }
    expect(progress).toEqual([500, 1000, 1201]);
  });

  it('gọi lại sau khi lần nộp cuối đã commit: lô nháp nhận kết quả replay → trả ngay', async () => {
    rpc.call.mockResolvedValue(result({ replayed: true }));
    const progress: [number, number, string][] = [];
    const out = await submitExamChunked({ session_id: SESSION, answers: answers(501) }, (...p) =>
      progress.push(p),
    );
    expect(out).toMatchObject({ final: true, replayed: true });
    expect(rpc.call).toHaveBeenCalledTimes(1);
    expect((rpc.call.mock.calls[0]![1].p_payload as { final: boolean }).final).toBe(false);
    expect(progress).toEqual([[501, 501, SESSION]]);
    // Một lần gọi nháp cũng trả được kết quả replay.
    rpc.call.mockResolvedValueOnce(result({ replayed: true }));
    const one = await submitExam({ session_id: SESSION, answers: answers(1) }, false);
    expect(one.final).toBe(true);
  });

  it('phản hồi sai dạng: bad_response, coi như lỗi mạng (không bỏ bài đã có thể được chấm)', async () => {
    rpc.call.mockResolvedValueOnce({ session_id: SESSION, final: true });
    const e = await submitExamChunked({ session_id: SESSION, answers: answers(501) }).catch(
      (x: unknown) => x,
    );
    expect(e).toMatchObject({ code: 'bad_response' });
    expect(classifyExamError(e)).toEqual({ kind: 'network' });
    expect(isAmbiguousError(e)).toBe(true);
  });

  it('resume: không gửi lại các lô nháp đã lưu (giữ lần lưu nháp của phiên)', async () => {
    rpc.call.mockImplementation(async (_fn, args) => {
      const p = args.p_payload as Record<string, unknown>;
      return p.final ? result() : { session_id: SESSION, final: false, saved: 1, saves: 3 };
    });
    const all = answers(1201);
    // Lần đầu: lô 1, 2 lưu xong, lô cuối lỗi mạng.
    const seen: [number, number, string][] = [];
    rpc.call
      .mockResolvedValueOnce({ session_id: SESSION, final: false, saved: 500 })
      .mockResolvedValueOnce({ session_id: SESSION, final: false, saved: 1000 })
      .mockRejectedValueOnce(new ApiError('network'));
    await expect(
      submitExamChunked({ session_id: SESSION, answers: all }, (...p) => seen.push(p)),
    ).rejects.toMatchObject({ code: 'network' });
    expect(seen.at(-1)).toEqual([1000, 1201, SESSION]);
    rpc.call.mockClear();
    // Gọi lại với resume: chỉ một lần nộp final với 201 câu còn lại.
    const out = await submitExamChunked({
      answers: all,
      resume: { session_id: SESSION, sent: seen.at(-1)![0] },
    });
    expect(out.final).toBe(true);
    expect(rpc.call).toHaveBeenCalledTimes(1);
    const p = rpc.call.mock.calls[0]![1].p_payload as Record<string, unknown>;
    expect(p).toMatchObject({ session_id: SESSION, final: true });
    expect((p.answers as ExamAnswer[]).map((a) => a.q)).toEqual(all.slice(1000).map((a) => a.q));
  });

  it('không có câu nào: một lần nộp final với mảng rỗng', async () => {
    rpc.call.mockResolvedValueOnce(result());
    await submitExamChunked({ session_id: SESSION, answers: [] });
    expect(rpc.call).toHaveBeenCalledTimes(1);
    expect(rpc.call.mock.calls[0]![1]).toEqual({
      p_payload: { session_id: SESSION, answers: [], final: true },
    });
  });

  it('examAnswerChunks', () => {
    expect(examAnswerChunks([])).toEqual([[]]);
    expect(examAnswerChunks([1, 2, 3], 2)).toEqual([[1, 2], [3]]);
  });
});

describe('xem lại và kho đáp án', () => {
  it('công tắc tắt: không có bảng đáp án dù server lỡ gửi', () => {
    expect(
      examResultKey(result({ results: [{ q: 'q1', c: 'a', answer: 'b', explanation_md: 'x' }] })),
    ).toEqual({});
  });

  it('công tắc bật: mọi câu có đáp án, kể cả câu bỏ trống', async () => {
    rpc.call.mockResolvedValueOnce(
      result({
        reveal: true,
        results: [
          { q: 'q1', c: 'a', ok: true, answer: 'a', explanation_md: null },
          { q: 'q2', c: null, ok: null, answer: ['x', 'y'], explanation_md: 'Vì vậy' },
        ],
        assets: [{ name: 'h.png', storage_path: 's/i/h.png' }],
      }),
    );
    const review = await getExamReview(SESSION, 'b'.repeat(64));
    expect(rpc.call).toHaveBeenCalledWith('get_exam_review', {
      p_session_id: SESSION,
      p_secret: 'b'.repeat(64),
    });
    expect(examResultKey(review)).toEqual({
      q1: { q: 'q1', answer: 'a', explanation_md: null },
      q2: { q: 'q2', answer: ['x', 'y'], explanation_md: 'Vì vậy' },
    });
  });

  it('my_revealed_answers', async () => {
    rpc.call.mockResolvedValueOnce({
      reveal: true,
      answers: [{ q: 'q1', answer: 'a', explanation_md: null }],
      assets: [],
    });
    const r = await getMyRevealedAnswers(QUIZ);
    expect(rpc.call).toHaveBeenCalledWith('my_revealed_answers', { p_quiz_id: QUIZ });
    expect(revealedKey(r)).toEqual({ q1: { q: 'q1', answer: 'a', explanation_md: null } });
    expect(revealedKey({ ...r, reveal: false })).toEqual({});
  });
});

describe('bí mật của khách', () => {
  it('64 hex, mỗi lần khác', () => {
    const a = newExamSecret();
    expect(isExamSecret(a)).toBe(true);
    expect(newExamSecret()).not.toBe(a);
    expect(isExamSecret('A'.repeat(64))).toBe(false);
    expect(isExamSecret(null)).toBe(false);
  });
});

describe('classifyExamError', () => {
  it('mạng / lỗi lạ / không phải ApiError → thử lại', () => {
    expect(classifyExamError(new ApiError('network'))).toEqual({ kind: 'network' });
    expect(classifyExamError(new ApiError('unknown'))).toEqual({ kind: 'network' });
    expect(classifyExamError(new Error('x'))).toEqual({ kind: 'network' });
  });

  it('rate_limited đọc số giây từ detail', () => {
    const e = fromPostgrest({ code: 'P0001', message: 'rate_limited', details: '42' });
    expect(classifyExamError(e)).toEqual({ kind: 'rate_limited', retryAfterS: 42 });
    expect(
      classifyExamError(new ApiError('rate_limited', undefined, { detail: 'attempts' })),
    ).toEqual({ kind: 'rate_limited', retryAfterS: 60 });
    expect(classifyExamError(new ApiError('rate_limited', undefined, { detail: '0' }))).toEqual({
      kind: 'rate_limited',
      retryAfterS: 1,
    });
  });

  it('forbidden giữ lý do ở detail, có thông báo riêng', () => {
    const e = fromPostgrest({
      code: '42501',
      message: 'forbidden',
      details: 'mode_not_allowed:exam',
    });
    expect(e.code).toBe('forbidden');
    expect(classifyExamError(e)).toEqual({ kind: 'forbidden', reason: 'mode_not_allowed:exam' });
    expect(errorKey(e)).toBe('examGrading.error.examNotAllowed');
    expect(errorKey(fromPostgrest({ code: '42501', message: 'permission denied' }))).toBe(
      'error.forbidden',
    );
    expect(
      classifyExamError(fromPostgrest({ code: '42501', message: 'permission denied' })),
    ).toEqual({ kind: 'forbidden', reason: null });
  });

  it('mã khác: từ chối hẳn', () => {
    expect(errorKey(fromPostgrest({ code: 'P0001', message: 'too_large', details: 'saves' }))).toBe(
      'examGrading.error.tooManySaves',
    );
    const e = fromPostgrest({ code: 'P0001', message: 'expired' });
    expect(classifyExamError(e)).toEqual({ kind: 'permanent', code: 'expired' });
    expect(errorKey(e)).toBe('examGrading.error.expired');
    expect(errorKey(new ApiError('not_submitted'))).toBe('examGrading.error.notSubmitted');
    expect(errorKey(new ApiError('forbidden', undefined, { detail: 'duplicate_disabled' }))).toBe(
      'examGrading.error.duplicateDisabled',
    );
  });
});
