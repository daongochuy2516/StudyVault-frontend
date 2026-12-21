// Danh mục mẫu prompt "Nhập bằng AI": mẫu quiz (SVQF) và mẫu bài học (SVLF, Phase 4).
import { lessonConvert } from './lessonConvert';
import { lessonSolveExam } from './lessonSolveExam';
import { quizExtract } from './quizExtract';
import { quizGenerate } from './quizGenerate';
import { quizSolve } from './quizSolve';
import type { PromptTemplate, TemplateId, TemplateOutput } from './types';

export * from './types';
export {
  BATCH_END,
  BATCH_MORE,
  QUIZ_EMBED_EXAMPLE,
  SPEC_SVLF,
  SPEC_SVQF,
  SPEC_SVQF_RULES_SHORT,
} from './specs';
export { choiceText, defaultOptions, fillTemplate, resolveOptions } from './options';
export { lessonConvert, lessonSolveExam, quizExtract, quizGenerate, quizSolve };

/** Mẫu quiz (SVQF), theo thứ tự hiển thị ở bước 1 của wizard nhập quiz. */
export const QUIZ_TEMPLATES: readonly PromptTemplate[] = [quizExtract, quizGenerate, quizSolve];

/** Mẫu bài học (SVLF), nhóm riêng ở bước 1 của wizard (P4-21). */
export const LESSON_TEMPLATES: readonly PromptTemplate[] = [lessonConvert, lessonSolveExam];

/** Mọi mẫu, kể cả mẫu bài học (file hướng dẫn Claude Project, test). */
export const ALL_TEMPLATES: readonly PromptTemplate[] = [...QUIZ_TEMPLATES, ...LESSON_TEMPLATES];

/** Mẫu wizard liệt kê: cả mẫu quiz (SVQF) và mẫu bài học (SVLF, P4-21); nhóm theo `output`. */
export const TEMPLATES: readonly PromptTemplate[] = ALL_TEMPLATES;

/** Mẫu theo định dạng đầu ra. */
export function templatesFor(output: TemplateOutput): readonly PromptTemplate[] {
  return ALL_TEMPLATES.filter((t) => t.output === output);
}

/** Tra mẫu trong `TEMPLATES` (mẫu wizard nhận được, gồm cả mẫu bài học). */
export function getTemplate(id: TemplateId | (string & {})): PromptTemplate | undefined {
  return TEMPLATES.find((t) => t.id === id);
}

/** Tra mẫu trong mọi mẫu (cả SVLF). */
export function findTemplate(id: TemplateId | (string & {})): PromptTemplate | undefined {
  return ALL_TEMPLATES.find((t) => t.id === id);
}
