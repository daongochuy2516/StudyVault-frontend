import { correctOptionIds, optionLetter, type Choice } from './engine';
import type { PlayerQuestion, QuizOption, QuizQuestion } from './types';

/** Lựa chọn → danh sách id phương án (single: một phần tử; short_text: rỗng). */
export function pickedIds(
  question: Pick<PlayerQuestion, 'type'>,
  choice: Choice | undefined,
): string[] {
  if (choice === undefined || question.type === 'short_text') return [];
  return typeof choice === 'string' ? [choice] : choice;
}

/** Các đáp án chấp nhận của câu short_text. */
export function acceptedAnswers(question: Pick<QuizQuestion, 'answer'>): string[] {
  return typeof question.answer === 'string' ? [question.answer] : question.answer;
}

/** "B" / "A, C" theo thứ tự hiển thị; short_text: các đáp án chấp nhận. */
export function correctAnswerLabel(
  question: Pick<QuizQuestion, 'type' | 'answer'>,
  displayed: readonly QuizOption[],
) {
  if (question.type === 'short_text') return acceptedAnswers(question).join(' / ');
  const ids = new Set(correctOptionIds(question));
  return displayed.flatMap((o, i) => (ids.has(o.id) ? [optionLetter(i)] : [])).join(', ');
}
