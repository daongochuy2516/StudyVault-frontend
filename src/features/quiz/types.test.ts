import { describe, expect, it } from 'vitest';
import {
  answerKeyFrom,
  applyKey,
  DEFAULT_QUIZ_SETTINGS,
  isKeyed,
  toSheet,
  toSheetQuestion,
  type QuizData,
  type QuizQuestion,
} from './types';

function question(id: string, extra: Partial<QuizQuestion> = {}): QuizQuestion {
  return {
    id,
    section_id: 's1',
    number: 1,
    type: 'single',
    stem_md: `Câu ${id}`,
    options: [
      { id: 'a', md: 'A' },
      { id: 'b', md: 'B' },
    ],
    answer: 'a',
    explanation_md: null,
    lock_options: false,
    tags: [],
    difficulty: null,
    source_ref: null,
    sort_order: 0,
    flags: [],
    ...extra,
  };
}

const quiz: QuizData = {
  item_id: 'i',
  language: 'vi',
  settings: DEFAULT_QUIZ_SETTINGS,
  question_count: 3,
  updated_at: '2026-01-01T00:00:00Z',
  sections: [],
  questions: [
    question('q1', { explanation_md: 'Vì A' }),
    question('q2', { answer: ['a', 'b'], type: 'multiple', explanation_md: '   ' }),
    question('q3', { type: 'short_text', options: [], answer: ['x'] }),
  ],
};

describe('DEFAULT_QUIZ_SETTINGS', () => {
  it('mặc định cả hai chế độ, công tắc tắt, không ghi examAccountsOnly (suy theo chế độ)', () => {
    expect(DEFAULT_QUIZ_SETTINGS).toEqual({
      modes: ['practice', 'exam'],
      defaultTimeMin: null,
      defaultCount: null,
      showExplanationInExam: false,
    });
  });
});

describe('toSheet', () => {
  it('bỏ đáp án và lời giải, giữ has_explanation, không đổi quiz gốc', () => {
    const sheet = toSheet(quiz);
    expect(sheet.answers_included).toBe(false);
    expect(
      sheet.questions.map((q) => [q.id, q.answer, q.explanation_md, q.has_explanation]),
    ).toEqual([
      ['q1', null, null, true],
      ['q2', null, null, false],
      ['q3', null, null, false],
    ]);
    expect(sheet.questions[0]!.stem_md).toBe('Câu q1');
    expect(quiz.questions[0]!.answer).toBe('a');
    expect(JSON.stringify(sheet)).not.toContain('Vì A');
  });

  it('câu phiếu thi giữ has_explanation server đã báo', () => {
    const q = toSheetQuestion({ ...question('q9'), answer: null, has_explanation: true });
    expect(q.has_explanation).toBe(true);
    expect(isKeyed(q)).toBe(false);
  });
});

describe('applyKey', () => {
  it('chỉ điền các câu có trong bảng đáp án', () => {
    const key = answerKeyFrom(
      [{ q: 'q2', answer: ['b'], explanation_md: null }],
      [
        { q: 'q2', answer: ['a', 'b'], explanation_md: 'Cả hai' },
        { q: 'q3', answer: ['x'], explanation_md: null },
      ],
    );
    expect(key.q2).toEqual({ q: 'q2', answer: ['a', 'b'], explanation_md: 'Cả hai' });
    const keyed = applyKey(toSheet(quiz), key);
    expect(
      keyed.questions.map((q) => [q.id, q.answer, q.explanation_md, q.has_explanation]),
    ).toEqual([
      ['q1', null, null, true],
      ['q2', ['a', 'b'], 'Cả hai', true],
      ['q3', ['x'], null, false],
    ]);
    expect(keyed.questions.filter(isKeyed).map((q) => q.id)).toEqual(['q2', 'q3']);
  });

  it('bảng rỗng → giữ nguyên phiếu thi; khoá kế thừa từ Object.prototype không tính', () => {
    const sheet = toSheet({ ...quiz, questions: [question('constructor')] });
    expect(applyKey(sheet, {}).questions[0]!.answer).toBeNull();
  });
});
