import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError, isAmbiguousError } from './errors';
import { checkEmbeddedAnswers, EMBED_CHECK_MAX, getEmbeddedQuestions } from './embeds';

// 020_embeds + 023_exam_grading: câu nhúng tham chiếu. Đáp án / lời giải trong get_embedded_questions
// là tuỳ chọn (bước 2 bỏ hẳn); chấm bằng check_embedded_answers (≤ 50 câu mỗi lần, không ghi gì).

const rpc = vi.hoisted(() => ({
  call: vi.fn<(fn: string, args: Record<string, unknown>) => Promise<unknown>>(),
}));
vi.mock('./untyped', () => ({ callRpc: rpc.call }));

const REF = { item: 'qa', section: 'p1', number: 12 };
const FOUND = {
  ref: REF,
  id: 'q12',
  type: 'single',
  stem_md: 'Đề',
  options: [
    { id: 'a', md: 'A' },
    { id: 'b', md: 'B' },
  ],
  lock_options: false,
  section_title: 'Phần 1',
  number: 12,
};

beforeEach(() => {
  rpc.call.mockReset();
});

describe('getEmbeddedQuestions', () => {
  it('gửi refs theo slug, nhận câu không có đáp án (bước 2) và câu thiếu', async () => {
    rpc.call.mockResolvedValue([
      { ...FOUND, checkable: true },
      { ref: { ...REF, number: 99 }, missing: true },
    ]);
    const rows = await getEmbeddedQuestions('lesson1', 'qa', [
      { section: 'p1', number: 12 },
      { section: 'p1', number: 99 },
    ]);
    expect(rpc.call).toHaveBeenCalledWith('get_embedded_questions', {
      p_lesson_item_id: 'lesson1',
      p_refs: [
        { item: 'qa', section: 'p1', number: 12 },
        { item: 'qa', section: 'p1', number: 99 },
      ],
    });
    expect(rows[0]).toMatchObject({
      missing: false,
      checkable: true,
      sectionTitle: 'Phần 1',
      question: { id: 'q12', answer: null, explanation_md: null },
    });
    expect(rows[1]).toEqual({ ref: { ...REF, number: 99 }, missing: true });
  });

  it('server cũ (020): có đáp án, không có checkable → coi như chấm được', async () => {
    rpc.call.mockResolvedValue([{ ...FOUND, answer: 'b', explanation_md: 'Vì vậy.' }]);
    const [row] = await getEmbeddedQuestions('lesson1', 'qa', [{ section: 'p1', number: 12 }]);
    expect(row).toMatchObject({
      checkable: true,
      question: { answer: 'b', explanation_md: 'Vì vậy.' },
    });
  });

  it('ảnh đề / phương án và cờ learner_hidden (quiz kín, chỉ người soạn nhận câu)', async () => {
    rpc.call.mockResolvedValue([
      {
        ...FOUND,
        checkable: true,
        learner_hidden: true,
        assets: [{ name: 'opt.png', storage_path: 'sp/qa/opt.png', mime: 'image/png', width: 10 }],
      },
    ]);
    const [row] = await getEmbeddedQuestions('lesson1', 'qa', [{ section: 'p1', number: 12 }]);
    expect(row).toMatchObject({
      learnerHidden: true,
      assets: [{ name: 'opt.png', storage_path: 'sp/qa/opt.png' }],
    });
  });

  it('trường mới null / thiếu không làm hỏng cả khối: mặc định chấm được, không ảnh, không ẩn', async () => {
    rpc.call.mockResolvedValue([
      { ...FOUND, checkable: null, learner_hidden: null, assets: null },
      { ...FOUND, id: 'q13', number: 13, ref: { ...REF, number: 13 } },
      { ref: { ...REF, number: 99 }, missing: true, reason: null },
    ]);
    const rows = await getEmbeddedQuestions('lesson1', 'qa', [
      { section: 'p1', number: 12 },
      { section: 'p1', number: 13 },
      { section: 'p1', number: 99 },
    ]);
    for (const row of rows.slice(0, 2)) {
      expect(row).toMatchObject({ checkable: true, learnerHidden: false, assets: [] });
    }
    expect(rows[2]).toEqual({ ref: { ...REF, number: 99 }, missing: true });
  });
});

describe('checkEmbeddedAnswers', () => {
  it('chấm được / không chấm được, kèm ảnh', async () => {
    rpc.call.mockResolvedValue({
      results: [
        { q: 'q1', checkable: true, ok: false, answer: 'b', explanation_md: '![](asset:h.png)' },
        { q: 'q2', checkable: false },
      ],
      assets: [{ name: 'h.png', storage_path: 'sp/quiz/h.png' }],
    });
    const res = await checkEmbeddedAnswers('lesson1', [
      { q: 'q1', c: 'a' },
      { q: 'q2', c: ['a', 'b'] },
    ]);
    expect(rpc.call).toHaveBeenCalledWith('check_embedded_answers', {
      p_lesson_item_id: 'lesson1',
      p_answers: [
        { q: 'q1', c: 'a' },
        { q: 'q2', c: ['a', 'b'] },
      ],
    });
    expect(res.results).toEqual([
      { q: 'q1', checkable: true, ok: false, answer: 'b', explanation_md: '![](asset:h.png)' },
      { q: 'q2', checkable: false },
    ]);
    expect(res.assets).toEqual([{ name: 'h.png', storage_path: 'sp/quiz/h.png' }]);
  });

  it(`chia lô ${EMBED_CHECK_MAX} câu, gộp kết quả theo thứ tự và bỏ ảnh trùng tên`, async () => {
    rpc.call.mockImplementation(async (_fn, args) => {
      const answers = args.p_answers as { q: string }[];
      return {
        results: answers.map((a) => ({ q: a.q, checkable: false })),
        assets: [{ name: 'x.png', storage_path: 'p/x.png' }],
      };
    });
    const answers = Array.from({ length: EMBED_CHECK_MAX + 3 }, (_, i) => ({ q: `q${i}`, c: 'a' }));
    const res = await checkEmbeddedAnswers('lesson1', answers);
    expect(rpc.call).toHaveBeenCalledTimes(2);
    expect(rpc.call.mock.calls[1]?.[1]).toMatchObject({
      p_answers: answers.slice(EMBED_CHECK_MAX),
    });
    expect(res.results.map((r) => r.q)).toEqual(answers.map((a) => a.q));
    expect(res.assets).toHaveLength(1);
  });

  it('phản hồi sai dạng → bad_response (không phải lỗi vĩnh viễn)', async () => {
    rpc.call.mockResolvedValue([{ q: 'q1', checkable: true }]);
    const err = await checkEmbeddedAnswers('lesson1', [{ q: 'q1', c: 'a' }]).catch((e) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe('bad_response');
    expect(isAmbiguousError(err)).toBe(true);
  });

  it('lỗi server (not_found, mạng) truyền nguyên', async () => {
    rpc.call.mockRejectedValue(new ApiError('network'));
    await expect(checkEmbeddedAnswers('lesson1', [{ q: 'q1', c: 'a' }])).rejects.toMatchObject({
      code: 'network',
    });
  });
});
