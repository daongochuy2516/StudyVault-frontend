import type { ExamResult } from '../../../api/exams';
import { SESSION_VERSION, type Session } from '../engine';
import { gradedChoices, withGrade } from '../exam/examSession';

/**
 * Bài đã nộp trên server → phiên chỉ đọc cho màn xem lại. Server không giữ thứ tự phương án đã trộn và
 * câu đánh dấu: chỉ máy đã làm bài còn (`own`, phiên đang lưu của đúng bài này), máy khác thì theo đề gốc.
 */
export function pastExamSession(result: ExamResult, own: Session | null): Session {
  const submittedAt = Date.parse(result.submitted_at);
  const mine = own?.exam?.sessionId === result.session_id ? own : null;
  return withGrade(
    {
      version: SESSION_VERSION,
      itemId: result.quiz_id,
      seed: 0,
      config: {
        mode: 'exam',
        sectionIds: [],
        range: null,
        count: null,
        shuffleQuestions: false,
        shuffleOptions: false,
        timeLimitSec: null,
      },
      startedAt: submittedAt - (result.duration_s ?? 0) * 1000,
      questionOrder: result.results.map((r) => r.q),
      optionOrder: mine?.optionOrder ?? {},
      answers: gradedChoices(result),
      checked: {},
      skipped: [],
      flagged: mine?.flagged ?? [],
      current: 0,
      finishedAt: submittedAt,
      timedOut: false,
      exam: { status: 'graded' },
    },
    result,
  );
}
