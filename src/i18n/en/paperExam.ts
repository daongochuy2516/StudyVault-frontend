import type { paperExam as vi } from '../vi/paperExam';
import type { EnPart } from './types';

export const paperExam = {
  'paperExam.title': 'PDF exam',
  'paperExam.setup.meta': '{n|# question|# questions} · PDF, {pages|# page|# pages}',
  'paperExam.setup.metaNoPages': '{n|# question|# questions} · PDF exam',
  'paperExam.setup.howTo':
    'Read the questions in the PDF, then fill in the answer sheet. Questions and options stay in the same order as on the paper.',
  'paperExam.setup.examTitle': 'Take the exam',
  'paperExam.setup.practiceTitle': 'Practice on the paper',
  'paperExam.setup.practiceDesc':
    'See right or wrong as soon as you fill in a bubble, with explanations if the author wrote them.',
  'paperExam.setup.startExam': 'Start exam',
  'paperExam.setup.startPractice': 'Start practice',
  'paperExam.setup.noQuestions': 'This exam has no answer sheet yet',
  'paperExam.setup.noQuestionsBody':
    'The author has not pasted the answer key, so the exam cannot be taken yet. You can still read the paper below.',
  'paperExam.pane.label': 'Show',
  'paperExam.pane.paper': 'Paper',
  'paperExam.pane.sheet': 'Answer sheet ({answered}/{total})',
  'paperExam.pdf.noAccess': 'Cannot open the exam file',
  'paperExam.pdf.noAccessBody':
    'The exam file is gone or you are not allowed to view it. Try reloading the page.',
  'paperExam.sheet.title': 'Answer sheet',
  'paperExam.sheet.question': 'Question {label}',
  'paperExam.sheet.rowLabel': 'Q{label}',
  'paperExam.sheet.multiple': 'Question {label} (choose all that apply)',
  'paperExam.sheet.page': 'p. {page}',
  'paperExam.sheet.goPage': 'Question {label}: open page {page} of the paper',
  'paperExam.sheet.true': 'T',
  'paperExam.sheet.false': 'F',
  'paperExam.sheet.trueLabel': 'True',
  'paperExam.sheet.falseLabel': 'False',
  'paperExam.sheet.textLabel': 'Question {label}: your answer',
  'paperExam.sheet.textPlaceholder': 'Type your answer',
  'paperExam.sheet.correct': 'Correct',
  'paperExam.sheet.correctOption': 'correct answer',
  'paperExam.sheet.wrong': 'Wrong',
  'paperExam.sheet.blank': 'Blank',
  'paperExam.sheet.answer': 'Answer: {answer}',
  'paperExam.sheet.explanation': 'Explanation',
  'paperExam.sheet.keyboardHint':
    'Arrow keys move between the bubbles of a question; Space or Enter fills one in, Delete clears it.',
  'paperExam.bar.answered': 'Filled {answered}/{total}',
  'paperExam.review.title': 'Review answer sheet',
  'paperExam.review.back': 'Result',
} satisfies EnPart<typeof vi>;
