import { useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import type { QuizQuestion } from '../features/quiz/types';
import { formatQuizRefs, type QuizRef } from '../formats/quizBlocks';
import { queryKeys } from './keys';
import { callRpc } from './untyped';

// Câu hỏi `:::quiz item=… ref=…` của bài học (P6-16, 020_embeds, D-46). RPC trả kèm đáp án như
// get_quiz (D-07): ẩn tới khi trả lời là việc của giao diện. Không có RPC chấm, không ghi lượt làm.

const optionSchema = z.object({ id: z.string(), md: z.string() });

const refSchema = z.object({ item: z.string(), section: z.string(), number: z.number() });

const foundSchema = z.object({
  ref: refSchema,
  id: z.string(),
  type: z.enum(['single', 'multiple', 'true_false', 'short_text']),
  stem_md: z.string(),
  options: z.array(optionSchema),
  lock_options: z.boolean(),
  answer: z.union([z.string(), z.array(z.string())]),
  explanation_md: z.string().nullable(),
  section_title: z.string(),
  number: z.number(),
});

const missingSchema = z.object({ ref: refSchema, missing: z.literal(true) });

const resultSchema = z.array(z.union([missingSchema, foundSchema]));

export type EmbeddedRef = z.infer<typeof refSchema>;

export type EmbeddedQuestion =
  | { ref: EmbeddedRef; missing: true }
  | { ref: EmbeddedRef; missing: false; sectionTitle: string; question: QuizQuestion };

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
      question: {
        id: row.id,
        section_id: '',
        number: row.number,
        type: row.type,
        stem_md: row.stem_md,
        options: row.options,
        answer: row.answer,
        explanation_md: row.explanation_md,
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
