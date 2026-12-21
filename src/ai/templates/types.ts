// Kiểu mẫu prompt "Nhập bằng AI". Đặc tả: docs/project/baseline/08-ai-import-assistant.md §3.
// Nội dung prompt, nhãn tuỳ chọn là nội dung (tiếng Việt), không qua t().
import type { SVLF_VERSION, SVQF_VERSION } from '../../formats';

export type TemplateId =
  | 'quiz-extract'
  | 'quiz-generate'
  | 'quiz-solve'
  | 'lesson-convert'
  | 'lesson-solve-exam'
  // batch E (FT viết mẫu): bảng đáp án của đề thi PDF (SVAF), file PDF để đọc (D-53, D-54)
  | 'pdf-exam-key'
  | 'pdf-document';

interface OptionBase {
  /** Tên biến, cũng là khoá trong `render(opts)`. */
  key: string;
  label: string;
  hint?: string;
}

export interface TemplateChoice {
  value: string;
  label: string;
  /** Đoạn văn chèn vào prompt khi chọn giá trị này. */
  text: string;
}

export type TemplateOption =
  | (OptionBase & { kind: 'number'; default: number; min: number; max: number; step?: number })
  | (OptionBase & { kind: 'select'; default: string; choices: readonly TemplateChoice[] })
  | (OptionBase & { kind: 'boolean'; default: boolean })
  | (OptionBase & { kind: 'text'; default: string; maxLength: number; placeholder?: string });

export type OptionValue = string | number | boolean;
export type OptionValues = Record<string, OptionValue>;

/**
 * Định dạng đầu ra: SVQF (quiz, khối ```json), SVLF (bài học, khối ````markdown), SVAF (bảng đáp án
 * của đề thi PDF, khối ```json) hay file PDF (AI tạo file; web nhập thành mục PDF để đọc, không parse).
 */
export type TemplateOutput = 'svqf' | 'svlf' | 'svaf' | 'pdf';

export interface PromptTemplate {
  id: TemplateId;
  /** Tăng khi sửa nội dung prompt (ghi vào `quizzes.source` khi lưu). */
  version: number;
  output: TemplateOutput;
  /** Version định dạng mà prompt yêu cầu (SVQF_VERSION hoặc SVLF_VERSION, theo `output`). */
  outputVersion: typeof SVQF_VERSION | typeof SVLF_VERSION;
  title: string;
  /** Dùng khi nào. */
  description: string;
  /** Cần đính kèm gì khi gửi cho Claude. */
  attachHint: string;
  /** Khai báo form ở bước 2 của wizard. */
  options: readonly TemplateOption[];
  /**
   * Thân mẫu trong code, có chỗ trống `{{tên}}`. Admin có thể ghi đè bằng bản lưu trong DB
   * (`prompt_overrides`, xem `applyOverrides`); chỗ trống hợp lệ là khoá của `vars()`.
   */
  body: string;
  /** Giá trị cho mọi chỗ trống của thân mẫu, tính từ tuỳ chọn (giá trị lạ / thiếu → mặc định). */
  vars(opts?: Record<string, unknown>): Record<string, OptionValue>;
  /**
   * `fillTemplate(body ?? this.body, vars(opts))`. Giá trị lạ / thiếu được thay bằng mặc định (xem
   * `resolveOptions`).
   */
  render(opts?: Record<string, unknown>, body?: string): string;
  /**
   * Ví dụ đầu ra như Claude trả về (khối ```json, hoặc ````markdown với mẫu bài học, + dòng trạng thái
   * lô); test chạy parser trên nó.
   */
  example: string;
}
