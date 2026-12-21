import { describe, expect, it } from 'vitest';
import { config } from './engine/testing';
import { bankLocked, explanationsShown } from './explanations';
import { DEFAULT_QUIZ_SETTINGS, type QuizData } from './types';

function quizWith(showExplanationInExam: boolean): QuizData {
  return {
    item_id: 'i',
    language: 'vi',
    settings: { ...DEFAULT_QUIZ_SETTINGS, showExplanationInExam },
    question_count: 0,
    updated_at: '2026-01-01T00:00:00Z',
    sections: [],
    questions: [],
  };
}

describe('explanationsShown', () => {
  it('luyện tập luôn hiện; thi thử theo cài đặt', () => {
    expect(explanationsShown({ config: config() }, quizWith(false))).toBe(true);
    expect(explanationsShown({ config: config() }, quizWith(true))).toBe(true);
    expect(explanationsShown({ config: config({ mode: 'exam' }) }, quizWith(false))).toBe(false);
    expect(explanationsShown({ config: config({ mode: 'exam' }) }, quizWith(true))).toBe(true);
  });
});

describe('bankLocked', () => {
  it('chỉ khoá khi đang thi thử dở', () => {
    expect(bankLocked(null)).toBe(false);
    expect(bankLocked({ config: config(), finishedAt: null })).toBe(false);
    expect(bankLocked({ config: config({ mode: 'exam' }), finishedAt: null })).toBe(true);
    expect(bankLocked({ config: config({ mode: 'exam' }), finishedAt: 1 })).toBe(false);
  });
});
