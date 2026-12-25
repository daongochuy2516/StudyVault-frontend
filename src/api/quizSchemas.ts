import { z } from 'zod';
import type { QuizContent, QuizQuestion, SheetQuestion } from '../features/quiz/types';
import { ApiError } from './errors';

// Hình dạng nội dung quiz server trả, dùng chung cho get_quiz_content (quizzes.ts) và đề của phiên thi
// (start_exam / get_exam_paper, exams.ts). Kiểu: src/features/quiz/types.ts.

export const settingsSchema = z.object({
  modes: z.array(z.enum(['practice', 'exam'])).min(1),
  defaultTimeMin: z.number().int().nullable(),
  defaultCount: z.number().int().nullable(),
  showExplanationInExam: z.boolean(),
  // 023: get_quiz_content luôn gửi giá trị đã suy ra; get_quiz cũ / save_quiz_settings (007) có thể
  // không gửi. Thiếu thì để undefined (không đoán false): quizPolicy suy theo chế độ như server
  // (quiz_guest_allowed).
  examAccountsOnly: z.boolean().optional(),
  // 028: thiếu = tắt.
  openBank: z.boolean().optional(),
  // 030: thiếu = tắt (người học tự chọn thời gian).
  timeLocked: z.boolean().optional(),
});

const sectionSchema = z.object({
  id: z.string(),
  key: z.string(),
  title: z.string(),
  description: z.string().nullable(),
  sort_order: z.number(),
});

const difficultySchema = z.union([z.literal(1), z.literal(2), z.literal(3)]).nullable();

const questionSchema = z.object({
  id: z.string(),
  section_id: z.string(),
  number: z.number().int(),
  type: z.enum(['single', 'multiple', 'true_false', 'short_text']),
  stem_md: z.string(),
  options: z.array(z.object({ id: z.string(), md: z.string() })),
  answer: z.union([z.string(), z.array(z.string())]),
  explanation_md: z.string().nullable(),
  lock_options: z.boolean(),
  tags: z.array(z.string()),
  difficulty: difficultySchema,
  source_ref: z.string().nullable(),
  sort_order: z.number(),
  flags: z.array(z.string()),
});

export const quizSchema = z.object({
  item_id: z.string(),
  language: z.string(),
  settings: settingsSchema,
  question_count: z.number().int(),
  updated_at: z.string(),
  sections: z.array(sectionSchema),
  questions: z.array(questionSchema),
});

// ---- get_quiz_content (023_exam_grading, D-51) -------------------------------------------

/** Câu không kèm đáp án: server gửi answer / explanation_md null + has_explanation. */
const contentQuestionSchema = questionSchema.extend({
  answer: z.union([z.string(), z.array(z.string())]).nullable(),
  explanation_md: z.string().nullable(),
  has_explanation: z.boolean().optional(),
});

export const quizAssetRefSchema = z.object({
  name: z.string(),
  storage_path: z.string(),
  mime: z.string(),
  width: z.number().int().nullable().optional().default(null),
  height: z.number().int().nullable().optional().default(null),
});

export const quizPaperSchema = z.object({
  storage_path: z.string(),
  original_name: z.string().nullable().optional().default(null),
  size_bytes: z.number(),
  page_count: z.number().int().nullable().optional().default(null),
  allow_download: z.boolean(),
});

export const quizContentSchema = quizSchema.extend({
  questions: z.array(contentQuestionSchema),
  answers_included: z.boolean(),
  assets: z.array(quizAssetRefSchema),
  paper: quizPaperSchema.nullable(),
});
export type RawContent = z.infer<typeof quizContentSchema>;

/** Bản có đáp án (practice / edit): mọi câu phải có đáp án, không thì coi là dữ liệu hỏng. */
export function toKeyedContent(raw: RawContent): QuizContent<QuizQuestion> {
  const questions = raw.questions.map(({ has_explanation: _h, answer, ...q }): QuizQuestion => {
    if (answer === null) throw new ApiError('invalid_input', undefined, { detail: 'answer' });
    return { ...q, answer };
  });
  return { ...raw, answers_included: true, questions };
}

/** Phiếu thi (đề của phiên): giữ nguyên dữ liệu server gửi, thêm has_explanation nếu thiếu. */
export function toSheetContent(raw: RawContent): QuizContent<SheetQuestion> {
  const questions = raw.questions.map((q): SheetQuestion => ({
    ...q,
    has_explanation: q.has_explanation ?? Boolean(q.explanation_md?.trim()),
  }));
  return { ...raw, questions };
}

// ---- Chế độ `setup` (035, D-74): quiz chỉ thi chưa giao đề -------------------------------------

export const quizSetupSchema = z.object({
  item_id: z.string(),
  language: z.string(),
  settings: settingsSchema,
  question_count: z.number().int(),
  updated_at: z.string(),
  sections: z.array(sectionSchema.omit({ description: true })),
  questions: z.array(
    z.object({
      id: z.string(),
      section_id: z.string(),
      number: z.number().int(),
      tags: z.array(z.string()),
      difficulty: difficultySchema,
      sort_order: z.number(),
    }),
  ),
  has_paper: z.boolean(),
  paper_pages: z.number().int().nullable(),
});
export type RawSetup = z.infer<typeof quizSetupSchema>;

/** Dữ liệu màn Thiết lập → quiz mà mọi câu là chỗ trống (`hidden`), chờ đề của phiên thi. */
export function toSetupContent(raw: RawSetup): QuizContent<SheetQuestion> {
  return {
    ...raw,
    paper_hidden: true,
    answers_included: false,
    assets: [],
    paper: null,
    sections: raw.sections.map((s) => ({ ...s, description: null })),
    questions: raw.questions.map((q): SheetQuestion => ({
      ...q,
      hidden: true,
      type: 'single',
      stem_md: '',
      options: [],
      answer: null,
      explanation_md: null,
      has_explanation: false,
      lock_options: false,
      source_ref: null,
      flags: [],
    })),
  };
}
