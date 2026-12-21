import { correctOptionIds, optionLetter, type Choice } from './engine';
import type { QuizOption, QuizQuestion } from './types';

/** Lựa chọn → danh sách id phương án (single: một phần tử; short_text: rỗng). */
export function pickedIds(question: QuizQuestion, choice: Choice | undefined): string[] {
  if (choice === undefined || question.type === 'short_text') return [];
  return typeof choice === 'string' ? [choice] : choice;
}

/** "B" / "A, C" theo thứ tự hiển thị; short_text: các đáp án chấp nhận. */
export function correctAnswerLabel(question: QuizQuestion, displayed: readonly QuizOption[]) {
  if (question.type === 'short_text') {
    const accepted = typeof question.answer === 'string' ? [question.answer] : question.answer;
    return accepted.join(' / ');
  }
  const ids = new Set(correctOptionIds(question));
  return displayed.flatMap((o, i) => (ids.has(o.id) ? [optionLetter(i)] : [])).join(', ');
}
