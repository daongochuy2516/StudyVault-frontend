import type { QuizContentMode, QuizMode, QuizSettings } from './types';

/*
  Luật hiển thị của quiz theo chế độ và công tắc (D-51). Ranh giới bí mật thật nằm ở Postgres
  (get_quiz_content từ chối `practice` với quiz kín, exam_result chỉ trả đáp án khi công tắc bật);
  các hàm ở đây chỉ quyết định giao diện hiện gì cho khớp với dữ liệu server trả.
*/

/** Chế độ của quiz: cả hai (mặc định), chỉ luyện tập, chỉ thi thử. */
export type QuizKind = 'both' | 'practice' | 'exam';

export interface QuizPolicy {
  kind: QuizKind;
  /** Người xem được luyện tập (quiz cho phép, hoặc người xem sửa được quiz). */
  practice: boolean;
  /** Người xem được thi thử. */
  exam: boolean;
  /**
   * Quiz kín = không cho luyện tập (server `quiz_is_secret`, không phụ thuộc người xem): không có
   * câu sai, ôn tập, làm lại câu sai; thống kê lấy từ phiên thi.
   */
  secret: boolean;
  /** Công tắc "sau khi nộp bài thi: cho xem đáp án và giải thích" (`showExplanationInExam`). */
  reveal: boolean;
  /** Có Kho đáp án (D-73): quiz có luyện tập, hoặc người xem sửa được quiz. Quiz kín: không có. */
  bank: boolean;
  /** Kho đáp án đầy đủ cho người học: quiz chỉ luyện tập, hoặc quiz cả hai bật công tắc `openBank`. */
  openBank: boolean;
  /** Chỉ tài khoản được thi (`examAccountsOnly`; thiếu thì suy theo chế độ như server). */
  accountsOnly: boolean;
  canEdit: boolean;
  /** Chế độ get_quiz_content trang người học cần: có đáp án khi được luyện tập, không thì phiếu thi. */
  contentMode: Exclude<QuizContentMode, 'edit'>;
  /** Có danh sách câu sai / ôn tập ngắt quãng / "làm lại câu sai" (quiz không kín). */
  tracksWrong: boolean;
}

export function quizKind(settings: Pick<QuizSettings, 'modes'>): QuizKind {
  const practice = settings.modes.includes('practice');
  const exam = settings.modes.includes('exam');
  if (practice && exam) return 'both';
  return exam ? 'exam' : 'practice';
}

/** Chế độ → mảng `modes` lưu trong settings. */
export function modesOfKind(kind: QuizKind): QuizMode[] {
  if (kind === 'both') return ['practice', 'exam'];
  return [kind];
}

/**
 * Giá trị mặc định của `examAccountsOnly` (chủ dự án 2026-12-21): quiz chỉ thi và đề PDF mặc định chỉ
 * tài khoản được thi, người soạn mở cho khách được. Cũng là giá trị khi settings không ghi rõ (khớp
 * `quiz_guest_allowed` của 023).
 */
export function defaultExamAccountsOnly(modes: readonly QuizMode[]): boolean {
  return !modes.includes('practice');
}

export function quizPolicy(settings: QuizSettings, opts: { canEdit?: boolean } = {}): QuizPolicy {
  const canEdit = opts.canEdit ?? false;
  const kind = quizKind(settings);
  const secret = kind === 'exam';
  const practice = !secret || canEdit;
  return {
    kind,
    practice,
    exam: kind !== 'practice' || canEdit,
    secret,
    reveal: settings.showExplanationInExam,
    bank: practice,
    openBank: kind === 'practice' || (kind === 'both' && settings.openBank === true),
    accountsOnly: settings.examAccountsOnly ?? defaultExamAccountsOnly(settings.modes),
    canEdit,
    contentMode: practice ? 'practice' : 'questions',
    tracksWrong: !secret,
  };
}

/**
 * Kho đáp án hiện gì:
 * - `off`: không có kho (quiz chỉ thi, D-73): không nút, không màn; server cũng không trả.
 * - `full`: mọi câu kèm đáp án và lời giải (quiz chỉ luyện tập, quiz cả hai bật `openBank`,
 *   người soạn).
 * - `reveals`: đáp án chỉ của các câu đã có trong một lần nộp bài thi (công tắc bật). Chỉ là luật giao
 *   diện của quiz cả hai, không phải ranh giới bí mật (luyện tập vẫn hiện đáp án).
 * - `questions`: chỉ câu hỏi (công tắc tắt).
 * - `locked`: đang có bài thi dở (chưa nộp).
 */
export type BankMode = 'off' | 'full' | 'reveals' | 'questions' | 'locked';

export function bankMode(policy: QuizPolicy, opts: { examInProgress: boolean }): BankMode {
  if (!policy.bank) return 'off';
  if (opts.examInProgress) return 'locked';
  if (policy.canEdit || policy.openBank) return 'full';
  return policy.reveal ? 'reveals' : 'questions';
}

/**
 * Màn xem lại sau khi làm xong:
 * - `full`: đúng / sai từng câu, đáp án đúng, lời giải. Luyện tập luôn vậy; thi thử khi công tắc bật,
 *   cho MỌI câu của lần nộp, kể cả câu bỏ trống (chủ dự án 2026-12-21).
 * - `choices`: công tắc tắt: chỉ điểm và lựa chọn của mình, không đúng / sai từng câu, không đáp án.
 */
export type ReviewDetail = 'full' | 'choices';

export function reviewDetail(policy: Pick<QuizPolicy, 'reveal'>, mode: QuizMode): ReviewDetail {
  return mode === 'practice' || policy.reveal ? 'full' : 'choices';
}
