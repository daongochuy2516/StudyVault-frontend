import type { progress as vi } from '../vi/progress';
import type { EnPart, SameAsVi } from './types';

export const progress = {
  'progress.sync.saving': 'Saving to your account…',
  'progress.sync.saved': 'Saved to your account',
  'progress.sync.error': 'Not saved yet, will retry when you are back online',
  'progress.sync.rejected':
    'Could not save this attempt to your account (attempt too large or you can no longer view the quiz)',
  'progress.summaryFailed': 'Could not load the wrong answers and flags saved to your account.',
  'progress.summaryRetry': 'Try again',
  'progress.flag.failed': 'Could not save the flag',

  // P5-05 Gộp dữ liệu khách khi đăng nhập
  'progress.merge.title': 'Move wrong answers to your account?',
  'progress.merge.body':
    'This browser has {n|# wrong answer|# wrong answers} saved from quizzes you took while signed out. Move them to your account to review them on any device?',
  'progress.merge.confirm': 'Move to account',
  'progress.merge.later': 'Later',
  'progress.merge.done': 'Moved {n|# wrong answer|# wrong answers} to your account.',
  'progress.merge.kept':
    'Kept {n|# wrong answer|# wrong answers} in this browser: your account cannot open the quiz they belong to yet.',
  'progress.merge.failed': 'Could not move them yet. Try again later.',

  // P5-06 Hộp thoại dữ liệu của tài khoản (trang quiz)
  'progress.data.description':
    'Saved to your account and synced across devices. Admins can see your attempt history.',
  'progress.data.deleteQuiz': 'Delete progress for this quiz',
  'progress.data.deleteQuizTitle': 'Delete progress for this quiz?',
  'progress.data.deleteQuizBody':
    'This deletes every attempt, wrong answer and flag for this quiz on all devices. This cannot be undone.',
  'progress.data.deleted': 'Progress for this quiz deleted.',
  'progress.data.openMe': 'See all progress',
  'progress.data.prefsHeading': 'Options on this device',
  'progress.data.prefsBody':
    'Options on the Setup screen and unfinished attempts are saved only in this browser.',
  'progress.data.dangerHeading': 'Delete progress',
  'progress.data.failed': 'Could not delete. Try again later.',

  // P5-07 Trang /me
  'progress.me.title': 'My progress',
  'progress.me.subtitle': 'Attempts, wrong answers and lessons in progress, synced across devices.',
  'progress.nav': 'My progress',
  'nav.progress': 'Progress',
  'progress.loadFailed': 'Could not load progress',
  'progress.quizzes.title': 'Quizzes taken',
  'progress.quizzes.empty': 'You have not taken any quizzes yet',
  'progress.quizzes.emptyBody': 'Take a quiz while signed in and your results will show up here.',
  'progress.quizzes.emptyOther': 'No quizzes taken yet',
  'progress.quiz.last': 'Last {pct}%',
  'progress.quiz.best': 'Best {pct}%',
  'progress.quiz.attempts': '{n|# attempt|# attempts}',
  'progress.quiz.noFinished': 'No submitted attempts',
  'progress.quiz.wrongRemaining': '{n|# wrong answer|# wrong answers} left',
  'progress.quiz.noWrong': 'No wrong answers left',
  'progress.quiz.open': 'Open quiz',
  'progress.quiz.retryWrong': 'Retry wrong answers',
  'progress.quiz.flagged': '{n|# flagged question|# flagged questions}',
  'progress.quiz.lastAt': 'Last activity',
  'progress.quiz.deleteOne': 'Delete progress for {title}',
  'progress.quiz.deleteOneTitle': 'Delete progress for “{title}”?',
  'progress.lessons.title': 'Lessons in progress',
  'progress.lessons.empty': 'No lessons in progress',
  'progress.lessons.doneCount': 'Finished {n|# lesson|# lessons}',
  'progress.lesson.read': '{pct}% read',
  'progress.lesson.done': 'Finished',
  'progress.lesson.open': 'Continue reading',
  'progress.delete.all': 'Delete my data',
  'progress.delete.allTitle': 'Delete all progress?',
  'progress.delete.allBody':
    'This deletes all your attempts, wrong answers, flags and reading positions on all devices. This cannot be undone.',
  'progress.delete.done': 'Progress data deleted.',
  'progress.delete.heading': 'My data',
  'progress.delete.hint':
    'Deletes all your attempts, wrong answers, flags and reading positions. Deleting your account also erases all progress.',

  // P5-10c Quyền riêng tư
  'progress.privacy':
    'Admins can see your attempt history (scores, wrong answers, reading progress).',
  'progress.privacyMore': 'Learn more',

  // P5-09 Tiến độ trên trang không gian
  'progress.space.best': 'Best {pct}%',
  'progress.space.wrong': '{n} wrong',
  'progress.space.seen': 'Answered {done} of {total|# question|# questions}',
  'progress.space.read': '{pct}% read',
  'progress.space.done': 'Done',

  // P5-10 Thống kê cho admin
  'progress.stats.attempts': 'Attempts',
  'progress.stats.users': 'Learners',
  'progress.stats.avg': 'Average score',
  'progress.stats.avgShort': 'Avg score',
  'progress.stats.none': 'No one has taken this quiz yet',
  'progress.stats.noneBody': 'Stats appear once someone signs in and takes the quiz.',
  'progress.stats.topWrong': 'Most missed questions',
  'progress.stats.topWrongEmpty': 'No question has been answered wrong yet',
  'progress.stats.wrongCell': '{wrong}/{seen} wrong',
  'progress.stats.stillWrong': '{n|# person|# people} still wrong',
  'progress.stats.question': 'Question {n}',
  'progress.stats.takers': 'Who took it',
  'progress.stats.takersMore': 'Show more ({n} left)',
  'progress.stats.takersEmpty': 'No one has taken this quiz yet',
  'progress.stats.takersAdminOnly':
    'Only admins can see the list of individual learners (learner privacy).',
  'progress.stats.examFlags':
    'Server-graded exams: {late|# submission|# submissions} past the time limit, {unverified|# attempt|# attempts} taken offline (time not verified). They are still graded and counted in these stats.',
  'progress.stats.col.question': 'Question',
  'progress.stats.col.section': 'Section',
  'progress.stats.col.stem': 'Question text',
  'progress.stats.col.wrongCount': 'Times wrong',
  'progress.stats.col.stillWrong': 'Still wrong',
  'progress.stats.col.name': 'Learner',
  'progress.stats.col.attempts': 'Attempts',
  'progress.stats.col.last': 'Last',
  'progress.stats.col.best': 'Best',
  'progress.stats.col.wrong': 'Wrong answers left',
  'progress.stats.col.lastAt': 'Last activity',
  'progress.stats.dash': '–',
} satisfies EnPart<typeof vi>;

export const identical: SameAsVi<typeof vi> = ['progress.stats.dash'];
