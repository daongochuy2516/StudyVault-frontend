import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import type { QuizMode } from '../features/quiz/types';
import type { Tables } from '../lib/database.types';
import { db } from './client';
import { ApiError, fromPostgrest } from './errors';
import { queryKeys } from './keys';
import { restoreItem, trashItem } from './trash';

export type ItemType = 'quiz' | 'lesson' | 'pdf' | 'html' | 'link';
export const ITEM_TYPES: readonly ItemType[] = ['quiz', 'lesson', 'pdf', 'html', 'link'];
export type Link = Tables<'links'>;
export type QuizMeta = Pick<Tables<'quizzes'>, 'question_count'> & {
  /**
   * `settings.modes`: trang quiz biết ngay phải xin nội dung có đáp án hay phiếu thi, khỏi tải đề hai
   * lần. null = dữ liệu lạ, chưa rõ.
   */
  modes?: QuizMode[] | null;
};
export type Item = Tables<'items'> & {
  links: Pick<Link, 'url' | 'note_md'> | null;
  /** Mục quiz: số câu (hiện ở trang không gian), chế độ. Không phải quiz / chưa có dòng quizzes → null. */
  quizzes?: QuizMeta | null;
};

const ITEM_COLUMNS = '*, links(url, note_md), quizzes(question_count, modes:settings->modes)';

type QuizMetaRow = Pick<Tables<'quizzes'>, 'question_count'> & { modes?: unknown };

type ItemRow = Tables<'items'> & {
  links: Pick<Link, 'url' | 'note_md'> | Pick<Link, 'url' | 'note_md'>[] | null;
  quizzes?: QuizMetaRow | QuizMetaRow[] | null;
};

const modesSchema = z
  .array(z.enum(['practice', 'exam']))
  .nullable()
  .catch(null);

/** Cài đặt không ghi chế độ = cả hai, giống `quiz_modes` của 023. */
function toModes(raw: unknown): QuizMode[] | null {
  const modes = modesSchema.parse(raw ?? []);
  return modes?.length === 0 ? ['practice', 'exam'] : modes;
}

/** links / quizzes là quan hệ 1-1 (item_id là khoá chính) nhưng kiểu sinh tự động ghi mảng: chuẩn hoá. */
function toItem(row: ItemRow): Item {
  const links = Array.isArray(row.links) ? (row.links[0] ?? null) : row.links;
  const meta = Array.isArray(row.quizzes) ? (row.quizzes[0] ?? null) : (row.quizzes ?? null);
  const quizzes = meta && { ...meta, modes: toModes(meta.modes) };
  return { ...row, links, quizzes };
}

/** Mục của một không gian. RLS lọc: người học chỉ thấy mục xuất bản của không gian xem được. */
export async function listSpaceItems(spaceId: string): Promise<Item[]> {
  const { data, error } = await db()
    .from('items')
    .select(ITEM_COLUMNS)
    .eq('space_id', spaceId)
    .is('deleted_at', null)
    .order('sort_order')
    .order('created_at');
  if (error) throw fromPostgrest(error);
  return (data as ItemRow[]).map(toItem);
}

export function useSpaceItems(spaceId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: queryKeys.items.bySpace(spaceId ?? ''),
    queryFn: () => listSpaceItems(spaceId!),
    enabled: Boolean(spaceId) && enabled,
  });
}

export async function getItem(id: string): Promise<Item> {
  const { data, error } = await db().from('items').select(ITEM_COLUMNS).eq('id', id).maybeSingle();
  if (error) throw fromPostgrest(error);
  if (!data) throw new ApiError('not_found');
  return toItem(data as ItemRow);
}

export function useItem(id: string, opts: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: queryKeys.items.detail(id),
    queryFn: () => getItem(id),
    enabled: opts.enabled ?? true,
  });
}

/** Nhóm theo group_label, giữ thứ tự xuất hiện đầu tiên của mỗi nhóm. */
export function groupItems<T extends { group_label: string | null }>(items: readonly T[]) {
  const groups: { label: string | null; items: T[] }[] = [];
  for (const item of items) {
    const label = item.group_label?.trim() || null;
    let g = groups.find((x) => x.label === label);
    if (!g) {
      g = { label, items: [] };
      groups.push(g);
    }
    g.items.push(item);
  }
  return groups;
}

export interface LinkItemInput {
  slug: string;
  title: string;
  summary?: string | null;
  group_label?: string | null;
  status: 'draft' | 'published';
  url: string;
  note_md?: string | null;
}

export async function saveLinkItem(spaceId: string, itemId: string | null, input: LinkItemInput) {
  const { data, error } = await db().rpc('save_link_item', {
    p_space_id: spaceId,
    p_item_id: itemId as string,
    p_data: { ...input },
  });
  if (error) throw fromPostgrest(error);
  return data;
}

export async function updateItem(
  id: string,
  patch: Partial<Pick<Tables<'items'>, 'slug' | 'title' | 'summary' | 'group_label' | 'status'>>,
) {
  const { error } = await db().from('items').update(patch).eq('id', id);
  if (error) throw fromPostgrest(error);
}

// Không có hàm xoá thẳng bảng items: 022_lockdown thu quyền DELETE của client. Xoá ở giao diện =
// chuyển vào thùng rác (`useItemMutations().remove` → trash_item); xoá vĩnh viễn = purge_item.

export async function reorderItems(spaceId: string, ids: string[]) {
  const { error } = await db().rpc('reorder_items', { p_space_id: spaceId, p_ids: ids });
  if (error) throw fromPostgrest(error);
}

export function useItemMutations(spaceId: string) {
  const qc = useQueryClient();
  const invalidate = () => {
    void qc.invalidateQueries({ queryKey: queryKeys.items.all });
    // Lưới trang chủ đếm số mục xuất bản (item_count): thêm / xoá / đổi trạng thái làm nó cũ.
    void qc.invalidateQueries({ queryKey: queryKeys.spaces.home });
  };
  return {
    saveLink: useMutation({
      mutationFn: ({ itemId, input }: { itemId: string | null; input: LinkItemInput }) =>
        saveLinkItem(spaceId, itemId, input),
      onSuccess: invalidate,
    }),
    update: useMutation({
      mutationFn: ({ id, patch }: { id: string; patch: Parameters<typeof updateItem>[1] }) =>
        updateItem(id, patch),
      onSuccess: invalidate,
    }),
    /** Chuyển mục vào thùng rác (015_trash). Trả purge_at. */
    remove: useMutation({
      mutationFn: (id: string) => trashItem(id),
      onSuccess: () => {
        invalidate();
        void qc.invalidateQueries({ queryKey: queryKeys.trash.all });
      },
    }),
    /** Hoàn tác "chuyển vào thùng rác" (giữ slug cũ). */
    restore: useMutation({
      mutationFn: (id: string) => restoreItem(id),
      onSuccess: () => {
        invalidate();
        void qc.invalidateQueries({ queryKey: queryKeys.trash.all });
      },
    }),
    reorder: useMutation({
      mutationFn: (ids: string[]) => reorderItems(spaceId, ids),
      // Cập nhật lạc quan để kéo thả không giật.
      onMutate: async (ids) => {
        const key = queryKeys.items.bySpace(spaceId);
        await qc.cancelQueries({ queryKey: key });
        const prev = qc.getQueryData<Item[]>(key);
        if (prev) {
          const byId = new Map(prev.map((i) => [i.id, i]));
          qc.setQueryData(
            key,
            ids.map((id, idx) => ({ ...byId.get(id)!, sort_order: (idx + 1) * 10 })),
          );
        }
        return { prev };
      },
      onError: (_e, _v, ctx) => {
        if (ctx?.prev) qc.setQueryData(queryKeys.items.bySpace(spaceId), ctx.prev);
      },
      onSettled: invalidate,
    }),
  };
}

export interface DraftItemInput {
  title: string;
  slug: string;
  group_label: string | null;
}

/**
 * Tạo mục nháp (quiz, bài học…) ở cuối không gian. Dòng con (quizzes, lessons) do trigger tạo cùng
 * lúc. Trả id mục. Slug trùng → ApiError('slug_taken').
 */
export async function createDraftItem(
  spaceId: string,
  type: ItemType,
  input: DraftItemInput,
): Promise<string> {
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
      type,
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
