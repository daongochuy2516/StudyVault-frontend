import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { ApiError } from './errors';
import { invokeFunction } from './functions';
import { queryKeys } from './keys';
import { callRpc } from './untyped';

// Trang tình trạng hệ thống /admin/status (021_ops_stats, P6-23, D-47). admin_status() chỉ admin;
// health của Edge Function files / admin-users cũng chỉ admin. RPC chưa có trong
// database.types.ts: gọi qua callRpc, mọi kết quả đi qua zod.

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input', undefined, { cause: parsed.error });
  return parsed.data;
}

/** bigint của Postgres trong jsonb là số; phòng khi là chuỗi. */
const num = z.union([
  z.number(),
  z
    .string()
    .regex(/^-?\d+(\.\d+)?$/)
    .transform(Number),
]);

const tableSchema = z.object({
  schema: z.string(),
  name: z.string(),
  bytes: num,
  rows_estimate: num.nullable(),
});

const cronJobSchema = z.object({
  name: z.string().nullable(),
  schedule: z.string(),
  active: z.boolean(),
  last_status: z.string().nullable(),
  last_start: z.string().nullable(),
  last_end: z.string().nullable(),
  last_message: z.string().nullable(),
  failed_7d: z.number(),
});

const opsEntrySchema = z.object({
  value: z.record(z.string(), z.unknown()),
  updated_at: z.string(),
});

const adminStatusSchema = z.object({
  server_time: z.string(),
  pg_version: z.string(),
  db_size: num,
  tables: z.array(tableSchema),
  counts: z.record(z.string(), num),
  migrations: z.array(z.object({ id: z.string(), applied_at: z.string() })),
  cron: z.array(cronJobSchema).nullable(),
  ops: z.record(z.string(), opsEntrySchema),
  storage: z.object({ item_files_bytes: num, assets_bytes: num }),
  gc_queue: z.object({ len: num, stuck: num, oldest: z.string().nullable() }),
  views: z.object({
    ip_seen_at: z.string().nullable(),
    no_ip_at: z.string().nullable(),
    today: num,
  }),
});

export type AdminStatus = z.infer<typeof adminStatusSchema>;
export type CronJob = z.infer<typeof cronJobSchema>;
export type OpsEntry = z.infer<typeof opsEntrySchema>;

export async function getAdminStatus(): Promise<AdminStatus> {
  return parse(adminStatusSchema, await callRpc('admin_status', {}));
}

export function useAdminStatus() {
  return useQuery({ queryKey: queryKeys.ops.status, queryFn: getAdminStatus, staleTime: 30_000 });
}

/** Ghi của backup.sh (supabase/selfhost/backup.sh) trong ops_status 'backup'. Trường nào thiếu = null. */
const backupSchema = z.object({
  at: z.string().nullable().catch(null),
  db_file: z.string().nullable().catch(null),
  db_bytes: z.number().nullable().catch(null),
  storage_bytes: z.number().nullable().catch(null),
  disk_used_pct: z.number().nullable().catch(null),
  disk_free_bytes: z.number().nullable().catch(null),
  disk_total_bytes: z.number().nullable().catch(null),
  containers_total: z.number().nullable().catch(null),
  containers_up: z.number().nullable().catch(null),
  containers_bad: z.array(z.string()).catch([]),
});

export type BackupReport = z.infer<typeof backupSchema>;

export function parseBackupReport(value: unknown): BackupReport {
  const parsed = backupSchema.safeParse(value ?? {});
  return parsed.success
    ? parsed.data
    : {
        at: null,
        db_file: null,
        db_bytes: null,
        storage_bytes: null,
        disk_used_pct: null,
        disk_free_bytes: null,
        disk_total_bytes: null,
        containers_total: null,
        containers_up: null,
        containers_bad: [],
      };
}

// Sao lưu lên R2 (027_backup_requests, P6-34, D-59) -----------------------------------------
// Admin bấm → request_backup() tạo yêu cầu; cron trên VPS nhận trong khoảng 1 phút, gói + mã hoá
// rồi đẩy lên studyvault/backups/. Đang có yêu cầu mở thì RPC trả lại chính nó.

export const BACKUP_STATUSES = ['pending', 'running', 'done', 'failed'] as const;
export type BackupStatus = (typeof BACKUP_STATUSES)[number];

const backupRequestSchema = z.object({
  id: num,
  requested_at: z.string(),
  requested_by_name: z.string().nullable(),
  status: z.enum(BACKUP_STATUSES),
  started_at: z.string().nullable(),
  finished_at: z.string().nullable(),
  object_key: z.string().nullable(),
  size_bytes: num.nullable(),
  error: z.string().nullable(),
});

export type BackupRequest = z.infer<typeof backupRequestSchema>;

export function isBackupOpen(b: Pick<BackupRequest, 'status'>): boolean {
  return b.status === 'pending' || b.status === 'running';
}

export async function listBackups(limit = 5): Promise<BackupRequest[]> {
  return parse(z.array(backupRequestSchema), await callRpc('list_backups', { p_limit: limit }));
}

export async function requestBackup(): Promise<BackupRequest> {
  return parse(backupRequestSchema, await callRpc('request_backup', {}));
}

/** Danh sách lần sao lưu; còn yêu cầu chờ / đang chạy thì hỏi lại mỗi 5 giây. */
export function useBackups() {
  return useQuery({
    queryKey: queryKeys.ops.backups,
    queryFn: () => listBackups(5),
    refetchInterval: (query) => (query.state.data?.some(isBackupOpen) ? 5000 : false),
  });
}

export function useRequestBackup() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: requestBackup,
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.ops.backups }),
  });
}

// Khôi phục từ R2 (Edge Function `restore`, 029_restore_requests, D-67) -----------------------
// Chỉ admin có email trong STUDYVAULT_RESTORE_ADMINS (.env trên VPS). Mọi bước qua Edge Function;
// restore-r2.sh trên VPS tráo database, web ngừng vài chục giây.

const restoreRequestSchema = z.object({
  id: num,
  object_key: z.string(),
  status: z.enum(['pending', 'running', 'done', 'failed']),
  requested_at: z.string(),
  finished_at: z.string().nullable(),
  safety_backup: z.string().nullable(),
  error: z.string().nullable(),
});
export type RestoreRequest = z.infer<typeof restoreRequestSchema>;

const restoreStatusSchema = z.object({
  configured: z.boolean(),
  trusted: z.boolean(),
  email: z.string().optional(),
  requests: z.array(restoreRequestSchema),
});
export type RestoreStatus = z.infer<typeof restoreStatusSchema>;

const restoreBackupsSchema = z.object({
  backups: z.array(z.object({ key: z.string(), size: z.number() })),
});
export type RestoreBackup = z.infer<typeof restoreBackupsSchema>['backups'][number];

const restoreCodeSchema = z.object({ id: num, expires_at: z.string() });

/** Thời điểm chụp (UTC) ghi trong tên bản sao lưu, dạng ISO; tên lạ → null. */
export function backupKeyTime(key: string): string | null {
  const m = /-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})\.tar\.enc$/.exec(key);
  return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}Z` : null;
}

/** `poll`: vừa xác nhận khôi phục, hỏi lại mỗi 5 giây kể cả khi API đang ngừng. */
export function useRestoreStatus(poll: boolean) {
  return useQuery({
    queryKey: queryKeys.ops.restore,
    queryFn: async () =>
      parse(restoreStatusSchema, await invokeFunction('restore', { action: 'status' })),
    retry: false,
    refetchInterval: (query) =>
      poll || query.state.data?.requests.some(isRestoreOpen) ? 5000 : false,
  });
}

export function isRestoreOpen(r: Pick<RestoreRequest, 'status'>): boolean {
  return r.status === 'pending' || r.status === 'running';
}

export function useRestoreBackups(enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.ops.restoreBackups,
    queryFn: async () =>
      parse(restoreBackupsSchema, await invokeFunction('restore', { action: 'list' })).backups,
    enabled,
    staleTime: 0,
  });
}

export function useSendRestoreCode() {
  return useMutation({
    mutationFn: async (key: string) =>
      parse(restoreCodeSchema, await invokeFunction('restore', { action: 'send-code', key })),
  });
}

export function useConfirmRestore() {
  return useMutation({
    mutationFn: (v: { id: number; code: string }) =>
      invokeFunction<unknown>('restore', { action: 'confirm', ...v }),
  });
}

// Edge Function ---------------------------------------------------------------------------

export const HEALTH_FUNCTIONS = ['files', 'admin-users'] as const;
export type HealthFunction = (typeof HEALTH_FUNCTIONS)[number];

const healthSchema = z.object({
  ok: z.boolean(),
  latencyMs: z.number().optional(),
  error: z.string().optional(),
  status: z.number().optional(),
  smtp: z.boolean().optional(),
});

export type FunctionHealth = z.infer<typeof healthSchema> & { roundTripMs: number };

export async function getFunctionHealth(name: HealthFunction): Promise<FunctionHealth> {
  const started = performance.now();
  const data = await invokeFunction<unknown>(name, { action: 'health' });
  const roundTripMs = Math.round(performance.now() - started);
  return { ...parse(healthSchema, data), roundTripMs };
}

export function useFunctionHealth(name: HealthFunction) {
  return useQuery({
    queryKey: queryKeys.ops.health(name),
    queryFn: () => getFunctionHealth(name),
    staleTime: 30_000,
    retry: false,
  });
}
