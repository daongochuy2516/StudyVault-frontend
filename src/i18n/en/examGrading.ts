import type { examGrading as vi } from '../vi/examGrading';
import type { EnPart } from './types';

export const examGrading = {
  // Bảng lỗi (src/api/errors.ts: forbidden + detail, mã mới của 023)
  'examGrading.error.practiceNotAllowed':
    'This quiz is exam-only and has no practice mode. Reload the page to take the exam.',
  'examGrading.error.examNotAllowed': 'This quiz is practice-only and has no exam mode.',
  'examGrading.error.examServerOnly':
    'Exams for this quiz are graded on the server. Reload the page and submit again.',
  'examGrading.error.accountsOnly': 'Only signed-in accounts can take this exam.',
  'examGrading.error.secretQuiz':
    'This quiz is exam-only: only people who can edit it can export its answers.',
  'examGrading.error.duplicateDisabled':
    'This space does not allow duplication. A space manager can turn on “Allow duplicating” in the Access tab.',
  'examGrading.error.expired':
    'This exam was started more than 7 days ago and can no longer be submitted.',
  'examGrading.error.notSubmitted':
    'This exam has not been submitted yet, so there is nothing to review.',
  'examGrading.error.noQuestions':
    'The question list of this exam is invalid or no longer in the quiz. Start a new exam.',
  'examGrading.error.tooManySaves':
    'This exam has been saved too many times and cannot be saved again.',
  // Giới hạn số lần nộp (rate_limited, detail = số giây phải chờ)
  'examGrading.rateLimitedIn': 'Too many submissions. Try again in {seconds|# second|# seconds}.',
  // Grading state (result screen of server-graded exams, FA)
  'examGrading.grading.title': 'Grading your exam',
  'examGrading.grading.body': 'Your answers are being sent to the server for grading.',
  'examGrading.grading.progress': 'Sending your answers: {sent} / {total} questions.',
  'examGrading.grading.answered':
    'Answered {answered} / {total} questions. Your answers stay on this device until you get a score.',
  'examGrading.waiting.title': 'Waiting for a connection',
  'examGrading.waiting.body':
    'Could not reach the server. Your answers are saved on this device and will be graded once you are back online (reopening the page works too).',
  'examGrading.waiting.retry': 'Try again now',
  // Guests (not signed in): 10 exam sessions per network per 24 hours; results kept 12 hours
  'examGrading.guestLimit':
    'Guests can take only 10 exams per day. Sign in to continue, or try again in about {wait}.',
  'examGrading.wait.hours': '{n|# hour|# hours}',
  'examGrading.wait.minutes': '{n|# minute|# minutes}',
  'examGrading.guestRetention':
    'Guest results are kept for 12 hours only. Sign in to keep them longer.',
  'examGrading.limited.title': 'Please wait a moment',
  'examGrading.failed.title': 'This exam could not be graded',
  'examGrading.failed.unknown': 'The server rejected this exam.',
  'examGrading.failed.discard': 'Discard this exam',
  'examGrading.failed.retry': 'Try grading again',
  'examGrading.gradedNotice': 'Your submitted exam has been graded.',
  'examGrading.pendingBlocksStart':
    'Your submitted exam has not been graded yet. Wait for it or discard it before starting a new one.',
  'examGrading.startRateLimited': 'You started too many exams. Try again in {seconds} seconds.',
  // Result / review / answer bank depending on showExplanationInExam
  'examGrading.fixed.time': '{n} min, fixed',
  'examGrading.fixed.hint':
    'The clock runs on the server, even if you leave the page or lose your connection. The exam is submitted automatically when time runs out.',
  'examGrading.fixed.needOnline':
    'This quiz has a fixed time limit, so you need a connection to start. Check your connection and try again.',
  'examGrading.fixed.startLost':
    'No reply from the server, and the clock may already be running. Press start again as soon as you are back online to enter the exam.',
  'examGrading.fixed.offlineStart':
    'This quiz now has a fixed time limit, and this exam was started without a connection, so the server cannot grade it.',
  'examGrading.fixed.gone':
    'This exam is no longer on the server (guest exams are kept for 12 hours only). Discard it and start a new one.',
  'examGrading.fixed.blocksStart':
    'You have an unsubmitted exam and its clock is still running. Submit it before starting a new one.',
  'examGrading.fixed.resumeNote': 'The clock is still running.',
  'examGrading.fixed.exitBody':
    'Your answers are kept, but the clock keeps running. When time runs out, the exam is submitted with the answers you gave.',
  'examGrading.fixed.unsaved':
    'Your latest answers are not saved on the server yet. Keep going, the page will retry; you need a connection before time runs out for them to count.',
  'examGrading.fixed.autoHint':
    'The server submitted the exam when time ran out and graded the answers saved by then.',
  'examGrading.paper.setupHint':
    'Questions appear only after you press start. You need a connection to start and to submit.',
  'examGrading.paper.needOnline':
    'You are offline, so the questions cannot be loaded. Press start once you are back online. The clock has not started.',
  'examGrading.paper.startLost':
    'The questions did not arrive, but the clock may already be running. Press start again as soon as you are online: you return to this same exam without using another attempt.',
  'examGrading.paper.loadFailed':
    'Your answers are still here. The questions will load once you are back online.',
  'examGrading.paper.goneTitle': 'The questions of this exam are no longer available',
  'examGrading.paper.goneReview':
    'This exam is no longer on the server, so you cannot review each question. Your score is still on the result screen.',
  'examGrading.paper.back': 'Go back',
  'examGrading.result.late': 'Late',
  'examGrading.result.lateHint': 'Submitted more than 2 minutes after time ran out: still graded.',
  'examGrading.result.unverified': 'Taken offline',
  'examGrading.result.unverifiedHint':
    'This exam started without a connection, so the time spent was reported by this device.',
  'examGrading.result.scoreOnly':
    'The author has not opened the answers after submitting: you only see your score and your choices.',
  'examGrading.review.choicesOnly':
    'The author has not opened the answers after submitting: these are your choices, without right / wrong per question.',
  'examGrading.bank.revealsNote':
    'Only answers of questions that appeared in an exam you submitted are shown. Others open after you submit an exam containing them.',
  'examGrading.bank.questionsNote':
    'The author has not opened the answers: the bank only has the questions.',
  'examGrading.bank.answerLocked':
    'The answer opens after you submit an exam containing this question.',
  'examGrading.setup.serverHint': 'Graded on the server, needs a connection when you submit.',
  'examGrading.setup.accountsOnly':
    'Only signed-in accounts can take this exam. Sign in to take it.',
  'examGrading.setup.pendingTitle': 'Your submitted exam is waiting to be graded',
  'examGrading.setup.pendingBody':
    'Your answers stay on this device until they are graded. Check the grading status before starting a new exam.',
  'examGrading.setup.failedTitle': 'Your submitted exam could not be graded',
  'examGrading.setup.failedBody': 'Open it to see why, try grading again, or discard it.',
  'examGrading.setup.gradedTitle': 'Your submitted exam has been graded',
  'examGrading.setup.gradedBody': 'The server has finished grading the exam you just submitted.',
  'examGrading.setup.openPending': 'View status',
  'examGrading.setup.openResult': 'View result',
  'examGrading.history.title': 'Submitted exams',
  'examGrading.history.meTitle': 'My submitted exams',
  'examGrading.history.open': 'Submitted exams ({n})',
  'examGrading.history.submittedAt': 'Submitted at {time}, {date}',
  'examGrading.history.counts': '{wrong} wrong · {blank} blank',
  'examGrading.history.more': 'Show {n|# more exam|# more exams}',
  'examGrading.history.partial': 'Showing only the latest {shown} of {total} exams.',
  'examGrading.history.empty': 'No submitted exams yet',
  'examGrading.history.emptyBody': 'Exams you submit while signed in will appear here.',
  'examGrading.history.signInTitle': 'Sign in to see your submitted exams',
  'examGrading.history.signInBody':
    'Submitted exams are saved to your account, so you can reopen them on any device.',
  'examGrading.history.lockedBody':
    'Submit the exam in progress before reviewing earlier exams of this quiz.',
  'examGrading.history.goneTitle': 'This exam could not be found',
  'examGrading.history.goneBody':
    'It was deleted, belongs to another account, or you can no longer view this quiz.',
  'examGrading.history.removed':
    '{n|# question was|# questions were} removed from the quiz and cannot be shown here.',
  'examGrading.history.changed':
    'The answer to {n|# question|# questions} was changed after you submitted. Your score and the correct / wrong marks follow the answers at that time.',
} satisfies EnPart<typeof vi>;
