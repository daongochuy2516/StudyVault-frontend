import { useMutation, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import type { Choice } from '../features/quiz/engine';
import type { QuestionBase, QuizAnswer } from '../features/quiz/types';
import { formatQuizRefs, type QuizRef } from '../formats/quizBlocks';
import { ApiError } from './errors';
import { BAD_RESPONSE } from './exams';
import { queryKeys } from './keys';
import { callRpc } from './untyped';

// Câu hỏi `:::quiz item=… ref=…` của bài học (P6-16, 020_embeds, D-46) và chấm trên máy chủ
// (023_exam_grading, D-51). get_embedded_questions trả đề + phương án + ảnh đề / phương án; đáp án
// và lời giải luôn null từ 026 (bước 2, kể cả người sửa được; quiz kín: câu thành `missing` với
// người không sửa được) nên trong zod là tuỳ chọn và không bao giờ được dùng để chấm. Chấm bằng
// check_embedded_answers: không ghi lượt làm, không lưu gì.
// Câu inline (`:::quiz` + JSON trong bài) vẫn chấm trên máy: nội dung nằm sẵn trong bài.

const optionSchema = z.object({ id: z.string(), md: z.string() });
const answerSchema = z.union([z.string(), z.array(z.string())]);

const refSchema = z.object({ item: z.string(), section: z.string(), number: z.number() });

/** Dòng ảnh (bảng assets) để ký URL; server có thể gửi thêm mime / kích thước. */
const embedAssetSchema = z.object({ name: z.string(), storage_path: z.string() });

const foundSchema = z.object({
  ref: refSchema,
  id: z.string(),
  type: z.enum(['single', 'multiple', 'true_false', 'short_text']),
  stem_md: z.string(),
  options: z.array(optionSchema),
  lock_options: z.boolean(),
  answer: answerSchema.nullable().optional(),
  explanation_md: z.string().nullable().optional(),
  section_title: z.string(),
  number: z.number(),
  /** 023: chấm được bằng check_embedded_answers. Thiếu / null (server cũ) coi như được. */
  checkable: z.boolean().nullish(),
  /**
   * Quiz kín (tắt luyện tập): người học nhận `missing`, chỉ người sửa được nhận câu, kèm cờ này để
   * trình đọc báo riêng cho người soạn.
   */
  learner_hidden: z.boolean().nullish(),
  /** Ảnh đề + phương án (không có ảnh lời giải) để hiện câu trước khi chấm. */
  assets: z.array(embedAssetSchema).nullish(),
});

const missingSchema = z.object({ ref: refSchema, missing: z.literal(true) });

const resultSchema = z.array(z.union([missingSchema, foundSchema]));

export type EmbeddedRef = z.infer<typeof refSchema>;

/** Câu nhúng tham chiếu: đáp án / lời giải null khi server không gửi (chấm trên máy chủ). */
export interface EmbedQuestion extends QuestionBase {
  answer: QuizAnswer | null;
  explanation_md: string | null;
}

export type EmbedAsset = z.infer<typeof embedAssetSchema>;

export type EmbeddedQuestion =
  | { ref: EmbeddedRef; missing: true }
  | {
      ref: EmbeddedRef;
      missing: false;
      sectionTitle: string;
      checkable: boolean;
      /** Người học không thấy câu này (quiz chỉ cho thi); chỉ người sửa được nhận true. */
      learnerHidden: boolean;
      /** Ảnh đề + phương án của câu. */
      assets: EmbedAsset[];
      question: EmbedQuestion;
    };

/** Gọi get_embedded_questions; kết quả theo đúng thứ tự `refs`. */
export async function getEmbeddedQuestions(
  lessonItemId: string,
  item: string,
  refs: readonly QuizRef[],
): Promise<EmbeddedQuestion[]> {
  const data = await callRpc('get_embedded_questions', {
    p_lesson_item_id: lessonItemId,
    p_refs: refs.map((r) => ({ item, section: r.section, number: r.number })),
  });
  return resultSchema.parse(data).map((row): EmbeddedQuestion => {
    if ('missing' in row) return { ref: row.ref, missing: true };
    return {
      ref: row.ref,
      missing: false,
      sectionTitle: row.section_title,
      checkable: row.checkable ?? true,
      learnerHidden: row.learner_hidden ?? false,
      assets: row.assets ?? [],
      question: {
        id: row.id,
        section_id: '',
        number: row.number,
        type: row.type,
        stem_md: row.stem_md,
        options: row.options,
        answer: row.answer ?? null,
        explanation_md: row.explanation_md ?? null,
        lock_options: row.lock_options,
        tags: [],
        difficulty: null,
        source_ref: null,
        sort_order: 0,
        flags: [],
      },
    };
  });
}

export function useEmbeddedQuestions(
  lessonItemId: string | null,
  item: string,
  refs: readonly QuizRef[],
) {
  return useQuery({
    queryKey: queryKeys.embeds.questions(lessonItemId ?? '', `${item}:${formatQuizRefs(refs)}`),
    queryFn: () => getEmbeddedQuestions(lessonItemId ?? '', item, refs),
    enabled: lessonItemId !== null && refs.length > 0,
    staleTime: 60_000,
  });
}

// ---- Chấm trên máy chủ (check_embedded_answers, 023) ---------------------------------------------

/** Số câu tối đa mỗi lần gọi check_embedded_answers (server: exam_limits.embed_answers). */
export const EMBED_CHECK_MAX = 50;

export interface EmbedAnswer {
  q: string;
  c: Choice | null;
}

const checkRowSchema = z.union([
  z.object({
    q: z.string(),
    checkable: z.literal(true),
    ok: z.boolean(),
    answer: answerSchema,
    explanation_md: z.string().nullable(),
  }),
  z.object({ q: z.string(), checkable: z.literal(false) }),
]);

const checkResultSchema = z.object({
  results: z.array(checkRowSchema),
  assets: z.array(embedAssetSchema),
});

export type EmbedCheckRow = z.infer<typeof checkRowSchema>;
export interface EmbedCheckResult {
  results: EmbedCheckRow[];
  /** Ảnh (đề, phương án, lời giải) của các câu chấm được, để ký URL. */
  assets: EmbedAsset[];
}

/**
 * Chấm các câu nhúng tham chiếu của bài `lessonItemId` (chia lô ≤ 50). Kết quả theo thứ tự
 * `answers`. Không ghi gì phía server nên gửi lại an toàn.
 */
export async function checkEmbeddedAnswers(
  lessonItemId: string,
  answers: readonly EmbedAnswer[],
): Promise<EmbedCheckResult> {
  const results: EmbedCheckRow[] = [];
  const assets = new Map<string, EmbedAsset>();
  for (let i = 0; i < answers.length; i += EMBED_CHECK_MAX) {
    const chunk = answers.slice(i, i + EMBED_CHECK_MAX);
    const data = await callRpc('check_embedded_answers', {
      p_lesson_item_id: lessonItemId,
      p_answers: chunk.map((a) => ({ q: a.q, c: a.c })),
    });
    const parsed = checkResultSchema.safeParse(data);
    if (!parsed.success) {
      throw new ApiError(BAD_RESPONSE, undefined, { cause: parsed.error });
    }
    results.push(...parsed.data.results);
    for (const a of parsed.data.assets) if (!assets.has(a.name)) assets.set(a.name, a);
  }
  return { results, assets: [...assets.values()] };
}

/** Kết quả chấm một câu: hàng của câu đó + ảnh để ký URL. */
export interface EmbedCheckOne {
  row: EmbedCheckRow;
  assets: EmbedAsset[];
}

/**
 * Chấm một câu nhúng (bấm chọn / Kiểm tra). networkMode 'always': mất mạng thì báo lỗi ngay để
 * giao diện hiện "cần mạng" + Thử lại, thay vì treo ở trạng thái tạm dừng.
 */
export function useCheckEmbeddedAnswer(lessonItemId: string) {
  return useMutation({
    networkMode: 'always',
    mutationFn: async (answer: EmbedAnswer): Promise<EmbedCheckOne> => {
      const res = await checkEmbeddedAnswers(lessonItemId, [answer]);
      const row = res.results.find((r) => r.q === answer.q) ?? res.results[0];
      if (row === undefined) throw new ApiError(BAD_RESPONSE);
      return { row, assets: res.assets };
    },
  });
}
