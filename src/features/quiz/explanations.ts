import type { Session } from './engine';
import type { QuizData } from './types';

/**
 * Có hiện giải thích ở màn xem lại không: luyện tập luôn có; thi thử theo cài đặt
 * `showExplanationInExam` của quiz (mặc định tắt: chỉ đúng / sai và đáp án đúng).
 */
export function explanationsShown(session: Pick<Session, 'config'>, quiz: QuizData): boolean {
  return session.config.mode === 'practice' || quiz.settings.showExplanationInExam;
}

/**
 * Kho đáp án bị khoá khi đang có bài thi thử dở (chưa nộp): kho lộ đáp án và giải thích.
 * Luyện tập dở thì không khoá (luyện tập vốn hiện đáp án sau mỗi câu).
 */
export function bankLocked(session: Pick<Session, 'config' | 'finishedAt'> | null): boolean {
  return session !== null && session.finishedAt === null && session.config.mode === 'exam';
}
