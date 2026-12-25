// Hợp đồng dữ liệu quiz dùng chung giữa RPC (get_quiz_content / import_quiz), định dạng SVQF và engine.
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
  /**
   * Sau khi nộp bài thi: cho xem đáp án và giải thích (D-51). Server đọc lúc xem (bật lại thì lộ,
   * tắt lại thì ẩn).
   */
  showExplanationInExam: boolean;
  /**
   * Chỉ tài khoản được thi (khách bị `start_exam` từ chối, `forbidden` detail `accounts_only`).
   * Thiếu = theo chế độ, như server (`quiz_guest_allowed`): quiz không cho luyện tập (chỉ thi, đề
   * PDF) chỉ tài khoản, quiz cho luyện tập mở cho khách (`defaultExamAccountsOnly` trong policy.ts,
   * chủ dự án 2026-12-21). Ghi rõ true / false thì theo giá trị đó. Đừng tự điền false khi lưu: sẽ mở
   * quiz chỉ thi cho khách.
   */
  examAccountsOnly?: boolean;
  /**
   * Kho đáp án đầy đủ cho mọi người mở được quiz (D-66). Chỉ có nghĩa với quiz cho cả luyện tập và
   * thi thử; thiếu = tắt.
   */
  openBank?: boolean;
  /**
   * Cố định thời gian thi (D-68): mọi bài thi dùng đúng `defaultTimeMin` phút, server giữ giờ và tự
   * nộp. Chỉ có nghĩa khi `defaultTimeMin` có giá trị (`fixedTimeMin` trong setup.ts); thiếu = tắt.
   */
  timeLocked?: boolean;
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

/** Phần chung của mọi câu hỏi, có hay không có đáp án. */
export interface QuestionBase {
  id: string;
  section_id: string;
  number: number;
  type: QuestionType;
  stem_md: string;
  options: QuizOption[];
  lock_options: boolean;
  tags: string[];
  difficulty: 1 | 2 | 3 | null;
  source_ref: string | null;
  sort_order: number;
  /** Chỉ có khi người xem soạn được (admin). Người học nhận mảng rỗng. */
  flags: string[];
  /** Quiz chỉ thi chưa giao đề (D-74): chỉ id / số / phần / thẻ / độ khó là thật, còn lại để trống. */
  hidden?: boolean;
}

/** Câu có đáp án: get_quiz_content chế độ `practice` / `edit`, get_quiz cũ, bản xem trước. */
export interface QuizQuestion extends QuestionBase {
  answer: QuizAnswer;
  explanation_md: string | null;
}

/**
 * Câu của phiếu thi (đề của phiên: start_exam / get_exam_paper): server gửi `answer` và `explanation_md`
 * là null, `has_explanation` cho biết câu có lời giải (để hiện "lời giải mở sau khi nộp").
 * Sau khi nộp, `applyKey` điền đáp án từ kết quả chấm vào các câu được mở.
 */
export interface SheetQuestion extends QuestionBase {
  answer: QuizAnswer | null;
  explanation_md: string | null;
  has_explanation: boolean;
}

/**
 * Câu mà trình làm bài dùng: có đáp án (QuizQuestion) hoặc phiếu thi (SheetQuestion, đáp án null
 * cho tới khi được mở). Chỗ nào cần đáp án thì kiểm `isKeyed` trước.
 */
export type PlayerQuestion = QuestionBase & {
  answer: QuizAnswer | null;
  explanation_md: string | null;
  has_explanation?: boolean;
};

/** Quiz mà trình làm bài dùng (get_quiz_content `practice` hoặc `setup`, bản xem trước). */
export type PlayerQuiz = QuizShape<PlayerQuestion>;

/** Câu đã có đáp án (câu của QuizQuestion, hoặc câu phiếu thi đã được mở). */
export function isKeyed<Q extends { answer: QuizAnswer | null }>(
  q: Q,
): q is Q & { answer: QuizAnswer } {
  return q.answer !== null;
}

/**
 * Ảnh `asset:` mà quiz gọi tới, kèm đường dẫn R2 để ký URL (get_quiz_content `assets`). Chế độ
 * `questions` chỉ có ảnh của đề và phương án; ảnh lời giải của quiz kín mở sau khi nộp (D-52).
 */
export interface QuizAssetRef {
  name: string;
  storage_path: string;
  mime: string;
  width: number | null;
  height: number | null;
}

/** Đề thi PDF (dòng `item_files` của mục quiz, D-53). */
export interface QuizPaper {
  storage_path: string;
  original_name: string | null;
  size_bytes: number;
  page_count: number | null;
  allow_download: boolean;
}

/**
 * Hình dạng quiz dùng chung (get_quiz và get_quiz_content). Câu đã sắp theo phần (sort_order) rồi
 * theo sort_order trong phần. `answers_included`, `assets`, `paper` chỉ get_quiz_content trả.
 */
export interface QuizShape<Q extends QuestionBase = QuizQuestion> {
  item_id: string;
  language: string;
  settings: QuizSettings;
  question_count: number;
  updated_at: string;
  sections: QuizSection[];
  questions: Q[];
  /** true = câu có đáp án (practice / edit); false = phiếu thi (questions). */
  answers_included?: boolean;
  assets?: QuizAssetRef[];
  paper?: QuizPaper | null;
  /**
   * Chế độ `setup` (D-74): server giữ đề tới khi mở phiên thi. Đề của phiên điền vào bằng
   * `withExamPaper` (exam/examPaper.ts), cờ này vẫn giữ true.
   */
  paper_hidden?: boolean;
  /** Chế độ `setup`: quiz có đề PDF (đường dẫn chỉ có trong đề của phiên), và mấy trang. */
  has_paper?: boolean;
  paper_pages?: number | null;
}

/** Quiz có đáp án (get_quiz_content `edit` / `practice`). RPC cũ get_quiz không còn trả đáp án cho người học (026). */
export type QuizData = QuizShape<QuizQuestion>;

/** Kết quả get_quiz_content: luôn có `answers_included`, `assets`, `paper`. */
export type QuizContent<Q extends QuestionBase = QuizQuestion | SheetQuestion> = QuizShape<Q> & {
  answers_included: boolean;
  assets: QuizAssetRef[];
  paper: QuizPaper | null;
};

/**
 * Chế độ của get_quiz_content (D-51, D-74): `setup` = quiz chỉ thi, không có chữ nào của đề. Chế độ
 * `questions` của server chỉ còn cho bản frontend cũ.
 */
export type QuizContentMode = 'edit' | 'practice' | 'setup';

/**
 * Đáp án (và lời giải) của một câu được mở sau khi nộp bài thi: kết quả chấm (`exam_result.results`
 * khi công tắc bật) hoặc kho đáp án (`my_revealed_answers`).
 */
export interface KeyEntry {
  q: string;
  answer: QuizAnswer;
  explanation_md: string | null;
}

/** Bảng đáp án đã mở theo id câu. Object thường (lưu được vào IndexedDB). */
export type AnswerKey = Readonly<Record<string, KeyEntry>>;

/** Gộp các mục đáp án (mục sau ghi đè mục trước cùng id) thành bảng tra theo id câu. */
export function answerKeyFrom(...lists: readonly (readonly KeyEntry[])[]): AnswerKey {
  const key: Record<string, KeyEntry> = {};
  for (const list of lists) for (const e of list) key[e.q] = e;
  return key;
}

/** Câu có đáp án → câu phiếu thi (bỏ đáp án và lời giải, giữ `has_explanation`). */
export function toSheetQuestion(q: QuizQuestion | SheetQuestion): SheetQuestion {
  const has =
    'has_explanation' in q
      ? q.has_explanation || Boolean(q.explanation_md?.trim())
      : Boolean(q.explanation_md?.trim());
  return { ...q, answer: null, explanation_md: null, has_explanation: has };
}

/**
 * Quiz có đáp án → phiếu thi như server trả ở chế độ `questions` (bản xem trước của trình nhập,
 * test). Không đụng `assets` (ảnh lời giải của bản xem trước vẫn là của người soạn).
 */
export function toSheet<Q extends QuizQuestion | SheetQuestion>(
  quiz: QuizShape<Q>,
): QuizShape<SheetQuestion> {
  return { ...quiz, answers_included: false, questions: quiz.questions.map(toSheetQuestion) };
}

/**
 * Điền đáp án đã mở vào phiếu thi: câu có trong `key` nhận `answer` + `explanation_md`
 * (`has_explanation` cập nhật theo lời giải), câu khác giữ nguyên (null). Không đổi object gốc.
 */
export function applyKey<Q extends SheetQuestion>(
  quiz: QuizShape<Q>,
  key: AnswerKey,
): QuizShape<SheetQuestion> {
  return {
    ...quiz,
    questions: quiz.questions.map((q): SheetQuestion => {
      const entry = Object.hasOwn(key, q.id) ? key[q.id] : undefined;
      if (!entry) return q;
      return {
        ...q,
        answer: entry.answer,
        explanation_md: entry.explanation_md,
        has_explanation: q.has_explanation || Boolean(entry.explanation_md?.trim()),
      };
    }),
  };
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
