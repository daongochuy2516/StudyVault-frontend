import type { PastExam } from '../../../api/exams';

/** Danh sách bài đã nộp của quiz đang mở (link tương đối). */
export const HISTORY_SEARCH = '?view=history';

/** `fromMe`: mở từ trang /me, nút quay lại đưa về đó (trên URL nên tải lại trang vẫn đúng). */
export function pastExamHref(
  exam: Pick<PastExam, 'space_slug' | 'item_slug' | 'session_id'>,
  fromMe = false,
): string {
  return `/s/${exam.space_slug}/${exam.item_slug}${HISTORY_SEARCH}&exam=${encodeURIComponent(exam.session_id)}${fromMe ? '&from=me' : ''}`;
}

/** Đang xem một bài đã nộp mở từ trang /me. */
export function openedFromMe(params: URLSearchParams): boolean {
  return params.get('view') === 'history' && params.has('exam') && params.get('from') === 'me';
}
