// Hàm thuần dùng chung cho các trang admin không gian: nhãn, màu huy hiệu, kiểm slug, lọc.
// Tách khỏi component để test được mà không cần render.
import type { BadgeTone } from '../../../components/ui';
import type { TranslationKey } from '../../../i18n/vi';
import type { Item, ItemType } from '../../../api/items';
import type { Space, Visibility } from '../../../api/spaces';
import { normalizeForSearch } from '../../../lib/text';

export type SpaceStatus = 'draft' | 'published';

/** Khớp check của cột spaces.slug trong 003_spaces.sql. */
export const SPACE_SLUG_RE = /^[a-z0-9]+(-[a-z0-9]+)*$/;
export const SPACE_SLUG_MIN = 3;
export const SPACE_SLUG_MAX = 60;
export const SPACE_TITLE_MAX = 120;
export const SPACE_ICON_MAX = 40;
export const SPACE_DESCRIPTION_MAX = 20000;

/** Khớp check của items.slug (1–80 ký tự). */
export const ITEM_SLUG_MAX = 80;
export const ITEM_TITLE_MAX = 200;
export const ITEM_SUMMARY_MAX = 500;
export const ITEM_GROUP_MAX = 80;
export const LINK_URL_MAX = 2000;

/** Mật khẩu không gian: tối thiểu 4 (hàm SQL chặn), bcrypt chỉ dùng 72 byte đầu. */
export const SPACE_PASSWORD_MIN = 4;
export const SPACE_PASSWORD_RECOMMENDED = 8;
export const SPACE_PASSWORD_MAX_BYTES = 72;

export type SlugError = 'required' | 'tooShort' | 'tooLong' | 'pattern';

export function validateSpaceSlug(slug: string): SlugError | null {
  if (!slug) return 'required';
  if (!SPACE_SLUG_RE.test(slug)) return 'pattern';
  if (slug.length < SPACE_SLUG_MIN) return 'tooShort';
  if (slug.length > SPACE_SLUG_MAX) return 'tooLong';
  return null;
}

export function validateItemSlug(slug: string): SlugError | null {
  if (!slug) return 'required';
  if (!SPACE_SLUG_RE.test(slug)) return 'pattern';
  if (slug.length > ITEM_SLUG_MAX) return 'tooLong';
  return null;
}

export function slugErrorKey(error: SlugError): TranslationKey {
  switch (error) {
    case 'required':
      return 'admin.slug.required';
    case 'tooShort':
      return 'admin.slug.tooShort';
    case 'tooLong':
      return 'admin.slug.tooLong';
    case 'pattern':
      return 'admin.slug.pattern';
  }
}

/**
 * Bỏ khoảng trắng và viết thường scheme: check links.url ~ '^https?://' của Postgres phân biệt hoa
 * thường, 'HTTPS://x' qua được form nhưng bị DB từ chối với lỗi chung chung.
 */
export function normalizeHttpUrl(value: string): string {
  return value.trim().replace(/^https?:/i, (m) => m.toLowerCase());
}

/** Link phải là http(s) tuyệt đối (khớp check links.url) và parse được. Gọi sau normalizeHttpUrl. */
export function isValidHttpUrl(value: string): boolean {
  if (!/^https?:\/\//i.test(value) || value.length > LINK_URL_MAX) return false;
  try {
    const url = new URL(value);
    return (url.protocol === 'http:' || url.protocol === 'https:') && Boolean(url.hostname);
  } catch {
    return false;
  }
}

export function passwordBytes(value: string): number {
  return new TextEncoder().encode(value).length;
}

// ---- Nhãn và màu --------------------------------------------------------------------------

export function toVisibility(value: string): Visibility {
  return value === 'public' ||
    value === 'password' ||
    value === 'members' ||
    value === 'restricted' ||
    value === 'private'
    ? value
    : 'private';
}

export function toStatus(value: string): SpaceStatus {
  return value === 'published' ? 'published' : 'draft';
}

export function visibilityLabelKey(v: Visibility): TranslationKey {
  switch (v) {
    case 'public':
      return 'admin.visibility.public';
    case 'password':
      return 'admin.visibility.password';
    case 'members':
      return 'admin.visibility.members';
    case 'restricted':
      return 'admin.visibility.restricted';
    case 'private':
      return 'admin.visibility.private';
  }
}

export function visibilityHintKey(v: Visibility): TranslationKey {
  switch (v) {
    case 'public':
      return 'admin.visibility.publicHint';
    case 'password':
      return 'admin.visibility.passwordHint';
    case 'members':
      return 'admin.visibility.membersHint';
    // Hai mức này có thêm biên tập viên / thành viên không gian (D-36).
    case 'restricted':
      return 'members.visibility.restrictedHint';
    case 'private':
      return 'members.visibility.privateHint';
  }
}

export function visibilityTone(v: Visibility): BadgeTone {
  switch (v) {
    case 'public':
      return 'success';
    case 'password':
      return 'warning';
    case 'members':
    case 'restricted':
      return 'accent';
    case 'private':
      return 'neutral';
  }
}

export function statusLabelKey(s: SpaceStatus): TranslationKey {
  return s === 'published' ? 'admin.status.published' : 'admin.status.draft';
}

export function statusTone(s: SpaceStatus): BadgeTone {
  return s === 'published' ? 'success' : 'neutral';
}

export function itemTypeLabelKey(type: ItemType): TranslationKey {
  switch (type) {
    case 'quiz':
      return 'admin.itemType.quiz';
    case 'lesson':
      return 'admin.itemType.lesson';
    case 'pdf':
      return 'admin.itemType.pdf';
    case 'html':
      return 'admin.itemType.html';
    case 'link':
      return 'admin.itemType.link';
  }
}

export function toItemType(value: string): ItemType {
  return value === 'quiz' ||
    value === 'lesson' ||
    value === 'pdf' ||
    value === 'html' ||
    value === 'link'
    ? value
    : 'link';
}

// ---- Thời hạn mở khoá ---------------------------------------------------------------------

/** Chuỗi interval đúng như Postgres in ra (kiểu 'postgres'), để giá trị đọc về khớp lựa chọn. */
export const GRANT_TTL_OPTIONS = ['1 day', '7 days', '30 days', '90 days', '365 days'] as const;
export type GrantTtl = (typeof GRANT_TTL_OPTIONS)[number];

export function grantTtlLabelKey(ttl: GrantTtl): TranslationKey {
  switch (ttl) {
    case '1 day':
      return 'admin.ttl.1d';
    case '7 days':
      return 'admin.ttl.7d';
    case '30 days':
      return 'admin.ttl.30d';
    case '90 days':
      return 'admin.ttl.90d';
    case '365 days':
      return 'admin.ttl.365d';
  }
}

export function isGrantTtl(value: string): value is GrantTtl {
  return (GRANT_TTL_OPTIONS as readonly string[]).includes(value);
}

// ---- Lọc danh sách ------------------------------------------------------------------------

export interface SpaceFilters {
  visibility: Visibility | null;
  status: SpaceStatus | null;
  q: string;
}

export function parseSpaceFilters(params: URLSearchParams): SpaceFilters {
  const v = params.get('visibility');
  const s = params.get('status');
  return {
    visibility:
      v === 'public' || v === 'password' || v === 'members' || v === 'restricted' || v === 'private'
        ? v
        : null,
    status: s === 'draft' || s === 'published' ? s : null,
    q: params.get('q') ?? '',
  };
}

/** Lọc theo mức, trạng thái và từ khoá (không dấu, khớp tiêu đề hoặc slug). */
export function filterSpaces<T extends Pick<Space, 'title' | 'slug' | 'visibility' | 'status'>>(
  spaces: readonly T[],
  filters: SpaceFilters,
): T[] {
  const q = normalizeForSearch(filters.q);
  return spaces.filter((s) => {
    if (filters.visibility && s.visibility !== filters.visibility) return false;
    if (filters.status && toStatus(s.status) !== filters.status) return false;
    if (q && !normalizeForSearch(s.title).includes(q) && !s.slug.includes(q)) return false;
    return true;
  });
}

// ---- Mục ----------------------------------------------------------------------------------

/** Đưa phần tử ở vị trí `from` sang vị trí `to` (trả mảng mới; chỉ số ngoài khoảng → giữ nguyên). */
export function moveId(ids: readonly string[], from: number, to: number): string[] {
  const next = [...ids];
  if (from < 0 || from >= next.length || to < 0 || to >= next.length || from === to) return next;
  const [moved] = next.splice(from, 1);
  if (moved !== undefined) next.splice(to, 0, moved);
  return next;
}

/** Nhãn nhóm đã dùng trong không gian (không trùng, giữ thứ tự xuất hiện) để gợi ý. */
export function existingGroupLabels(items: readonly Pick<Item, 'group_label'>[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of items) {
    const label = item.group_label?.trim();
    if (label && !seen.has(label)) {
      seen.add(label);
      out.push(label);
    }
  }
  return out;
}
