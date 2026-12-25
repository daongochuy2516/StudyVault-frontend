import type { PastExam } from '../../../api/exams';

/** Danh sách bài đã nộp của quiz đang mở (link tương đối). */
export const HISTORY_SEARCH = '?view=history';

export function pastExamHref(
  exam: Pick<PastExam, 'space_slug' | 'item_slug' | 'session_id'>,
): string {
  return `/s/${exam.space_slug}/${exam.item_slug}${HISTORY_SEARCH}&exam=${encodeURIComponent(exam.session_id)}`;
}
