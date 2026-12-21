import { useInfiniteQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { normalizeForSearch } from '../lib/text';
import { ApiError } from './errors';
import { queryKeys } from './keys';
import { callRpc } from './untyped';

// Tìm kiếm toàn site (019_search, D-45). RPC search_content chưa có trong database.types.ts (sinh
// lại sau khi chạy migration): gọi qua callRpc, kết quả jsonb đi qua zod.

/** Loại kết quả server trả (kind). */
export const SEARCH_KINDS = ['space', 'lesson', 'quiz', 'question', 'pdf', 'html', 'link'] as const;
export type SearchKind = (typeof SEARCH_KINDS)[number];

/** Giới hạn khớp với search_content: chữ tìm sau chuẩn hoá 2..200 ký tự, thô ≤ 1000. */
export const SEARCH_MIN_LENGTH = 2;
export const SEARCH_MAX_LENGTH = 200;
export const SEARCH_RAW_MAX_LENGTH = 1000;
/** Một trang tối đa 50 hit; offset tối đa 500 (server). */
export const SEARCH_PAGE_SIZE = 50;
export const SEARCH_MAX_OFFSET = 500;

const hitSchema = z.object({
  kind: z.enum(SEARCH_KINDS),
  space_id: z.string(),
  space_slug: z.string(),
  space_title: z.string(),
  item_id: z.string().nullable(),
  item_slug: z.string().nullable(),
  item_title: z.string().nullable(),
  item_type: z.string().nullable(),
  question_id: z.string().nullable(),
  number: z.number().int().nullable(),
  section_key: z.string().nullable(),
  heading: z.string().nullable(),
  heading_n: z.number().int().nonnegative(),
  excerpt: z.string(),
  rank: z.number(),
});

const resultSchema = z.object({
  hits: z.array(hitSchema),
  total_estimate: z.number().int().nonnegative(),
});

export type SearchHit = z.infer<typeof hitSchema>;
export type SearchResult = z.infer<typeof resultSchema>;

/**
 * Chữ tìm đã chuẩn hoá (bỏ dấu, chữ thường, gộp khoảng trắng): chỉ để kiểm độ dài và tô sáng.
 * Tương đương search_normalize của server với chữ Việt / Latin nhưng không giống hệt (client bỏ mọi
 * dấu kết hợp \p{M}, server chỉ bỏ các dải dấu đã liệt kê), nên gửi lên server là chữ thô
 * (`searchQueryText`), để server chuẩn hoá đúng như lúc dựng index.
 */
export function searchText(q: string): string {
  return normalizeForSearch(q);
}

/** Chữ gửi cho search_content: chữ thô, chỉ bỏ khoảng trắng hai đầu (server tự chuẩn hoá). */
export function searchQueryText(q: string): string {
  return q.trim();
}

export type SearchTextState = 'ok' | 'short' | 'long';

/** Chữ tìm có gửi được không (cùng giới hạn với server, tránh gọi chắc chắn lỗi). */
export function searchTextState(q: string): SearchTextState {
  if (q.length > SEARCH_RAW_MAX_LENGTH) return 'long';
  const n = Array.from(searchText(q)).length;
  if (n < SEARCH_MIN_LENGTH) return 'short';
  if (n > SEARCH_MAX_LENGTH) return 'long';
  return 'ok';
}

export interface SearchArgs {
  q: string;
  /** null = mọi loại. */
  kinds: readonly SearchKind[] | null;
  spaceId: string | null;
  limit?: number;
  offset?: number;
}

export async function searchContent({
  q,
  kinds,
  spaceId,
  limit = SEARCH_PAGE_SIZE,
  offset = 0,
}: SearchArgs): Promise<SearchResult> {
  const data = await callRpc('search_content', {
    p_q: searchQueryText(q),
    p_space_id: spaceId,
    p_types: kinds && kinds.length > 0 ? [...kinds] : null,
    p_limit: limit,
    p_offset: offset,
  });
  const parsed = resultSchema.safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input', undefined, { cause: parsed.error });
  return parsed.data;
}

/** Offset của trang kế, hoặc undefined khi hết (trang thiếu, đủ tổng, hoặc chạm giới hạn offset). */
export function nextSearchOffset(pages: readonly SearchResult[]): number | undefined {
  const last = pages[pages.length - 1];
  if (!last) return undefined;
  const loaded = pages.reduce((n, p) => n + p.hits.length, 0);
  if (last.hits.length < SEARCH_PAGE_SIZE) return undefined;
  if (loaded >= last.total_estimate) return undefined;
  if (loaded > SEARCH_MAX_OFFSET) return undefined;
  return loaded;
}

export interface SearchQueryInput {
  q: string;
  /** Giá trị `type` trên URL (khoá cache). */
  type: string;
  kinds: readonly SearchKind[] | null;
  spaceId: string | null;
}

/** Kết quả theo trang (Xem thêm). Không gọi khi chữ tìm chưa hợp lệ. */
export function useSearch({ q, type, kinds, spaceId }: SearchQueryInput) {
  const text = searchQueryText(q);
  return useInfiniteQuery({
    queryKey: queryKeys.search(text, { type, space: spaceId }),
    queryFn: ({ pageParam }) => searchContent({ q: text, kinds, spaceId, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (_last, pages) => nextSearchOffset(pages),
    enabled: searchTextState(q) === 'ok',
    // Quyền mở khoá / xuất bản đổi thì kết quả đổi: không giữ lâu.
    staleTime: 30_000,
  });
}
