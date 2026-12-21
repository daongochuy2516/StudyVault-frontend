import { describe, expect, it } from 'vitest';
import type { QuizQuestion } from '../../quiz/types';
import {
  changeType,
  draftFromQuestion,
  draftToInput,
  emptyDraft,
  moveOption,
  removeOption,
  setOptionText,
  toggleCorrect,
  validateDraft,
  type QuestionDraft,
} from './questionDraft';

function withOptions(texts: string[]): QuestionDraft {
  let d = { ...emptyDraft('s1'), stem: 'Đề' };
  d = { ...d, options: d.options.slice(0, 0) };
  for (const md of texts) {
    d = { ...d, options: [...d.options, { key: d.options.length + 1000, md }] };
  }
  return d;
}

const question: QuizQuestion = {
  id: 'q1',
  section_id: 's1',
  number: 7,
  type: 'multiple',
  stem_md: 'Chọn số chẵn',
  options: [
    { id: 'a', md: '1' },
    { id: 'b', md: '2' },
    { id: 'c', md: '4' },
  ],
  answer: ['b', 'c'],
  explanation_md: null,
  lock_options: false,
  tags: ['số'],
  difficulty: 2,
  source_ref: null,
  sort_order: 10,
  flags: ['ai_unsure'],
};

describe('validateDraft', () => {
  it('câu một đáp án: phải chọn đúng một phương án đang có', () => {
    const d = withOptions(['A', 'B', 'C']);
    expect(validateDraft(d).answer?.key).toBe('quizAdmin.validate.singleAnswer');
    const picked = toggleCorrect(d, d.options[1]!.key);
    expect(validateDraft(picked)).toEqual({});
    // Xoá phương án đang là đáp án: lại thiếu đáp án.
    const removed = removeOption(picked, picked.options[1]!.key);
    expect(validateDraft(removed).answer?.key).toBe('quizAdmin.validate.singleAnswer');
  });

  it('câu nhiều đáp án: cần ít nhất một', () => {
    const d = changeType(withOptions(['A', 'B']), 'multiple');
    expect(validateDraft(d).answer?.key).toBe('quizAdmin.validate.multipleAnswer');
    expect(validateDraft(toggleCorrect(d, d.options[0]!.key))).toEqual({});
  });

  it('phương án trống và số phương án ngoài 2–10 bị báo', () => {
    const d = toggleCorrect(withOptions(['A', ' ']), 1000);
    expect(validateDraft(d)['option.1001']?.key).toBe('quizAdmin.validate.optionEmpty');
    const one = toggleCorrect(withOptions(['A']), 1000);
    expect(validateDraft(one).options?.key).toBe('quizAdmin.validate.optionsCount');
  });

  it('Đúng/Sai: phương án cố định, chỉ cần chọn Đúng hoặc Sai', () => {
    const d = changeType(withOptions(['x', '']), 'true_false');
    expect(validateDraft(d).answer?.key).toBe('quizAdmin.validate.trueFalseAnswer');
    // Phương án single/multiple trống không ảnh hưởng câu Đúng/Sai.
    const ok = { ...d, trueFalse: 'b' as const };
    expect(validateDraft(ok)).toEqual({});
    const input = draftToInput(ok);
    expect(input.options).toEqual([
      { id: 'a', md: 'Đúng' },
      { id: 'b', md: 'Sai' },
    ]);
    expect(input.answer).toBe('b');
    expect(input.lock_options).toBe(false);
  });

  it('điền ngắn: cần ít nhất một đáp án, gửi danh sách đã cắt và bỏ trùng', () => {
    const d = changeType(withOptions(['A', 'B']), 'short_text');
    expect(validateDraft({ ...d, accepted: ['  '] }).answer?.key).toBe(
      'quizAdmin.validate.shortAnswer',
    );
    const ok = { ...d, accepted: [' Hà Nội ', 'Hà Nội', '', 'HN'] };
    expect(validateDraft(ok)).toEqual({});
    const input = draftToInput(ok);
    expect(input.options).toEqual([]);
    expect(input.answer).toEqual(['Hà Nội', 'HN']);
  });

  it('điền ngắn: đáp án chỉ có dấu / khoảng trắng lạ (chuẩn hoá ra rỗng) bị chặn ở ô của nó', () => {
    const d = changeType(withOptions(['A', 'B']), 'short_text');
    const errs = validateDraft({ ...d, accepted: ['Hà Nội', '\u0301', '\u0085', '\ufeff\u0300'] });
    expect(errs['accepted.0']).toBeUndefined();
    for (const i of [1, 2, 3]) {
      expect(errs[`accepted.${i}`]?.key).toBe('quizAdmin.validate.shortNormalizedEmpty');
    }
    expect(errs.answer).toBeUndefined();
    // Ô chỉ có khoảng trắng thường vẫn bị bỏ qua khi lưu, không báo lỗi riêng.
    expect(validateDraft({ ...d, accepted: ['Hà Nội', '   '] })).toEqual({});
  });

  it('đề trống, số câu sai, quá dài', () => {
    const d = toggleCorrect(withOptions(['A', 'B']), 1000);
    const errs = validateDraft({ ...d, stem: '  ', number: '0', source: 'x'.repeat(201) });
    expect(errs.stem?.key).toBe('quizAdmin.validate.stemRequired');
    expect(errs.number?.key).toBe('quizAdmin.validate.number');
    expect(errs.source?.key).toBe('quizAdmin.validate.tooLong');
  });
});

describe('chuyển đổi bản nháp', () => {
  it('đọc câu có sẵn rồi ghi lại giữ nguyên dữ liệu', () => {
    const d = draftFromQuestion(question);
    expect(validateDraft(d)).toEqual({});
    expect(draftToInput(d)).toEqual({
      id: 'q1',
      section_id: 's1',
      number: 7,
      type: 'multiple',
      stem_md: 'Chọn số chẵn',
      options: question.options,
      answer: ['b', 'c'],
      explanation_md: null,
      lock_options: false,
      tags: ['số'],
      difficulty: 2,
      source_ref: null,
      flags: ['ai_unsure'],
    });
  });

  it('đổi thứ tự phương án: đáp án đi theo phương án, id đánh lại theo vị trí', () => {
    const d = draftFromQuestion({ ...question, type: 'single', answer: 'c' });
    const moved = moveOption(d, d.options[2]!.key, -1);
    const input = draftToInput(setOptionText(moved, moved.options[0]!.key, ' 1 '));
    expect(input.options).toEqual([
      { id: 'a', md: '1' },
      { id: 'b', md: '4' },
      { id: 'c', md: '2' },
    ]);
    expect(input.answer).toBe('b');
  });

  it('đổi multiple → single chỉ giữ một đáp án', () => {
    const d = changeType(draftFromQuestion(question), 'single');
    expect(d.correct).toHaveLength(1);
    expect(draftToInput(d).answer).toBe('b');
  });

  it('số câu trống = để server tự đánh số', () => {
    const d = toggleCorrect(withOptions(['A', 'B']), 1001);
    expect(draftToInput(d).number).toBeNull();
    expect(draftToInput({ ...d, number: '12' }).number).toBe(12);
  });
});
