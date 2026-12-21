import { useMutation, useQueryClient } from '@tanstack/react-query';
import { db } from './client';
import { fromPostgrest } from './errors';
import { queryKeys } from './keys';

// Mục loại quiz: tạo (dòng quizzes do trigger items_create_quiz tạo cùng lúc, 007_quizzes.sql)
// Số câu đọc kèm danh sách mục (items.ts ITEM_COLUMNS nhúng quizzes(question_count)).

export interface QuizItemInput {
  title: string;
  slug: string;
  group_label: string | null;
}

/** Tạo mục quiz nháp ở cuối không gian. Trả id mục. Slug trùng → ApiError('slug_taken'). */
export async function createQuizItem(spaceId: string, input: QuizItemInput): Promise<string> {
  const { data: last, error: lastError } = await db()
    .from('items')
    .select('sort_order')
    .eq('space_id', spaceId)
    .order('sort_order', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (lastError) throw fromPostgrest(lastError);
  const { data, error } = await db()
    .from('items')
    .insert({
      space_id: spaceId,
      type: 'quiz',
      title: input.title,
      slug: input.slug,
      group_label: input.group_label,
      status: 'draft',
      sort_order: (last?.sort_order ?? 0) + 10,
    })
    .select('id')
    .single();
  if (error) throw fromPostgrest(error);
  return data.id;
}

export function useCreateQuizItem(spaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: QuizItemInput) => createQuizItem(spaceId, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.items.all });
      void qc.invalidateQueries({ queryKey: queryKeys.spaces.home });
    },
  });
}
