import type { SearchHit, SearchKind } from '../../api/search';
import { normalizeForSearch } from '../../lib/text';

// Trạng thái trang /search nằm trên URL: ?q=&type=&space= (bộ lọc trên URL, 11-conventions).

/** Giá trị `type` trên URL. 'other' = pdf + html + link. */
export const SEARCH_TYPES = ['all', 'space', 'lesson', 'quiz', 'question', 'other'] as const;
export type SearchType = (typeof SEARCH_TYPES)[number];

export function parseSearchType(value: string | null): SearchType {
  return (SEARCH_TYPES as readonly string[]).includes(value ?? '') ? (value as SearchType) : 'all';
}

const OTHER_KINDS: readonly SearchKind[] = ['pdf', 'html', 'link'];

/** Bộ kind gửi cho search_content; null = mọi loại. */
export function kindsForType(type: SearchType): readonly SearchKind[] | null {
  if (type === 'all') return null;
  if (type === 'other') return OTHER_KINDS;
  return [type];
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** `space` trên URL: chỉ nhận uuid (chuỗi khác bỏ qua, không gửi lên server cho lỗi 22P02). */
export function parseSpaceParam(value: string | null): string | null {
  const v = (value ?? '').trim().toLowerCase();
  return UUID_RE.test(v) ? v : null;
}

/** Nhóm hiển thị của một kind (theo thứ tự này trên trang). */
export const SEARCH_GROUPS = ['space', 'lesson', 'quiz', 'question', 'other'] as const;
export type SearchGroup = (typeof SEARCH_GROUPS)[number];

export function groupOf(kind: SearchKind): SearchGroup {
  return kind === 'pdf' || kind === 'html' || kind === 'link' ? 'other' : kind;
}

/** Gom hit theo nhóm, giữ thứ tự rank trong từng nhóm; bỏ nhóm rỗng. */
export function groupHits(hits: readonly SearchHit[]): { group: SearchGroup; hits: SearchHit[] }[] {
  const by = new Map<SearchGroup, SearchHit[]>();
  for (const h of hits) {
    const g = groupOf(h.kind);
    const list = by.get(g);
    if (list) list.push(h);
    else by.set(g, [h]);
  }
  return SEARCH_GROUPS.flatMap((group) => {
    const list = by.get(group);
    return list ? [{ group, hits: list }] : [];
  });
}

/** Từ dùng để tô sáng: bỏ từ có dấu trừ phía trước (loại trừ), bỏ toán tử "or", bỏ dấu ngoặc kép. */
export function queryTerms(q: string): string[] {
  const out: string[] = [];
  for (const token of normalizeForSearch(q).split(' ')) {
    if (token === '' || token.startsWith('-') || token === 'or') continue;
    for (const part of token.split(/[^\p{L}\p{N}]+/u)) {
      if (part.length > 0 && !out.includes(part)) out.push(part);
    }
  }
  // Từ dài trước: "triet" không nuốt mất chỗ của "triet hoc" khi tô từng từ.
  return out.sort((a, b) => b.length - a.length);
}
