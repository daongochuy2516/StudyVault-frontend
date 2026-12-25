import { beforeEach, describe, expect, it, vi } from 'vitest';
import { queryKeys } from './keys';
import { getQuizContent } from './quizzes';

const rpc = vi.hoisted(() => ({
  call: vi.fn<(fn: string, args: Record<string, unknown>) => Promise<unknown>>(),
}));
vi.mock('./untyped', () => ({ callRpc: rpc.call }));

const ITEM = '33333333-3333-4333-8333-333333333333';

function payload(answers: boolean, extra: Record<string, unknown> = {}) {
  return {
    item_id: ITEM,
    language: 'vi',
    settings: {
      modes: ['exam'],
      defaultTimeMin: null,
      defaultCount: null,
      showExplanationInExam: false,
    },
    question_count: 1,
    updated_at: '2026-12-21T00:00:00Z',
    sections: [{ id: 's1', key: 'p1', title: 'P1', description: null, sort_order: 0 }],
    questions: [
      {
        id: 'q1',
        section_id: 's1',
        number: 1,
        type: 'single',
        stem_md: 'Hình ![](asset:h.png)',
        options: [
          { id: 'a', md: 'A' },
          { id: 'b', md: 'B' },
        ],
        answer: answers ? 'a' : null,
        explanation_md: answers ? 'Vì A' : null,
        has_explanation: true,
        lock_options: false,
        tags: [],
        difficulty: null,
        source_ref: 'tr. 2',
        sort_order: 0,
        flags: [],
      },
    ],
    answers_included: answers,
    assets: [{ name: 'h.png', storage_path: 's/i/h.png', mime: 'image/png', width: 10, height: 5 }],
    paper: null,
    ...extra,
  };
}

beforeEach(() => rpc.call.mockReset());

describe('getQuizContent', () => {
  it('setup: chỉ dữ liệu màn Thiết lập, câu là chỗ trống, không giữ thứ server lỡ gửi', async () => {
    rpc.call.mockResolvedValueOnce(payload(false, { has_paper: true, paper_pages: 4 }));
    const q = await getQuizContent(ITEM, 'setup');
    expect(rpc.call).toHaveBeenCalledWith('get_quiz_content', {
      p_item_id: ITEM,
      p_mode: 'setup',
    });
    expect(q.answers_included).toBe(false);
    expect(q.questions[0]).toMatchObject({
      answer: null,
      explanation_md: null,
      hidden: true,
      stem_md: '',
      options: [],
    });
    expect(q).toMatchObject({ paper_hidden: true, has_paper: true, paper_pages: 4, paper: null });
    expect(JSON.stringify(q)).not.toMatch(/Hình|h\.png|tr\. 2/);
    // Không đoán false: quizPolicy suy theo chế độ như server.
    expect(q.settings.examAccountsOnly).toBeUndefined();
    expect(q.assets).toEqual([]);
  });

  it('practice: có đáp án; câu thiếu đáp án → invalid_input', async () => {
    rpc.call.mockResolvedValueOnce(payload(true));
    const q = await getQuizContent(ITEM, 'practice');
    expect(q.questions[0]!.answer).toBe('a');
    expect('has_explanation' in q.questions[0]!).toBe(false);
    rpc.call.mockResolvedValueOnce(payload(false));
    await expect(getQuizContent(ITEM, 'practice')).rejects.toMatchObject({ code: 'invalid_input' });
  });

  it('paper và item_id lạ', async () => {
    rpc.call.mockResolvedValueOnce(
      payload(true, {
        paper: {
          storage_path: 's/i/de.pdf',
          original_name: 'de.pdf',
          size_bytes: 1000,
          page_count: 4,
          allow_download: false,
        },
      }),
    );
    expect((await getQuizContent(ITEM, 'practice')).paper?.page_count).toBe(4);
    rpc.call.mockResolvedValueOnce(
      payload(false, { item_id: 'other', has_paper: false, paper_pages: null }),
    );
    await expect(getQuizContent(ITEM, 'setup')).rejects.toMatchObject({
      code: 'invalid_input',
    });
  });

  it('key nội dung nằm dưới detail (invalidate detail là tải lại mọi chế độ)', () => {
    const detail = queryKeys.quizzes.detail(ITEM);
    expect(queryKeys.quizzes.content(ITEM, 'edit').slice(0, detail.length)).toEqual([...detail]);
  });
});
