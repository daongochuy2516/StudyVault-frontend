import type { TranslationKey } from '../../../i18n/vi';
import type { BadgeTone } from '../../../components/ui';
import type { AdminUser, Role } from '../../../api/adminUsers';
import { normalizeForSearch } from '../../../lib/text';

/** "ABCDEFGHIJKL" → "ABCD-EFGH-IJKL": dễ đọc / đọc lại cho người khác hơn. */
export function groupCode(code: string): string {
  return code.match(/.{1,4}/g)?.join('-') ?? code;
}

export const ROLE_LABEL: Record<Role, TranslationKey> = {
  member: 'people.role.member',
  editor: 'people.role.editor',
  admin: 'people.role.admin',
};

export const ROLE_TONE: Record<Role, BadgeTone> = {
  member: 'neutral',
  editor: 'accent',
  admin: 'warning',
};

/** Cột role trong invite_codes là text: chuẩn hoá về Role, lạ thì coi là member. */
export function toRole(value: string): Role {
  return value === 'admin' || value === 'editor' ? value : 'member';
}

/** Hạn mã mời: số ngày kể từ `now`, 'none' = không hạn. */
export type ExpiryChoice = '1' | '7' | '14' | '30' | 'none';

export function expiresAtFrom(choice: ExpiryChoice, now: Date = new Date()): string | null {
  if (choice === 'none') return null;
  return new Date(now.getTime() + Number(choice) * 86_400_000).toISOString();
}

/** Các giá trị TTL cho phép chọn; Postgres trả interval dạng '1 day' / '30 days'. */
export const TTL_VALUES = ['1 day', '7 days', '30 days', '90 days', '365 days'] as const;
export type TtlValue = (typeof TTL_VALUES)[number];

/** Chuẩn hoá chuỗi interval từ Postgres ('1 year', '30 days', '720:00:00'…) về một TtlValue nếu khớp. */
export function normalizeTtl(raw: string): string {
  const s = raw.trim().toLowerCase();
  if (s === '1 year' || s === '1 years') return '365 days';
  const m = /^(\d+) days?$/.exec(s);
  if (m) {
    const n = Number(m[1]);
    return n === 1 ? '1 day' : `${n} days`;
  }
  return raw;
}

export const TTL_LABEL: Record<TtlValue, TranslationKey> = {
  '1 day': 'people.settings.ttl.d1',
  '7 days': 'people.settings.ttl.d7',
  '30 days': 'people.settings.ttl.d30',
  '90 days': 'people.settings.ttl.d90',
  '365 days': 'people.settings.ttl.d365',
};

export function isTtlValue(v: string): v is TtlValue {
  return (TTL_VALUES as readonly string[]).includes(v);
}

export const EXPIRY_LABEL: Record<ExpiryChoice, TranslationKey> = {
  '1': 'people.inviteForm.expiry.1',
  '7': 'people.inviteForm.expiry.7',
  '14': 'people.inviteForm.expiry.14',
  '30': 'people.inviteForm.expiry.30',
  none: 'people.inviteForm.expiry.none',
};

export const EXPIRY_CHOICES: readonly ExpiryChoice[] = ['1', '7', '14', '30', 'none'];

/** Lọc theo tên / email, không phân biệt dấu và hoa thường; sắp theo tên kiểu tiếng Việt. */
export function filterUsers(users: readonly AdminUser[], q: string): AdminUser[] {
  const needle = normalizeForSearch(q);
  const sorted = [...users].sort((a, b) => a.display_name.localeCompare(b.display_name, 'vi'));
  if (!needle) return sorted;
  return sorted.filter((u) =>
    normalizeForSearch(`${u.display_name} ${u.email ?? ''}`).includes(needle),
  );
}

/** "5" → 5; rỗng, số lẻ, ngoài 1–1000 → null. */
export function parseMaxUses(raw: string): number | null {
  if (!/^\d{1,4}$/.test(raw.trim())) return null;
  const n = Number(raw.trim());
  return n >= 1 && n <= 1000 ? n : null;
}
