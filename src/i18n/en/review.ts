import type { review as vi } from '../vi/review';
import type { EnPart } from './types';

export const review = {
  'review.setup.title': 'Due for review',
  'review.setup.body':
    '{n|# question is|# questions are} due on your spaced review schedule. Review on time and the next review moves further out.',
  'review.setup.start': 'Review due questions ({n})',
  'review.setup.capped': 'Each session has up to {max|# question|# questions}, most overdue first.',
  'review.setup.empty': 'Nothing left to review in this quiz today.',
  'review.setup.loading': 'Loading due questions…',
  'review.setup.failed': 'Could not load due questions.',
  'review.setup.retry': 'Try again',
  'review.setup.howItWorks': 'How spaced review works',

  'review.nextLabel': 'Next review:',
  'review.result.dueNow': '{n|# question|# questions} still due for review',

  'review.me.title': 'Due today',
  'review.me.body': 'Questions due on your spaced review schedule, most overdue first.',
  'review.me.count': '{n|# question|# questions}',
  'review.me.open': 'Review now',
  'review.me.openLabel': 'Review due questions: {title}',
  'review.me.empty': 'No questions are due for review today.',
  'review.me.failed': 'Could not load your review list.',
  'review.me.retry': 'Try again',
  'review.me.total': '{n|# question|# questions} in {quizzes|# quiz|# quizzes} in total',
  'review.me.partial': '(showing the {shown|# most overdue quiz|# most overdue quizzes})',

  'help.review.title': 'Spaced review',
  'help.review.intro':
    'When you are signed in, every question you answer is scheduled for review. Wrong answers come back soon, right answers come back at growing intervals, so you review just before you would forget.',
  'help.review.wrong':
    'Wrong answer: review again in about 10 minutes, and that question’s schedule starts over.',
  'help.review.right':
    'Right answer when due: next review in 1 day, then 6 days, then further out (interval × ease factor, e.g. 15, 38 days…). Questions you often get wrong have a lower ease factor, so they come back more often.',
  'help.review.early':
    'A right answer before the due date does not push the schedule out: review as much as you like; the schedule only advances when you remember after the full interval.',
  'help.review.where':
    'The Progress page (/me) has a “Due today” card listing quizzes with due questions. On a quiz’s setup screen, the “Review due questions” button starts a session with only those questions (up to 200 per session). The result screen shows your next review.',
  'help.review.guest':
    'Guests (not signed in) have no review schedule; wrong answers are still saved in the browser as before. A wrong answer moved from the browser to your account counts as one wrong attempt if that question was never wrong in your account (questions already wrong keep their schedule).',
  'help.review.reset':
    '“Clear wrong answers” does not change the review schedule; “Delete progress” for a quiz also deletes that quiz’s review schedule. Leaving a question blank does not count as a review.',
  'help.review.shortText':
    'Short-answer questions are graded ignoring case, diacritics and extra spaces, so “ha noi” matches “Hà Nội”.',
} satisfies EnPart<typeof vi>;
