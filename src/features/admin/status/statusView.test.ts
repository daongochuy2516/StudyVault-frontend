import { describe, expect, it } from 'vitest';
import type { CronJob } from '../../../api/ops';
import { parseBackupReport } from '../../../api/ops';
import {
  BACKUP_STALE_MS,
  backupHealth,
  clockSkewSeconds,
  cronHealth,
  diskHealth,
  migrationDiff,
  migrationHealth,
  viewIpState,
  worst,
} from './statusView';

const NOW = Date.parse('2026-12-21T12:00:00Z');

function job(over: Partial<CronJob> = {}): CronJob {
  return {
    name: 'studyvault-purge-trash',
    schedule: '20 4 * * *',
    active: true,
    last_status: 'succeeded',
    last_start: '2026-12-21T04:20:00Z',
    last_end: '2026-12-21T04:20:01Z',
    last_message: '1 row',
    failed_7d: 0,
    ...over,
  };
}

describe('statusView', () => {
  it('sao lưu: không có báo cáo = lỗi; cũ hơn 26 giờ = cảnh báo', () => {
    expect(backupHealth(null, NOW)).toBe('fail');
    expect(backupHealth(new Date(NOW - 3600_000).toISOString(), NOW)).toBe('ok');
    expect(backupHealth(new Date(NOW - BACKUP_STALE_MS - 1000).toISOString(), NOW)).toBe('warn');
  });

  it('ổ đĩa từ 85% cảnh báo', () => {
    expect(diskHealth(null)).toBe('unknown');
    expect(diskHealth(84)).toBe('ok');
    expect(diskHealth(85)).toBe('warn');
  });

  it('lệch đồng hồ tính bằng giây', () => {
    expect(clockSkewSeconds('2026-12-21T11:58:00Z', NOW)).toBe(120);
    expect(clockSkewSeconds('hỏng', NOW)).toBeNull();
  });

  it('migration: thiếu trên server = lỗi; server có thêm (web cũ hơn) không phải lỗi; không có danh sách = chưa rõ', () => {
    const diff = migrationDiff(
      ['001_init', '002_accounts', '021_ops_stats'],
      ['001_init', '002_accounts', '022_lockdown'],
    );
    expect(diff).toEqual({ missing: ['021_ops_stats'], extra: ['022_lockdown'] });
    expect(migrationHealth(diff)).toBe('fail');
    expect(migrationHealth(migrationDiff(['001_init'], ['001_init', '002_accounts']))).toBe('ok');
    expect(migrationDiff(null, ['001_init'])).toBeNull();
    expect(migrationHealth(null)).toBe('unknown');
  });

  it('cờ IP của lượt xem', () => {
    expect(viewIpState({ ip_seen_at: null, no_ip_at: null, today: 0 })).toBe('none');
    expect(viewIpState({ ip_seen_at: '2026-12-21T10:00:00Z', no_ip_at: null, today: 1 })).toBe(
      'ok',
    );
    expect(
      viewIpState({
        ip_seen_at: '2026-12-21T09:00:00Z',
        no_ip_at: '2026-12-21T10:00:00Z',
        today: 1,
      }),
    ).toBe('no_ip');
    expect(
      viewIpState({
        ip_seen_at: '2026-12-21T11:00:00Z',
        no_ip_at: '2026-12-21T10:00:00Z',
        today: 1,
      }),
    ).toBe('ok');
    expect(viewIpState({ ip_seen_at: null, no_ip_at: '2026-12-21T10:00:00Z', today: 1 })).toBe(
      'no_ip',
    );
  });

  it('job pg_cron', () => {
    expect(cronHealth(job())).toBe('ok');
    expect(cronHealth(job({ last_status: 'failed' }))).toBe('fail');
    expect(cronHealth(job({ failed_7d: 2 }))).toBe('warn');
    expect(cronHealth(job({ active: false }))).toBe('unknown');
    expect(cronHealth(job({ last_status: null }))).toBe('unknown');
  });

  it('worst: lỗi nặng nhất', () => {
    expect(worst(['ok', 'warn', 'fail'])).toBe('fail');
    expect(worst(['ok', 'warn'])).toBe('warn');
    expect(worst(['ok', 'ok'])).toBe('ok');
    expect(worst(['ok', 'unknown'])).toBe('unknown');
  });

  it('báo cáo backup.sh: trường lạ / thiếu không làm hỏng trang', () => {
    expect(
      parseBackupReport({ disk_used_pct: 41, containers_bad: ['supabase-auth'] }),
    ).toMatchObject({ disk_used_pct: 41, db_bytes: null, containers_bad: ['supabase-auth'] });
    expect(parseBackupReport({ disk_used_pct: 'nhiều', containers_bad: 3 })).toMatchObject({
      disk_used_pct: null,
      containers_bad: [],
    });
    expect(parseBackupReport(undefined).at).toBeNull();
  });
});
