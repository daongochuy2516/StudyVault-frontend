// Dữ liệu mẫu cho test engine (không dùng trong app).
import type { QuizData, QuizQuestion } from '../types';
import { DEFAULT_QUIZ_SETTINGS } from '../types';
import type { SessionConfig } from './session';

export function q(partial: Partial<QuizQuestion> & { id: string }): QuizQuestion {
  return {
    section_id: 's1',
    number: 1,
    type: 'single',
    stem_md: `Câu ${partial.id}`,
    options: ['a', 'b', 'c', 'd'].map((id) => ({ id, md: `PA ${id}` })),
    answer: 'a',
    explanation_md: null,
    lock_options: false,
    tags: [],
    difficulty: null,
    source_ref: null,
    sort_order: partial.number ?? 1,
    flags: [],
    ...partial,
  };
}

/** Quiz 2 phần: s1 có câu 1..n1, s2 có câu 1..n2 (id `s1-1`, `s2-3`…). */
export function makeQuiz(n1 = 10, n2 = 5, extra: QuizQuestion[] = []): QuizData {
  const questions: QuizQuestion[] = [];
  for (let i = 1; i <= n1; i++) questions.push(q({ id: `s1-${i}`, section_id: 's1', number: i }));
  for (let i = 1; i <= n2; i++) questions.push(q({ id: `s2-${i}`, section_id: 's2', number: i }));
  questions.push(...extra);
  return {
    item_id: 'item-1',
    language: 'vi',
    settings: DEFAULT_QUIZ_SETTINGS,
    question_count: questions.length,
    updated_at: '2026-01-01T00:00:00Z',
    sections: [
      { id: 's1', key: 'p1', title: 'Phần 1', description: null, sort_order: 0 },
      { id: 's2', key: 'p2', title: 'Phần 2', description: null, sort_order: 1 },
    ],
    questions,
  };
}

export function config(partial: Partial<SessionConfig> = {}): SessionConfig {
  return {
    mode: 'practice',
    sectionIds: [],
    range: null,
    count: null,
    shuffleQuestions: false,
    shuffleOptions: false,
    timeLimitSec: null,
    ...partial,
  };
}
