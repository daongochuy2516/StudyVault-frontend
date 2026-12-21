import type { AdminStatus, CronJob } from '../../../api/ops';
import type { TranslationKey } from '../../../i18n/vi';
import { t } from '../../../i18n/t';
import { formatDate, formatTime } from '../../../lib/format';

// Logic thuần của trang /admin/status (P6-23, D-47): tách khỏi component để test không cần DOM.

export type Health = 'ok' | 'warn' | 'fail' | 'unknown';

/** Báo cáo sao lưu cũ hơn ngần này thì cảnh báo (cron 03:15 UTC mỗi ngày + biên 2 giờ). */
export const BACKUP_STALE_MS = 26 * 60 * 60 * 1000;
/** Ổ đĩa dùng từ ngần này % trở lên thì cảnh báo. */
export const DISK_WARN_PCT = 85;
/** Đồng hồ máy chủ lệch với máy người xem quá ngần này giây thì nhắc. */
export const CLOCK_SKEW_S = 120;

function ms(iso: string | null | undefined): number | null {
  if (!iso) return null;
  const v = Date.parse(iso);
  return Number.isNaN(v) ? null : v;
}

/** "21/12/2026 08:05" theo giờ máy người xem; chuỗi hỏng → "". */
export function formatDateTime(iso: string | null | undefined): string {
  const v = ms(iso);
  if (v === null || !iso) return '';
  return t('ops.dateTime', { date: formatDate(iso), time: formatTime(new Date(v)) });
}

export function backupHealth(updatedAt: string | null | undefined, now: number): Health {
  const v = ms(updatedAt);
  if (v === null) return 'fail';
  return now - v > BACKUP_STALE_MS ? 'warn' : 'ok';
}

export function diskHealth(pct: number | null): Health {
  if (pct === null) return 'unknown';
  return pct >= DISK_WARN_PCT ? 'warn' : 'ok';
}

/** Lệch giây giữa đồng hồ máy chủ (lúc trả lời) và máy người xem (lúc nhận). */
export function clockSkewSeconds(serverTime: string, receivedAt: number): number | null {
  const v = ms(serverTime);
  return v === null ? null : Math.round((receivedAt - v) / 1000);
}

export interface MigrationDiff {
  /** Bản web cần mà server chưa chạy. */
  missing: string[];
  /** Server đã chạy mà bản web không biết (bản web cũ hơn database: bình thường khi chưa deploy). */
  extra: string[];
}

export function migrationDiff(bundled: readonly string[] | null, applied: readonly string[]) {
  if (!bundled) return null;
  const a = new Set(applied);
  const b = new Set(bundled);
  return {
    missing: bundled.filter((id) => !a.has(id)),
    extra: applied.filter((id) => !b.has(id)),
  } satisfies MigrationDiff;
}

export function migrationHealth(diff: MigrationDiff | null): Health {
  if (!diff) return 'unknown';
  return diff.missing.length > 0 ? 'fail' : 'ok';
}

export type ViewIpState = 'ok' | 'no_ip' | 'none';

/**
 * Cờ IP của thống kê lượt xem: 'no_ip' khi lượt xem gần nhất không có header IP mới hơn lần gần
 * nhất có (proxy không chuyển header tới PostgREST).
 */
export function viewIpState(views: AdminStatus['views']): ViewIpState {
  const ip = ms(views.ip_seen_at);
  const noIp = ms(views.no_ip_at);
  if (noIp !== null && (ip === null || noIp > ip)) return 'no_ip';
  if (ip !== null) return 'ok';
  return 'none';
}

export function cronHealth(job: CronJob): Health {
  if (!job.active) return 'unknown';
  if (job.last_status === 'failed') return 'fail';
  if (job.failed_7d > 0) return 'warn';
  if (job.last_status === 'succeeded') return 'ok';
  return 'unknown';
}

const CRON_STATUS: Record<string, TranslationKey> = {
  succeeded: 'ops.cron.status.succeeded',
  failed: 'ops.cron.status.failed',
  running: 'ops.cron.status.running',
  starting: 'ops.cron.status.starting',
};

export function cronStatusLabel(job: CronJob): string {
  if (!job.active) return t('ops.cron.inactive');
  if (!job.last_status) return t('ops.cron.notRun');
  const key = CRON_STATUS[job.last_status];
  return key ? t(key) : t('ops.cron.status.other', { status: job.last_status });
}

/** Tình trạng chung của trang: lỗi nặng nhất trong các phần. */
export function worst(list: readonly Health[]): Health {
  if (list.includes('fail')) return 'fail';
  if (list.includes('warn')) return 'warn';
  if (list.every((h) => h === 'ok')) return 'ok';
  return 'unknown';
}

export const HEALTH_LABEL: Record<Health, TranslationKey> = {
  ok: 'ops.ok',
  warn: 'ops.warn',
  fail: 'ops.fail',
  unknown: 'ops.unknown',
};

export const HEALTH_TONE = {
  ok: 'success',
  warn: 'warning',
  fail: 'danger',
  unknown: 'neutral',
} as const satisfies Record<Health, 'success' | 'warning' | 'danger' | 'neutral'>;

/** Khoá đếm dòng theo thứ tự hiển thị (khớp admin_status().counts). */
export const COUNT_KEYS = [
  'profiles',
  'spaces',
  'items',
  'questions',
  'lessons',
  'item_files',
  'assets',
  'attempts',
  'question_stats',
  'annotations',
  'import_runs',
  'audit_logs',
] as const;

export function countLabelKey(key: (typeof COUNT_KEYS)[number]): TranslationKey {
  return `ops.db.count.${key}`;
}
