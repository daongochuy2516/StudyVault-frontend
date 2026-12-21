import { useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { ApiError, fromPostgrest } from './errors';
import { queryKeys } from './keys';
import { listEditableSpaces } from './spaces';
import { untypedDb } from './untyped';

// Nhật ký thao tác (017_audit, D-43). Đọc thẳng bảng audit_logs: RLS cho admin thấy hết, biên tập
// viên thấy dòng của không gian mình sửa được. Phân trang keyset theo (created_at, id) giảm dần.
// Bảng chưa có trong database.types.ts: client không kiểu, mọi dòng đi qua zod.

export const AUDIT_PAGE_SIZE = 50;

export const AUDIT_ACTIONS = [
  'insert',
  'update',
  'delete',
  'trash',
  'restore',
  'publish',
  'unpublish',
  'password_change',
  'bulk_insert',
  'bulk_update',
  'bulk_delete',
  'undo',
] as const;
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

/** Bảng có trigger nhật ký (khớp 017_audit). */
export const AUDIT_ENTITIES = [
  'spaces',
  'items',
  'quizzes',
  'quiz_sections',
  'questions',
  'lessons',
  'links',
  'item_files',
  'assets',
  'space_members',
  'space_secrets',
  'import_runs',
  'invite_codes',
  'profiles',
  'site_settings',
  'prompt_overrides',
] as const;
export type AuditEntity = (typeof AUDIT_ENTITIES)[number];

/** Bảng chỉ admin thấy (dòng nhật ký không gắn không gian): ẩn khỏi bộ lọc của tab không gian. */
export const ADMIN_ONLY_ENTITIES: readonly AuditEntity[] = [
  'invite_codes',
  'profiles',
  'site_settings',
  'prompt_overrides',
];

export function isAuditAction(v: unknown): v is AuditAction {
  return typeof v === 'string' && (AUDIT_ACTIONS as readonly string[]).includes(v);
}

export function isAuditEntity(v: unknown): v is AuditEntity {
  return typeof v === 'string' && (AUDIT_ENTITIES as readonly string[]).includes(v);
}

export interface AuditFilters {
  entity: AuditEntity | null;
  action: AuditAction | null;
  actor: string | null;
  space: string | null;
  /** Ngày bắt đầu (YYYY-MM-DD, giờ máy người xem), tính cả ngày đó. */
  from: string | null;
  /** Ngày kết thúc (YYYY-MM-DD, giờ máy người xem), tính cả ngày đó. */
  to: string | null;
}

export const EMPTY_AUDIT_FILTERS: AuditFilters = {
  entity: null,
  action: null,
  actor: null,
  space: null,
  from: null,
  to: null,
};

const auditRowSchema = z.object({
  // bigint: PostgREST trả số (hoặc chuỗi khi vượt Number.MAX_SAFE_INTEGER). Giữ dạng chuỗi.
  id: z.union([z.number(), z.string()]).transform((v) => String(v)),
  created_at: z.string(),
  actor_id: z.string().nullable(),
  actor_name: z.string().nullable(),
  actor_role: z.string(),
  action: z.string(),
  entity: z.string(),
  entity_id: z.string().nullable(),
  entity_label: z.string().nullable(),
  space_id: z.string().nullable(),
  item_id: z.string().nullable(),
  diff: z.record(z.string(), z.unknown()).catch({}),
});

export type AuditRow = z.infer<typeof auditRowSchema>;

export interface AuditCursor {
  created_at: string;
  id: string;
}

export interface AuditPage {
  rows: AuditRow[];
  next: AuditCursor | null;
}

const COLUMNS =
  'id,created_at,actor_id,actor_name,actor_role,action,entity,entity_id,entity_label,space_id,item_id,diff';

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** "2026-12-21" → ISO của 00:00 ngày đó theo giờ máy người xem; sai dạng → null. */
export function dayStartIso(day: string | null, addDays = 0): string | null {
  if (!day || !DAY.test(day)) return null;
  const date = new Date(`${day}T00:00:00`);
  if (Number.isNaN(date.getTime())) return null;
  date.setDate(date.getDate() + addDays);
  return date.toISOString();
}

/** Giá trị trong bộ lọc or() của PostgREST: bọc nháy kép (timestamp có '.', ':', '+'). */
function quoted(v: string): string {
  return `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** Bộ lọc keyset: dòng đứng sau con trỏ theo (created_at desc, id desc). */
export function keysetFilter(c: AuditCursor): string {
  const at = quoted(c.created_at);
  const id = /^\d+$/.test(c.id) ? c.id : '0';
  return `created_at.lt.${at},and(created_at.eq.${at},id.lt.${id})`;
}

export async function listAuditLogs(
  filters: AuditFilters,
  cursor: AuditCursor | null,
  limit = AUDIT_PAGE_SIZE,
): Promise<AuditPage> {
  let q = untypedDb().from('audit_logs').select(COLUMNS);
  if (filters.entity) q = q.eq('entity', filters.entity);
  if (filters.action) q = q.eq('action', filters.action);
  if (filters.actor && UUID.test(filters.actor)) q = q.eq('actor_id', filters.actor);
  if (filters.space && UUID.test(filters.space)) q = q.eq('space_id', filters.space);
  const from = dayStartIso(filters.from);
  const to = dayStartIso(filters.to, 1);
  if (from) q = q.gte('created_at', from);
  if (to) q = q.lt('created_at', to);
  if (cursor) q = q.or(keysetFilter(cursor));
  // Lấy dư một dòng để biết còn trang sau không.
  const { data, error } = await q
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit + 1);
  if (error) throw fromPostgrest(error);
  const parsed = z.array(auditRowSchema).safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input', undefined, { cause: parsed.error });
  const rows = parsed.data.slice(0, limit);
  const last = rows[rows.length - 1];
  return {
    rows,
    next: parsed.data.length > limit && last ? { created_at: last.created_at, id: last.id } : null,
  };
}

export function useAuditLogs(filters: AuditFilters, enabled = true) {
  return useInfiniteQuery({
    queryKey: queryKeys.audit.list(filters),
    queryFn: ({ pageParam }) => listAuditLogs(filters, pageParam),
    initialPageParam: null as AuditCursor | null,
    getNextPageParam: (last) => last.next,
    enabled,
  });
}

/**
 * Không gian cho bộ lọc / nhãn của /admin/audit: gồm cả không gian trong thùng rác (nhật ký của
 * chúng vẫn còn). Tab Nhật ký của một không gian không cần nên tắt (enabled = false).
 */
export function useAuditSpaces(enabled = true) {
  return useQuery({
    queryKey: queryKeys.audit.spaces,
    queryFn: () => listEditableSpaces(true),
    enabled,
  });
}
