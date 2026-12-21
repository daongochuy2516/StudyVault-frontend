// Hợp đồng dữ liệu quiz dùng chung giữa RPC (get_quiz / import_quiz), định dạng SVQF và engine.
// Tên trường giữ nguyên snake_case như cột Postgres để khỏi phải đổi tên qua lại.
// Đặc tả: docs/project/baseline/06-data-model.md §4, 07-content-formats.md §1.

export type QuestionType = 'single' | 'multiple' | 'true_false' | 'short_text';
export const QUESTION_TYPES: readonly QuestionType[] = [
  'single',
  'multiple',
  'true_false',
  'short_text',
];

export type QuizMode = 'practice' | 'exam';

/** Một phương án. `id` ổn định ('a'…'j') để trộn và để lưu lựa chọn. */
export interface QuizOption {
  id: string;
  md: string;
}

/**
 * Đáp án theo loại câu:
 * - single / true_false: id một phương án ('a'); true_false có đúng 2 phương án id 'a' (Đúng) và 'b' (Sai)
 * - multiple: mảng id, ≥ 1, không trùng
 * - short_text: mảng chuỗi các đáp án chấp nhận
 */
export type QuizAnswer = string | string[];

export interface QuizSettings {
  /** Chế độ người học được chọn. Mặc định cả hai. */
  modes: QuizMode[];
  /** Phút cho chế độ thi thử; null = không giới hạn. */
  defaultTimeMin: number | null;
  /** Số câu mặc định ở màn Thiết lập; null = tất cả. */
  defaultCount: number | null;
  showExplanationInExam: boolean;
}

export const DEFAULT_QUIZ_SETTINGS: QuizSettings = {
  modes: ['practice', 'exam'],
  defaultTimeMin: null,
  defaultCount: null,
  showExplanationInExam: false,
};

export interface QuizSection {
  id: string;
  key: string;
  title: string;
  description: string | null;
  sort_order: number;
}

export interface QuizQuestion {
  id: string;
  section_id: string;
  number: number;
  type: QuestionType;
  stem_md: string;
  options: QuizOption[];
  answer: QuizAnswer;
  explanation_md: string | null;
  lock_options: boolean;
  tags: string[];
  difficulty: 1 | 2 | 3 | null;
  source_ref: string | null;
  sort_order: number;
  /** Chỉ có khi người xem soạn được (admin). Người học nhận mảng rỗng. */
  flags: string[];
}

/** Kết quả RPC get_quiz(p_item_id). Câu đã sắp theo phần (sort_order) rồi theo sort_order trong phần. */
export interface QuizData {
  item_id: string;
  language: string;
  settings: QuizSettings;
  question_count: number;
  updated_at: string;
  sections: QuizSection[];
  questions: QuizQuestion[];
}

// ---- Dữ liệu gửi lên import_quiz (đã chuẩn hoá từ SVQF ở client) ----------------------

export interface ImportQuestion {
  /** null = đánh số tiếp theo trong phần. */
  number: number | null;
  type: QuestionType;
  stem_md: string;
  options: QuizOption[];
  answer: QuizAnswer;
  explanation_md: string | null;
  lock_options: boolean;
  tags: string[];
  difficulty: 1 | 2 | 3 | null;
  source_ref: string | null;
  flags: string[];
}

export interface ImportSection {
  key: string;
  title: string;
  description: string | null;
  questions: ImportQuestion[];
}

export interface ImportPayload {
  title: string | null;
  language: string;
  sections: ImportSection[];
}

export type ImportMode = 'append' | 'replace_section' | 'replace_all';

export interface ImportResult {
  inserted: number;
  updated: number;
  deleted: number;
  sections_created: number;
}
