import {
  type AuditAction,
  type AuditEntity,
  type AuditFilters,
  type AuditRow,
  isAuditAction,
  isAuditEntity,
} from '../../../api/audit';
import type { BadgeTone } from '../../../components/ui';
import type { TranslationKey } from '../../../i18n/vi';

// Phần thuần (không React) của trang nhật ký: bộ lọc trên URL, nhãn, đọc diff. Test ở auditView.test.ts.

/** Tham số URL của từng bộ lọc (ngoài ?tab của trang sửa không gian). */
export const FILTER_PARAMS = ['entity', 'action', 'actor', 'space', 'from', 'to'] as const;
export type FilterParam = (typeof FILTER_PARAMS)[number];

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function day(v: string | null): string | null {
  return v && DAY.test(v) ? v : null;
}

function uuid(v: string | null): string | null {
  return v && UUID.test(v) ? v.toLowerCase() : null;
}

/** Đọc bộ lọc từ URL; giá trị lạ bỏ qua. `fixedSpace` = tab của một không gian (không đọc ?space). */
export function parseFilters(params: URLSearchParams, fixedSpace?: string): AuditFilters {
  const entity = params.get('entity');
  const action = params.get('action');
  return {
    entity: isAuditEntity(entity) ? entity : null,
    action: isAuditAction(action) ? action : null,
    actor: uuid(params.get('actor')),
    space: fixedSpace ?? uuid(params.get('space')),
    from: day(params.get('from')),
    to: day(params.get('to')),
  };
}

/** URL mới khi đổi một bộ lọc (null / '' = bỏ); giữ nguyên các tham số khác (?tab…). */
export function withFilter(
  prev: URLSearchParams,
  key: FilterParam,
  value: string | null,
): URLSearchParams {
  const next = new URLSearchParams(prev);
  if (value === null || value === '') next.delete(key);
  else next.set(key, value);
  return next;
}

/** URL bỏ mọi bộ lọc, giữ tham số khác. */
export function withoutFilters(prev: URLSearchParams): URLSearchParams {
  const next = new URLSearchParams(prev);
  for (const key of FILTER_PARAMS) next.delete(key);
  return next;
}

/** Có bộ lọc nào (ngoài không gian cố định của tab)? */
export function hasFilters(f: AuditFilters, fixedSpace?: string): boolean {
  return (
    f.entity !== null ||
    f.action !== null ||
    f.actor !== null ||
    (fixedSpace === undefined && f.space !== null) ||
    f.from !== null ||
    f.to !== null
  );
}

/** Khoảng ngày ngược (từ sau đến). */
export function badRange(f: AuditFilters): boolean {
  return f.from !== null && f.to !== null && f.from > f.to;
}

export function actionLabelKey(action: string): TranslationKey | null {
  return isAuditAction(action) ? (`audit.action.${action}` as const) : null;
}

export function entityLabelKey(entity: string): TranslationKey | null {
  return isAuditEntity(entity) ? (`audit.entity.${entity}` as const) : null;
}

const ROLE_KEYS: Record<string, TranslationKey> = {
  system: 'audit.role.system',
  visitor: 'audit.role.visitor',
  anonymous: 'audit.role.anonymous',
  member: 'audit.role.member',
  editor: 'audit.role.editor',
  admin: 'audit.role.admin',
};

export function roleLabelKey(role: string): TranslationKey {
  return ROLE_KEYS[role] ?? 'audit.role.system';
}

const DANGER: readonly AuditAction[] = ['delete', 'trash', 'bulk_delete'];
const SUCCESS: readonly AuditAction[] = ['insert', 'bulk_insert', 'restore', 'publish'];
const WARNING: readonly AuditAction[] = ['password_change', 'unpublish', 'undo'];

export function actionTone(action: string): BadgeTone {
  if (!isAuditAction(action)) return 'neutral';
  if (DANGER.includes(action)) return 'danger';
  if (SUCCESS.includes(action)) return 'success';
  if (WARNING.includes(action)) return 'warning';
  return 'accent';
}

// ---- Đọc diff -------------------------------------------------------------------------------

export type DiffValue =
  | { type: 'none' }
  | { type: 'null' }
  | { type: 'text'; len: number; md5: string }
  | { type: 'boolean'; value: boolean }
  | { type: 'plain'; text: string };

export interface DiffField {
  key: string;
  before: DiffValue;
  after: DiffValue;
}

export type DiffView =
  | { kind: 'fields'; mode: 'insert' | 'delete' | 'update'; fields: DiffField[] }
  | {
      kind: 'bulk';
      n: number;
      sample: string[];
      sampleOf: 'numbers' | 'keys';
      more: boolean;
      fields: string[];
    }
  | { kind: 'password'; cleared: boolean }
  | { kind: 'undo'; mode: string | null; runAt: string | null; stats: UndoStats | null }
  | { kind: 'truncated'; bytes: number; keys: string[] }
  | { kind: 'empty' };

export interface UndoStats {
  inserted: number;
  updated: number;
  deleted: number;
}

/** Độ dài tối đa của một giá trị hiển thị (jsonb lớn như cài đặt quiz). */
export const VALUE_MAX = 300;

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function asNumber(v: unknown): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? v : null;
}

function clip(s: string): string {
  const chars = Array.from(s);
  return chars.length > VALUE_MAX ? `${chars.slice(0, VALUE_MAX).join('')}…` : s;
}

/** Một giá trị trong diff: {len, md5} của cột chữ lớn, null, boolean, còn lại hiện dạng chữ. */
export function toDiffValue(v: unknown): DiffValue {
  if (v === undefined) return { type: 'none' };
  if (v === null) return { type: 'null' };
  if (typeof v === 'boolean') return { type: 'boolean', value: v };
  if (isRecord(v)) {
    const len = asNumber(v.len);
    const keys = Object.keys(v);
    if (len !== null && typeof v.md5 === 'string' && keys.length === 2)
      return { type: 'text', len, md5: v.md5 };
  }
  if (typeof v === 'string') return { type: 'plain', text: clip(v) };
  if (typeof v === 'number') return { type: 'plain', text: String(v) };
  return { type: 'plain', text: clip(JSON.stringify(v)) };
}

function strings(v: unknown): string[] {
  if (!Array.isArray(v)) return [];
  return v
    .filter((x): x is string | number => typeof x === 'string' || typeof x === 'number')
    .map(String);
}

/** Tóm tắt diff của một dòng nhật ký thành dạng giao diện vẽ được. diff hỏng → 'empty'. */
export function describeDiff(row: Pick<AuditRow, 'action' | 'entity' | 'diff'>): DiffView {
  const d = row.diff;
  if (d.truncated === true) {
    return { kind: 'truncated', bytes: asNumber(d.bytes) ?? 0, keys: strings(d.keys) };
  }
  if (row.action === 'password_change') return { kind: 'password', cleared: d.cleared === true };
  if (row.action === 'undo') {
    const s = isRecord(d.stats) ? d.stats : null;
    const inserted = asNumber(s?.inserted);
    const updated = asNumber(s?.updated);
    const deleted = asNumber(s?.deleted);
    return {
      kind: 'undo',
      mode: typeof d.mode === 'string' ? d.mode : null,
      runAt: typeof d.run_at === 'string' ? d.run_at : null,
      stats:
        inserted !== null && updated !== null && deleted !== null
          ? { inserted, updated, deleted }
          : null,
    };
  }
  if (row.action.startsWith('bulk_')) {
    const n = asNumber(d.n);
    if (n === null) return { kind: 'empty' };
    const sampleOf = row.entity === 'questions' ? 'numbers' : 'keys';
    const sample = strings(sampleOf === 'numbers' ? d.sample_numbers : d.sample_keys);
    return {
      kind: 'bulk',
      n,
      sample,
      sampleOf,
      more: n > sample.length,
      fields: strings(d.fields),
    };
  }
  const before = isRecord(d.old) ? d.old : null;
  const after = isRecord(d.new) ? d.new : null;
  if (!before && !after) return { kind: 'empty' };
  const mode = before && after ? 'update' : after ? 'insert' : 'delete';
  const keys = [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])].sort();
  if (keys.length === 0) return { kind: 'empty' };
  return {
    kind: 'fields',
    mode,
    fields: keys.map((key) => ({
      key,
      before: toDiffValue(before ? before[key] : undefined),
      after: toDiffValue(after ? after[key] : undefined),
    })),
  };
}

/** Thực thể hiện trong bộ lọc: tab của không gian bỏ các bảng chỉ admin thấy. */
export function filterEntities(
  all: readonly AuditEntity[],
  adminOnly: readonly AuditEntity[],
  scoped: boolean,
): AuditEntity[] {
  return scoped ? all.filter((e) => !adminOnly.includes(e)) : [...all];
}
