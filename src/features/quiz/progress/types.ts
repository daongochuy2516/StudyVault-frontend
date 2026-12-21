import type { Session, Summary } from '../engine';

/** Câu vừa chấm (luyện tập, từng câu) hoặc cả lượt (nộp bài). Bỏ trống không có mặt. */
export interface GradedIds {
  correctIds: readonly string[];
  wrongIds: readonly string[];
}

/**
 * Trạng thái lưu lượt vừa nộp lên tài khoản (màn kết quả hiện một dòng nhỏ). 'error' = lỗi tạm
 * (mất mạng), lượt nằm trong hàng chờ gửi lại; 'rejected' = server từ chối hẳn (lượt quá lớn,
 * mất quyền xem quiz…), không gửi lại.
 */
export type SyncState = 'idle' | 'saving' | 'saved' | 'error' | 'rejected';

/**
 * Kho tiến độ của một quiz mà trình làm bài dùng, không biết dữ liệu nằm ở đâu:
 * - local: khách, localStorage `sv:progress:v1` (hành vi Phase 2 giữ nguyên)
 * - account: tài khoản, server (010_progress), đồng bộ mọi thiết bị
 * Cùng một bộ test hợp đồng chạy cho cả hai (progressStore.contract.ts).
 */
export interface ProgressStore {
  readonly kind: 'local' | 'account';
  /** local: luôn true; account: đã có tóm tắt từ server. */
  readonly ready: boolean;
  /** Lỗi tải tiến độ (account: my_quiz_summary); null khi ổn. */
  readonly error: unknown;
  /** Tải lại tiến độ sau lỗi; local không làm gì. */
  reload(): void;
  /** Câu sai còn lại của quiz này; nơi dùng tự lọc theo câu còn trong quiz. */
  readonly wrongIds: readonly string[];
  /** Câu đánh dấu lưu lâu dài; local luôn rỗng. */
  readonly flaggedIds: readonly string[];
  /** local false (đánh dấu của khách chỉ sống trong phiên), account true. */
  readonly supportsFlags: boolean;
  /** local luôn 'idle'. */
  readonly syncState: SyncState;
  /** Luyện tập: ghi ngay các câu vừa chấm (L22). Không chờ, không ném lỗi. */
  recordGraded(session: Session, graded: GradedIds): void;
  /**
   * Nộp bài chấm trên máy (luyện tập; bài thi của bản xem trước). Bài thi chấm trên máy chủ không
   * qua đây (tài khoản không gọi submit_attempt cho bài thi, D-51). Không chờ, không ném lỗi.
   */
  recordFinished(session: Session, summary: Summary): void;
  /**
   * Bài thi vừa được máy chủ chấm (D-51). Tài khoản: server đã ghi lượt làm, chỉ tải lại số liệu.
   * Khách: ghi câu sai chỉ khi có đúng / sai từng câu (`summary.detail`; nơi gọi bỏ chi tiết với quiz
   * kín). Không chờ, không ném lỗi.
   */
  recordExamGraded(session: Session, summary: Summary): void;
  /** Đặt cờ đánh dấu lưu lâu dài; local không làm gì. */
  setFlag(questionId: string, flagged: boolean): void;
  /** Xoá danh sách câu sai của quiz này. */
  resetWrong(): Promise<void>;
}

export const NO_IDS: readonly string[] = Object.freeze([]);
