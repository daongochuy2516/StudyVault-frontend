// Dữ liệu mẫu cho test của trang soạn quiz.
import type { QuizData, QuizQuestion } from '../../quiz/types';

export function makeQuestion(id: string, extra: Partial<QuizQuestion> = {}): QuizQuestion {
  return {
    id,
    section_id: 's1',
    number: 1,
    type: 'single',
    stem_md: `Đề ${id}`,
    options: [
      { id: 'a', md: 'Một' },
      { id: 'b', md: 'Hai' },
    ],
    answer: 'a',
    explanation_md: null,
    lock_options: false,
    tags: [],
    difficulty: null,
    source_ref: null,
    sort_order: 10,
    flags: [],
    ...extra,
  };
}

export function makeQuiz(questions: QuizQuestion[] = []): QuizData {
  return {
    item_id: 'item1',
    language: 'vi',
    settings: {
      modes: ['practice', 'exam'],
      defaultTimeMin: null,
      defaultCount: null,
      showExplanationInExam: false,
    },
    question_count: questions.length,
    updated_at: '2026-01-01T00:00:00Z',
    sections: [
      { id: 's1', key: 'p1', title: 'Phần một', description: null, sort_order: 10 },
      { id: 's2', key: 'p2', title: 'Phần hai', description: null, sort_order: 20 },
    ],
    questions,
  };
}

/** Một mutation giả: mutateAsync / mutate gọi cùng một hàm mock. */
export function fakeMutation<TArgs, TResult>(fn: (args: TArgs) => Promise<TResult>) {
  return {
    mutateAsync: fn,
    mutate: (args: TArgs, opts?: { onSuccess?: (r: TResult) => void }) => {
      void fn(args).then((r) => opts?.onSuccess?.(r));
    },
    isPending: false,
  };
}
