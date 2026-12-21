// Danh mục mẫu prompt "Nhập bằng AI": mẫu quiz (SVQF), mẫu bài học (SVLF, Phase 4), mẫu bảng đáp án đề
// PDF (SVAF) và mẫu tạo file PDF (batch E, D-53, D-54).
import { lessonConvert } from './lessonConvert';
import { lessonSolveExam } from './lessonSolveExam';
import { pdfDocument } from './pdfDocument';
import { pdfExamKey } from './pdfExamKey';
import { quizExtract } from './quizExtract';
import { quizGenerate } from './quizGenerate';
import { quizSolve } from './quizSolve';
import type { PromptTemplate, TemplateId, TemplateOutput } from './types';

export * from './types';
export {
  BATCH_END,
  BATCH_MORE,
  IMAGE_LIST_TITLE,
  PDF_FALLBACK_LINE,
  PDF_MAX_MB,
  QUIZ_EMBED_EXAMPLE,
  SPEC_PDF,
  SPEC_SVAF,
  SPEC_SVAF_RULES_SHORT,
  SPEC_SVLF,
  SPEC_SVQF,
  SPEC_SVQF_RULES_SHORT,
} from './specs';
export { choiceText, defaultOptions, fillTemplate, resolveOptions } from './options';
export { PDF_EXAM_EXAMPLE, PDF_READING_EXAMPLE } from './pdfDocument';
export {
  lessonConvert,
  lessonSolveExam,
  pdfDocument,
  pdfExamKey,
  quizExtract,
  quizGenerate,
  quizSolve,
};

/** Mẫu quiz (SVQF), theo thứ tự hiển thị ở bước 1 của wizard nhập quiz. */
export const QUIZ_TEMPLATES: readonly PromptTemplate[] = [quizExtract, quizGenerate, quizSolve];

/** Mẫu bài học (SVLF), nhóm riêng ở bước 1 của wizard (P4-21). */
export const LESSON_TEMPLATES: readonly PromptTemplate[] = [lessonConvert, lessonSolveExam];

/** Mẫu bảng đáp án của đề PDF (SVAF): trình nhập đề PDF `/admin/import/paper` (D-53). */
export const PAPER_TEMPLATES: readonly PromptTemplate[] = [pdfExamKey];

/** Mẫu tạo file PDF (AI xuất file, nhập thành mục PDF, không parse; trang onboarding, D-54). */
export const PDF_TEMPLATES: readonly PromptTemplate[] = [pdfDocument];

/** Mọi mẫu (file hướng dẫn cho AI, Skill, trang ghi đè mẫu, test). */
export const ALL_TEMPLATES: readonly PromptTemplate[] = [
  ...QUIZ_TEMPLATES,
  ...LESSON_TEMPLATES,
  ...PAPER_TEMPLATES,
  ...PDF_TEMPLATES,
];

/**
 * Mẫu wizard "Nhập bằng AI" liệt kê: mẫu quiz (SVQF) và mẫu bài học (SVLF, P4-21); nhóm theo `output`.
 * Không có mẫu SVAF / PDF: hai mẫu đó có luồng riêng (trình nhập đề PDF, trang onboarding).
 */
export const WIZARD_TEMPLATES: readonly PromptTemplate[] = [...QUIZ_TEMPLATES, ...LESSON_TEMPLATES];

/** Tên cũ của WIZARD_TEMPLATES. */
export const TEMPLATES: readonly PromptTemplate[] = WIZARD_TEMPLATES;

/** Mẫu theo định dạng đầu ra. */
export function templatesFor(output: TemplateOutput): readonly PromptTemplate[] {
  return ALL_TEMPLATES.filter((t) => t.output === output);
}

/** Tra mẫu trong `TEMPLATES` (mẫu wizard nhận được, gồm cả mẫu bài học). */
export function getTemplate(id: TemplateId | (string & {})): PromptTemplate | undefined {
  return TEMPLATES.find((t) => t.id === id);
}

/** Tra mẫu trong mọi mẫu (cả SVLF, SVAF, PDF). */
export function findTemplate(id: TemplateId | (string & {})): PromptTemplate | undefined {
  return ALL_TEMPLATES.find((t) => t.id === id);
}
