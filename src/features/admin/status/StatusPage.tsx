import { useIsFetching, useQueryClient } from '@tanstack/react-query';
import { ExternalLink, RotateCw } from 'lucide-react';
import type { ReactNode } from 'react';
import { build, migrations as bundledMigrations } from 'virtual:sv-migrations';
import {
  parseBackupReport,
  useAdminStatus,
  useFunctionHealth,
  type AdminStatus,
  type HealthFunction,
} from '../../../api/ops';
import { errorMessage } from '../../../api/errors';
import { queryKeys } from '../../../api/keys';
import { Badge, Button, LoadError, PageSkeleton, ScrollArea } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { env } from '../../../lib/env';
import { formatBytes, formatCount, formatRelative } from '../../../lib/format';
import { PageHeader } from '../people/PageHeader';
import { R2BackupSection } from './R2BackupSection';
import { R2RestoreSection } from './R2RestoreSection';
import {
  backupHealth,
  clockSkewSeconds,
  CLOCK_SKEW_S,
  COUNT_KEYS,
  countLabelKey,
  cronHealth,
  cronStatusLabel,
  diskHealth,
  formatDateTime,
  HEALTH_LABEL,
  HEALTH_TONE,
  migrationDiff,
  migrationHealth,
  viewIpState,
  type Health,
} from './statusView';

/** /admin/status (P6-23, D-47): tình trạng hệ thống, chỉ admin (route + admin_status()). */
export default function StatusPage() {
  const qc = useQueryClient();
  const status = useAdminStatus();
  const fetching = useIsFetching({ queryKey: queryKeys.ops.all }) > 0;
  const refresh = () => void qc.invalidateQueries({ queryKey: queryKeys.ops.all });

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('ops.title')}
        subtitle={t('ops.intro')}
        action={
          <Button
            variant="secondary"
            onClick={refresh}
            loading={fetching}
            icon={<RotateCw className="size-4" aria-hidden="true" />}
          >
            {t('ops.refresh')}
          </Button>
        }
      />
      {status.isPending ? (
        <PageSkeleton variant="detail" />
      ) : status.isError ? (
        <LoadError
          message={errorMessage(status.error)}
          onRetry={() => void status.refetch()}
          retrying={status.isFetching}
        />
      ) : (
        <StatusBody data={status.data} receivedAt={status.dataUpdatedAt} />
      )}
    </div>
  );
}

function StatusBody({ data, receivedAt }: { data: AdminStatus; receivedAt: number }) {
  return (
    <>
      <p className="text-xs text-muted">
        {t('ops.checkedAt', { time: formatDateTime(new Date(receivedAt).toISOString()) })}
      </p>
      {/* Hai cột xếp riêng: thẻ Sao lưu cao không kéo giãn thẻ bên cạnh thành khoảng trống. */}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-4">
          <ServerCard data={data} receivedAt={receivedAt} />
          <ServicesCard />
          <MigrationsCard data={data} />
          <ViewsCard data={data} />
        </div>
        <div className="flex min-w-0 flex-col gap-4">
          <BackupCard data={data} now={receivedAt} />
          <StorageCard data={data} />
        </div>
      </div>
      <CronCard data={data} />
      <DatabaseCard data={data} />
    </>
  );
}

// Khung --------------------------------------------------------------------------------------

function Card({
  id,
  title,
  health,
  children,
}: {
  id: string;
  title: string;
  health?: Health;
  children: ReactNode;
}) {
  return (
    <section
      aria-labelledby={`ops-${id}`}
      className="flex min-w-0 flex-col gap-3 rounded-xl border border-border bg-surface p-4"
    >
      {/* Huy hiệu đứng ngay sau tên: thẻ rộng mà đẩy ra mép phải thì không rõ nói về mục nào. */}
      <div className="flex flex-wrap items-center gap-2">
        <h3 id={`ops-${id}`} className="text-base font-semibold text-text">
          {title}
        </h3>
        {health && <HealthBadge health={health} />}
      </div>
      {children}
    </section>
  );
}

function HealthBadge({ health }: { health: Health }) {
  return <Badge tone={HEALTH_TONE[health]}>{t(HEALTH_LABEL[health])}</Badge>;
}

function Rows({ children }: { children: ReactNode }) {
  return (
    <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-[auto_1fr]">{children}</dl>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-muted">{label}</dt>
      <dd className="min-w-0 break-words text-text">{children}</dd>
    </>
  );
}

function Note({ tone, children }: { tone: 'warning' | 'danger' | 'muted'; children: ReactNode }) {
  const color =
    tone === 'danger' ? 'text-danger' : tone === 'warning' ? 'text-warning' : 'text-muted';
  return <p className={`text-sm ${color}`}>{children}</p>;
}

function when(iso: string | null | undefined): string {
  return iso ? `${formatDateTime(iso)} (${formatRelative(iso)})` : t('ops.never');
}

// Các thẻ ------------------------------------------------------------------------------------

function ServerCard({ data, receivedAt }: { data: AdminStatus; receivedAt: number }) {
  const skew = clockSkewSeconds(data.server_time, receivedAt);
  const skewed = skew !== null && Math.abs(skew) > CLOCK_SKEW_S;
  return (
    <Card id="server" title={t('ops.server.title')} health={skewed ? 'warn' : 'ok'}>
      <Rows>
        <Row label={t('ops.server.time')}>{formatDateTime(data.server_time)}</Row>
        <Row label={t('ops.server.pg')}>{data.pg_version}</Row>
        <Row label={t('ops.server.build')}>
          {build.commit
            ? t('ops.server.buildValue', {
                commit: build.commit,
                when: formatDateTime(build.builtAt),
              })
            : t('ops.server.buildUnknown', { when: formatDateTime(build.builtAt) })}
        </Row>
      </Rows>
      {skewed && (
        <Note tone="warning">{t('ops.server.skew', { seconds: formatCount(Math.abs(skew)) })}</Note>
      )}
    </Card>
  );
}

function BackupCard({ data, now }: { data: AdminStatus; now: number }) {
  const entry = data.ops.backup;
  const health = backupHealth(entry?.updated_at, now);
  const report = parseBackupReport(entry?.value);
  const disk = diskHealth(report.disk_used_pct);
  const badContainers = report.containers_bad.length > 0;
  const overall: Health =
    health !== 'ok' ? health : disk === 'warn' || badContainers ? 'warn' : 'ok';
  return (
    <Card id="backup" title={t('ops.backup.title')} health={overall}>
      {!entry ? (
        <Note tone="danger">{t('ops.backup.missing')}</Note>
      ) : (
        <>
          <Rows>
            <Row label={t('ops.backup.last')}>{when(entry.updated_at)}</Row>
            {report.db_bytes !== null && (
              <Row label={t('ops.backup.dbSize')}>
                {report.db_file ? `${report.db_file} · ` : ''}
                {formatBytes(report.db_bytes)}
              </Row>
            )}
            {report.storage_bytes !== null && (
              <Row label={t('ops.backup.storageSize')}>{formatBytes(report.storage_bytes)}</Row>
            )}
            {report.disk_used_pct !== null && (
              <Row label={t('ops.backup.disk')}>
                {t('ops.backup.diskValue', {
                  pct: formatCount(report.disk_used_pct),
                  free: formatBytes(report.disk_free_bytes ?? 0),
                })}
              </Row>
            )}
            {report.containers_total !== null && (
              <Row label={t('ops.backup.containers')}>
                {t('ops.backup.containersValue', {
                  up: formatCount(report.containers_up ?? 0),
                  total: formatCount(report.containers_total),
                })}
              </Row>
            )}
          </Rows>
          {health === 'warn' && <Note tone="warning">{t('ops.backup.stale')}</Note>}
          {disk === 'warn' && (
            <Note tone="warning">
              {t('ops.backup.diskHigh', { pct: formatCount(report.disk_used_pct ?? 0) })}
            </Note>
          )}
          {badContainers && (
            <Note tone="danger">
              {t('ops.backup.containersBad', { names: report.containers_bad.join(', ') })}
            </Note>
          )}
        </>
      )}
      <R2BackupSection />
      <R2RestoreSection migrations={data.migrations} />
    </Card>
  );
}

function ServicesCard() {
  const sandbox = env.VITE_SANDBOX_ORIGIN?.replace(/\/+$/, '');
  return (
    <Card id="services" title={t('ops.services.title')}>
      <ul className="flex flex-col gap-3 text-sm">
        <FunctionRow name="files" label={t('ops.services.r2')} />
        <FunctionRow name="admin-users" label={t('ops.services.adminUsers')} />
        <li className="flex flex-col gap-1">
          <span className="font-medium text-text">{t('ops.services.sandbox')}</span>
          {sandbox ? (
            <>
              <a
                href={`${sandbox}/loader`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-11 w-fit items-center gap-1 break-all text-accent hover:underline sm:min-h-0"
              >
                {t('ops.services.sandboxOpen', { origin: sandbox })}
                <ExternalLink className="size-3.5 shrink-0" aria-hidden="true" />
              </a>
              <span className="text-xs text-muted">{t('ops.services.sandboxNote')}</span>
            </>
          ) : (
            <span className="text-muted">{t('ops.services.sandboxOff')}</span>
          )}
        </li>
      </ul>
    </Card>
  );
}

function FunctionRow({ name, label }: { name: HealthFunction; label: string }) {
  const q = useFunctionHealth(name);
  const health: Health = q.isPending ? 'unknown' : q.isError || !q.data.ok ? 'fail' : 'ok';
  let detail: string;
  if (q.isPending) detail = '…';
  else if (q.isError) detail = errorMessage(q.error);
  else if (!q.data.ok) detail = t('ops.services.error', { code: q.data.error ?? 'unknown' });
  else
    detail = t('ops.services.latency', {
      ms: formatCount(q.data.latencyMs ?? 0),
      total: formatCount(q.data.roundTripMs),
    });
  return (
    <li className="flex flex-col gap-1">
      <span className="flex flex-wrap items-center gap-2">
        <span className="font-medium text-text">{label}</span>
        <HealthBadge health={health} />
      </span>
      <span className="text-muted">{detail}</span>
      {q.data?.smtp !== undefined && (
        <span className="text-xs text-muted">
          {q.data.smtp ? t('ops.services.smtpOn') : t('ops.services.smtpOff')}
        </span>
      )}
    </li>
  );
}

function MigrationsCard({ data }: { data: AdminStatus }) {
  const applied = data.migrations.map((m) => m.id);
  const latest = data.migrations[data.migrations.length - 1];
  const diff = migrationDiff(bundledMigrations, applied);
  return (
    <Card id="migrations" title={t('ops.migrations.title')} health={migrationHealth(diff)}>
      <Rows>
        <Row label={t('ops.migrations.applied')}>
          {latest
            ? t('ops.migrations.appliedValue', {
                count: formatCount(applied.length),
                id: latest.id,
                when: formatDateTime(latest.applied_at),
              })
            : t('ops.never')}
        </Row>
        {bundledMigrations && (
          <Row label={t('ops.migrations.bundled')}>
            {t('ops.migrations.bundledValue', { count: formatCount(bundledMigrations.length) })}
          </Row>
        )}
      </Rows>
      {!diff ? (
        <Note tone="muted">{t('ops.migrations.noBundle')}</Note>
      ) : (
        <>
          {diff.missing.length > 0 && (
            <Note tone="danger">
              {t('ops.migrations.missing', { ids: diff.missing.join(', ') })}
            </Note>
          )}
          {diff.extra.length > 0 && (
            <Note tone="muted">{t('ops.migrations.extra', { ids: diff.extra.join(', ') })}</Note>
          )}
          {diff.missing.length === 0 && diff.extra.length === 0 && (
            <Note tone="muted">{t('ops.migrations.match')}</Note>
          )}
        </>
      )}
    </Card>
  );
}

function ViewsCard({ data }: { data: AdminStatus }) {
  const state = viewIpState(data.views);
  return (
    <Card
      id="views"
      title={t('ops.viewsStatus.title')}
      health={state === 'no_ip' ? 'warn' : state === 'ok' ? 'ok' : 'unknown'}
    >
      <Rows>
        <Row label={t('ops.viewsStatus.today')}>{formatCount(data.views.today)}</Row>
      </Rows>
      {state === 'no_ip' ? (
        <Note tone="warning">
          {t('ops.viewsStatus.noIp', { when: formatRelative(data.views.no_ip_at ?? '') })}
        </Note>
      ) : state === 'ok' ? (
        <Note tone="muted">
          {t('ops.viewsStatus.ipOk', { when: formatRelative(data.views.ip_seen_at ?? '') })}
        </Note>
      ) : (
        <Note tone="muted">{t('ops.viewsStatus.none')}</Note>
      )}
    </Card>
  );
}

function StorageCard({ data }: { data: AdminStatus }) {
  const stuck = data.gc_queue.stuck > 0;
  return (
    <Card id="storage" title={t('ops.storage.title')} health={stuck ? 'warn' : 'ok'}>
      <Rows>
        <Row label={t('ops.storage.itemFiles')}>{formatBytes(data.storage.item_files_bytes)}</Row>
        <Row label={t('ops.storage.assets')}>{formatBytes(data.storage.assets_bytes)}</Row>
        <Row label={t('ops.storage.gc')}>
          {t('ops.storage.gcValue', { count: formatCount(data.gc_queue.len) })}
          {data.gc_queue.oldest && (
            <span className="block text-xs text-muted">
              {t('ops.storage.gcOldest', { when: formatRelative(data.gc_queue.oldest) })}
            </span>
          )}
        </Row>
      </Rows>
      {stuck && (
        <Note tone="warning">
          {t('ops.storage.gcStuck', { count: formatCount(data.gc_queue.stuck) })}
        </Note>
      )}
    </Card>
  );
}

function CronCard({ data }: { data: AdminStatus }) {
  const jobs = data.cron;
  const health: Health = !jobs
    ? 'unknown'
    : jobs.some((j) => cronHealth(j) === 'fail')
      ? 'fail'
      : jobs.some((j) => cronHealth(j) === 'warn')
        ? 'warn'
        : 'ok';
  return (
    <Card id="cron" title={t('ops.cron.title')} health={health}>
      {!jobs ? (
        <Note tone="muted">{t('ops.cron.unavailable')}</Note>
      ) : jobs.length === 0 ? (
        <Note tone="muted">{t('ops.cron.empty')}</Note>
      ) : (
        <ScrollArea axis="x" className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="bg-surface-2 text-xs text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t('ops.cron.job')}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t('ops.cron.schedule')}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t('ops.cron.last')}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {t('ops.cron.failed7d')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {jobs.map((job, i) => (
                <tr key={job.name ?? i}>
                  <td className="px-3 py-2 break-all text-text">{job.name ?? '—'}</td>
                  <td className="px-3 py-2 font-mono text-xs text-muted">{job.schedule}</td>
                  <td className="px-3 py-2">
                    <span className="flex flex-wrap items-center gap-2">
                      <Badge tone={HEALTH_TONE[cronHealth(job)]}>{cronStatusLabel(job)}</Badge>
                      {job.last_start && (
                        <span
                          className="text-xs text-muted"
                          data-tooltip={job.last_message ?? undefined}
                        >
                          {formatRelative(job.last_start)}
                        </span>
                      )}
                    </span>
                  </td>
                  <td
                    className={
                      job.failed_7d > 0
                        ? 'px-3 py-2 text-right text-danger tabular-nums'
                        : 'px-3 py-2 text-right text-muted tabular-nums'
                    }
                  >
                    {formatCount(job.failed_7d)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      )}
    </Card>
  );
}

function DatabaseCard({ data }: { data: AdminStatus }) {
  return (
    <Card id="db" title={t('ops.db.title')}>
      <Rows>
        <Row label={t('ops.db.size')}>{formatBytes(data.db_size)}</Row>
      </Rows>
      <h4 className="text-sm font-medium text-text">{t('ops.db.counts')}</h4>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
        {COUNT_KEYS.filter((k) => data.counts[k] !== undefined).map((k) => (
          <div key={k} className="rounded-lg bg-surface-2 px-3 py-2">
            <dt className="text-xs text-muted">{t(countLabelKey(k))}</dt>
            <dd className="text-base font-semibold text-text tabular-nums">
              {formatCount(data.counts[k] ?? 0)}
            </dd>
          </div>
        ))}
      </dl>
      <h4 className="text-sm font-medium text-text">{t('ops.db.tables')}</h4>
      <ScrollArea axis="x" className="overflow-x-auto">
        <table className="w-full min-w-[24rem] text-left text-sm">
          <thead className="bg-surface-2 text-xs text-muted">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">
                {t('ops.db.table')}
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                {t('ops.db.tableSize')}
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                {t('ops.db.tableRows')}
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {data.tables.map((tb) => (
              <tr key={`${tb.schema}.${tb.name}`}>
                <td className="px-3 py-2 font-mono text-xs break-all text-text">
                  {tb.schema}.{tb.name}
                </td>
                <td className="px-3 py-2 text-right text-text tabular-nums">
                  {formatBytes(tb.bytes)}
                </td>
                <td className="px-3 py-2 text-right text-muted tabular-nums">
                  {tb.rows_estimate === null ? '—' : formatCount(tb.rows_estimate)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </ScrollArea>
    </Card>
  );
}
