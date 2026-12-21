import type { embeds as vi } from '../vi/embeds';
import type { EnPart } from './types';

export const embeds = {
  // Cảnh báo SVLF (trình soạn bài học, wizard nhập bài học)
  'embeds.issue.W_QUIZ_V1':
    'A :::quiz block needs “version: {version}” in the front matter (the document says version 1). The reader still shows the questions.',
  'embeds.issue.syntax.syntax':
    'Invalid :::quiz line: use item="quiz-slug" ref="p1/12, p1/13", or leave it empty, then write one JSON question and close it with a ::: line.',
  'embeds.issue.syntax.item':
    'Missing or invalid item="…": it needs the slug of a quiz in the same space (lowercase letters, digits, hyphens).',
  'embeds.issue.syntax.ref':
    'Missing or invalid ref="…": it needs a comma-separated list of section/number keys, e.g. ref="p1/12, p1/13".',
  'embeds.issue.syntax.unterminated':
    'Unclosed :::quiz block: add a line with only ::: right after the JSON question. Learners will not see this question until you fix it.',
  'embeds.issue.syntax.empty':
    'Empty :::quiz block: write one JSON question between :::quiz and :::.',
  'embeds.issue.syntax.too_large': 'The question in the :::quiz block is too long.',
  'embeds.issue.syntaxDetail': '{message} Problem: “{detail}”.',
  'embeds.issue.W_QUIZ_REFS':
    'A :::quiz block can reference up to {max|# question|# questions}; split it into several blocks.',
  'embeds.issue.W_QUIZ_JSON':
    'The question in the :::quiz block is not valid JSON (missing comma, quote or bracket?).',
  'embeds.issue.W_QUIZ_QUESTION': ':::quiz question: {message}',
  'embeds.issue.W_QUIZ_QUESTION_FIELD': ':::quiz question, {field}: {message}',
  'embeds.issue.W_QUIZ_ESCAPE':
    'A :::quiz question has “{seq}” with a single \\: in a JSON string, \\f, \\t, \\b, \\r, \\n are control characters, so the formula renders wrong. Use two backslashes: “{fixed}”.',
  'embeds.issue.W_QUIZ_PREFIX':
    'Options in a :::quiz question still have prefixes like “A.”, “B)”: remove them, the site adds the letters itself (otherwise the letters show twice).',

  // Khung câu hỏi trong bài
  'embeds.label': 'Quick check',
  'embeds.labelRef': 'Question {n} · {section}',
  'embeds.multipleHint': 'Select all correct answers, then click Check.',
  'embeds.check': 'Check',
  'embeds.retry': 'Try again',
  'embeds.reload': 'Retry',
  'embeds.correct': 'Correct!',
  'embeds.wrong': 'Not quite.',
  'embeds.shortTextLabel': 'Your answer',
  'embeds.acceptedAnswers': 'Accepted answers: {answers}',
  'embeds.explanation': 'Explanation',
  'embeds.loading': 'Loading question…',
  'embeds.loadError': 'Could not load the question in this lesson.',
  'embeds.previewRef': 'Questions from quiz “{item}”: {refs}',
  'embeds.checking': 'Checking…',
  'embeds.check.offline':
    'Checking this question needs a connection (questions taken from a quiz are graded on the server). When you are back online, click Retry.',
  'embeds.check.failed': 'Could not check this question. {message}',
  'embeds.uncheckableUpfront':
    'This question cannot be checked right now, so it cannot be answered yet.',
  'embeds.uncheckable':
    'This question cannot be checked right now: the quiz may have just been switched to exam only, or you can no longer view it. Reload the page to update.',
  'embeds.previewRefBody':
    'The preview does not load questions from the quiz. Open the lesson in the reader to see and try them.',

  // Khối hỏng (chỉ người soạn thấy)
  'embeds.problem.title': 'This :::quiz block cannot be shown',
  'embeds.problem.hint': 'Only authors see this box; learners see nothing here.',
  'embeds.problem.missing':
    'Question {ref} was not found in quiz “{item}”. The quiz must be in the same space and not in the trash; learners only see questions from published quizzes.',

  // Câu của quiz chỉ cho thi (chỉ người soạn thấy câu và khung nhắc này)
  'embeds.learnerHidden.title': 'Learners do not see this question',
  'embeds.learnerHidden':
    'Question {ref} belongs to quiz “{item}”, which is exam only (practice off), so learners do not see it in the lesson; only authors do. Turn on practice for the quiz, or write the question directly in the lesson.',

  // Trợ giúp (/help#cau-hoi-trong-bai)
  'embeds.help.title': 'Questions in lessons',
  'embeds.help.intro':
    'A lesson can include quiz questions right in the text so readers can check themselves, no sign-in needed. Questions written in the lesson are graded on the device; questions taken from a quiz are graded on the server, so they need a connection.',
  'embeds.help.ref':
    'Take questions from a quiz in the same space: one line :::quiz item="quiz-slug" ref="p1/12, p1/13" (section/number keys, up to 50 questions per block).',
  'embeds.help.inline':
    'Write a question directly in the lesson: a :::quiz line, then one JSON question like a question in a quiz file (stem, options, answer, explanation…), then a ::: line. Import with AI using the “Chuyển tài liệu thành bài học” (convert material into a lesson) template and turn on “Câu hỏi kiểm tra cuối mỗi mục” (check questions at the end of each section), and Claude writes these blocks for you.',
  'embeds.help.answer':
    'The answer and explanation appear only after you answer; “Try again” lets you retry. Questions taken from a quiz: the server sends the answer only after you answer. Questions written in the lesson: the answer is part of the lesson text, so anyone who can view the lesson can read it.',
  'embeds.help.noAttempts':
    'Answering questions in a lesson does not save an attempt and does not count toward progress or spaced review. To have it recorded, take the quiz on the quiz page.',
  'embeds.help.hidden':
    'Learners do not see questions from draft quizzes, quizzes in the trash, quizzes in another space or exam-only quizzes (practice off); authors see an error box so they can fix it.',
  'embeds.help.version':
    'Lessons that use :::quiz need “version: 2” in the front matter. Older versions of the site (before this feature) show :::quiz blocks as plain text, including the answers of inline questions.',
} satisfies EnPart<typeof vi>;
