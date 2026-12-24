import { ChevronDown, ChevronUp, History, Lock, Undo2, X } from 'lucide-react';
import { useId, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import {
  ADMIN_ONLY_ENTITIES,
  AUDIT_ACTIONS,
  AUDIT_ENTITIES,
  type AuditFilters,
  type AuditRow,
  useAuditLogs,
  useAuditSpaces,
} from '../../../api/audit';
import { errorMessage } from '../../../api/errors';
import {
  Badge,
  Button,
  EmptyState,
  Field,
  LoadError,
  PageSkeleton,
  ScrollArea,
  Select,
  TextField,
  type SelectOption,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import {
  formatBytes,
  formatCount,
  formatDate,
  formatRelative,
  formatTime,
} from '../../../lib/format';
import {
  actionLabelKey,
  actionTone,
  badRange,
  describeDiff,
  entityLabelKey,
  filterEntities,
  hasFilters,
  parseFilters,
  roleLabelKey,
  withFilter,
  withoutFilters,
  type DiffValue,
  type FilterParam,
} from './auditView';

const ALL = 'all';

function fullTime(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${formatDate(iso)} ${formatTime(d)}`;
}

function actorName(row: Pick<AuditRow, 'actor_id' | 'actor_name'>): string {
  if (row.actor_name) return row.actor_name;
  return row.actor_id ? t('audit.actor.unknown') : t('audit.actor.system');
}

function shortId(id: string | null): string {
  return id ? (id.length > 12 ? `${id.slice(0, 8)}…` : id) : '';
}

function actionText(action: string): string {
  const key = actionLabelKey(action);
  return key ? t(key) : action;
}

function entityText(entity: string): string {
  const key = entityLabelKey(entity);
  return key ? t(key) : entity;
}

// ---- Chi tiết thay đổi ----------------------------------------------------------------------

function Value({ value }: { value: DiffValue }) {
  switch (value.type) {
    case 'none':
      return <span className="text-muted">—</span>;
    case 'null':
      return <span className="text-muted">{t('audit.diff.null')}</span>;
    case 'boolean':
      return <span>{t(value.value ? 'audit.diff.yes' : 'audit.diff.no')}</span>;
    case 'text':
      return (
        <span data-tooltip={t('audit.diff.textHint')}>
          {t('audit.diff.text', { len: formatCount(value.len) })}{' '}
          <span className="font-mono text-xs text-muted">{value.md5.slice(0, 8)}</span>
        </span>
      );
    case 'plain':
      return <span className="break-words whitespace-pre-wrap">{value.text}</span>;
  }
}

function listText(items: string[], more: boolean): string {
  const list = items.join(', ');
  return more ? t('audit.diff.more', { list }) : list;
}

export function DiffPanel({ row, id }: { row: AuditRow; id: string }) {
  const view = describeDiff(row);
  let body: ReactNode;
  switch (view.kind) {
    case 'empty':
      body = <p className="text-sm text-muted">{t('audit.diff.empty')}</p>;
      break;
    case 'truncated':
      body = (
        <p className="text-sm text-text">
          {t('audit.diff.truncated', { size: formatBytes(view.bytes), keys: view.keys.join(', ') })}
        </p>
      );
      break;
    case 'password':
      body = (
        <p className="flex items-start gap-2 text-sm text-text">
          <Lock className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
          {t(
            row.entity === 'profiles'
              ? 'audit.diff.passwordAccount'
              : view.cleared
                ? 'audit.diff.passwordCleared'
                : 'audit.diff.password',
          )}
        </p>
      );
      break;
    case 'undo':
      body = (
        <div className="flex flex-col gap-1 text-sm text-text">
          <p className="flex items-start gap-2">
            <Undo2 className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
            {t('audit.diff.undo', {
              mode: view.mode ?? '—',
              time: view.runAt ? fullTime(view.runAt) : '—',
            })}
          </p>
          {view.stats && (
            <p className="text-muted">
              {t('audit.diff.undoStats', {
                inserted: formatCount(view.stats.inserted),
                updated: formatCount(view.stats.updated),
                deleted: formatCount(view.stats.deleted),
              })}
            </p>
          )}
        </div>
      );
      break;
    case 'bulk':
      body = (
        <div className="flex flex-col gap-1 text-sm text-text">
          <p>{t('audit.diff.bulk', { count: formatCount(view.n) })}</p>
          {view.sample.length > 0 && (
            <p className="text-muted">
              {t(
                view.sampleOf === 'numbers' ? 'audit.diff.sampleNumbers' : 'audit.diff.sampleKeys',
                {
                  list: listText(view.sample, view.more),
                },
              )}
            </p>
          )}
          {view.fields.length > 0 && (
            <p className="text-muted">{t('audit.diff.fields', { list: view.fields.join(', ') })}</p>
          )}
        </div>
      );
      break;
    case 'fields': {
      const update = view.mode === 'update';
      body = (
        <ScrollArea axis="x" className="overflow-x-auto">
          <table className="w-full min-w-[18rem] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs text-muted">
                <th scope="col" className="py-1.5 pr-3 font-medium">
                  {t('audit.diff.field')}
                </th>
                {update ? (
                  <>
                    <th scope="col" className="py-1.5 pr-3 font-medium">
                      {t('audit.diff.before')}
                    </th>
                    <th scope="col" className="py-1.5 font-medium">
                      {t('audit.diff.after')}
                    </th>
                  </>
                ) : (
                  <th scope="col" className="py-1.5 font-medium">
                    {t('audit.diff.value')}
                  </th>
                )}
              </tr>
            </thead>
            <tbody>
              {view.fields.map((f) => (
                <tr key={f.key} className="border-b border-border/60 align-top last:border-0">
                  <th scope="row" className="py-1.5 pr-3 font-mono text-xs font-normal text-muted">
                    {f.key}
                  </th>
                  {update ? (
                    <>
                      <td className="py-1.5 pr-3 text-danger">
                        <Value value={f.before} />
                      </td>
                      <td className="py-1.5 text-success">
                        <Value value={f.after} />
                      </td>
                    </>
                  ) : (
                    <td className="py-1.5 text-text">
                      <Value value={view.mode === 'insert' ? f.after : f.before} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </ScrollArea>
      );
      break;
    }
  }
  return (
    <div
      id={id}
      role="region"
      aria-label={t('audit.diff.region')}
      className="mt-3 rounded-lg border border-border bg-surface-2 p-3"
    >
      {body}
    </div>
  );
}

// ---- Một dòng -----------------------------------------------------------------------------

function AuditRowView({
  row,
  spaceTitle,
  onActor,
  onSpace,
}: {
  row: AuditRow;
  spaceTitle: string | null;
  onActor: (id: string) => void;
  onSpace?: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const name = actorName(row);
  const title = row.entity_label ?? shortId(row.entity_id);
  const linkClass =
    'inline-flex min-h-11 items-center text-left underline-offset-2 hover:text-text hover:underline sm:min-h-0';
  return (
    <li className="rounded-xl border border-border bg-surface p-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge tone={actionTone(row.action)}>{actionText(row.action)}</Badge>
            <span className="text-xs text-muted">{entityText(row.entity)}</span>
            {title && (
              <span className="min-w-0 truncate text-sm font-medium text-text">{title}</span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-1.5 text-xs text-muted">
            {row.actor_id ? (
              <button
                type="button"
                className={linkClass}
                onClick={() => onActor(row.actor_id ?? '')}
                data-tooltip={t('audit.filter.byActor', { name })}
              >
                {t('audit.withRole', { name, role: t(roleLabelKey(row.actor_role)) })}
              </button>
            ) : (
              <span>{name}</span>
            )}
            {/* Dấu · đi cùng phần sau nó: xuống dòng thì không treo ở cuối dòng trên. */}
            <span className="inline-flex items-center gap-x-1.5">
              <span aria-hidden="true">·</span>
              <time dateTime={row.created_at} data-tooltip={fullTime(row.created_at)}>
                {formatRelative(row.created_at)}
              </time>
            </span>
            {onSpace && row.space_id && (
              <span className="inline-flex min-w-0 items-center gap-x-1.5">
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  className={linkClass}
                  onClick={() => onSpace(row.space_id ?? '')}
                  data-tooltip={t('audit.filter.bySpace', {
                    space: spaceTitle ?? t('audit.spaceDeleted'),
                  })}
                >
                  {t('audit.inSpace', { space: spaceTitle ?? t('audit.spaceDeleted') })}
                </button>
              </span>
            )}
          </div>
        </div>
        <Button
          size="sm"
          variant="ghost"
          aria-expanded={open}
          aria-controls={open ? panelId : undefined}
          icon={
            open ? (
              <ChevronUp className="size-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="size-4" aria-hidden="true" />
            )
          }
          onClick={() => setOpen((v) => !v)}
          className="self-start"
        >
          {t(open ? 'audit.diff.hide' : 'audit.diff.show')}
          <span className="sr-only">{` “${title || entityText(row.entity)}”`}</span>
        </Button>
      </div>
      {open && <DiffPanel row={row} id={panelId} />}
    </li>
  );
}

// ---- Bộ lọc + danh sách -------------------------------------------------------------------

/**
 * Nhật ký có bộ lọc trên URL và tải thêm theo keyset. `spaceId` = tab Nhật ký của một không
 * gian (không có bộ lọc không gian, không có bảng chỉ admin thấy).
 */
export function AuditLog({ spaceId }: { spaceId?: string }) {
  const [params, setParams] = useSearchParams();
  const scoped = spaceId !== undefined;
  const filters: AuditFilters = parseFilters(params, spaceId);
  const invalidRange = badRange(filters);
  const logs = useAuditLogs(filters, !invalidRange);
  // Tab của một không gian không có bộ lọc / nhãn không gian: khỏi tải danh sách.
  const spaces = useAuditSpaces(!scoped);
  const spaceTitles = new Map(
    (spaces.data ?? []).map((s) => [
      s.id,
      s.deleted_at ? t('audit.spaceTrashed', { title: s.title }) : s.title,
    ]),
  );

  const set = (key: FilterParam, value: string | null) =>
    setParams((prev) => withFilter(prev, key, value), { replace: true });
  const clear = () => setParams((prev) => withoutFilters(prev), { replace: true });

  const rows = logs.data?.pages.flatMap((p) => p.rows) ?? [];
  const actorRow = filters.actor ? rows.find((r) => r.actor_id === filters.actor) : undefined;
  const actorLabel = actorRow ? actorName(actorRow) : shortId(filters.actor);

  const entityOptions: SelectOption<string>[] = [
    { value: ALL, label: t('audit.filter.all') },
    ...filterEntities(AUDIT_ENTITIES, ADMIN_ONLY_ENTITIES, scoped).map((e) => ({
      value: e,
      label: entityText(e),
    })),
  ];
  const actionOptions: SelectOption<string>[] = [
    { value: ALL, label: t('audit.filter.all') },
    ...AUDIT_ACTIONS.map((a) => ({ value: a, label: actionText(a) })),
  ];
  const spaceOptions: SelectOption<string>[] = [
    { value: ALL, label: t('audit.filter.all') },
    ...[...spaceTitles].map(([id, title]) => ({ value: id, label: title })),
  ];
  // Không gian đang lọc không còn trong danh sách (đã xoá hẳn): vẫn hiện được trong ô chọn.
  if (!scoped && filters.space && !spaceTitles.has(filters.space))
    spaceOptions.push({ value: filters.space, label: t('audit.spaceDeleted') });

  const filtered = hasFilters(filters, spaceId);

  let body: ReactNode;
  if (invalidRange) body = null;
  else if (logs.isPending) body = <PageSkeleton variant="list" />;
  else if (logs.isError)
    body = (
      <LoadError
        message={errorMessage(logs.error)}
        onRetry={() => void logs.refetch()}
        retrying={logs.isFetching}
      />
    );
  else if (rows.length === 0)
    body = (
      <EmptyState
        icon={<History className="size-6" aria-hidden="true" />}
        title={t(filtered ? 'audit.emptyFiltered' : 'audit.empty')}
        body={t(filtered ? 'audit.emptyFilteredBody' : 'audit.emptyBody')}
        action={
          filtered ? (
            <Button variant="secondary" onClick={clear}>
              {t('audit.filter.clear')}
            </Button>
          ) : undefined
        }
      />
    );
  else
    body = (
      <div className="flex flex-col gap-3">
        <ul className="flex flex-col gap-2" aria-label={t('audit.list')}>
          {rows.map((row) => (
            <AuditRowView
              key={row.id}
              row={row}
              spaceTitle={row.space_id ? (spaceTitles.get(row.space_id) ?? null) : null}
              onActor={(id) => set('actor', id)}
              onSpace={scoped ? undefined : (id) => set('space', id)}
            />
          ))}
        </ul>
        {logs.hasNextPage ? (
          <Button
            variant="secondary"
            className="self-center"
            loading={logs.isFetchingNextPage}
            onClick={() => void logs.fetchNextPage()}
          >
            {t('audit.loadMore')}
          </Button>
        ) : (
          <p className="text-center text-xs text-muted">{t('audit.end')}</p>
        )}
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      <div
        role="group"
        aria-label={t('audit.filter.label')}
        className={
          scoped
            ? 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4'
            : 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5'
        }
      >
        <Field label={t('audit.filter.entity')}>
          {(c) => (
            <Select
              {...c}
              label={t('audit.filter.entity')}
              options={entityOptions}
              value={filters.entity ?? ALL}
              onChange={(v) => set('entity', v === ALL ? null : v)}
            />
          )}
        </Field>
        <Field label={t('audit.filter.action')}>
          {(c) => (
            <Select
              {...c}
              label={t('audit.filter.action')}
              options={actionOptions}
              value={filters.action ?? ALL}
              onChange={(v) => set('action', v === ALL ? null : v)}
            />
          )}
        </Field>
        {!scoped && (
          <Field label={t('audit.filter.space')}>
            {(c) => (
              <Select
                {...c}
                label={t('audit.filter.space')}
                options={spaceOptions}
                value={filters.space ?? ALL}
                onChange={(v) => set('space', v === ALL ? null : v)}
              />
            )}
          </Field>
        )}
        <TextField
          type="date"
          label={t('audit.filter.from')}
          value={filters.from ?? ''}
          max={filters.to ?? undefined}
          onChange={(e) => set('from', e.target.value || null)}
        />
        <TextField
          type="date"
          label={t('audit.filter.to')}
          value={filters.to ?? ''}
          min={filters.from ?? undefined}
          onChange={(e) => set('to', e.target.value || null)}
          error={invalidRange ? t('audit.filter.badRange') : null}
        />
      </div>

      {(filters.actor || filtered) && (
        <div className="flex flex-wrap items-center gap-2">
          {filters.actor && (
            <span className="inline-flex items-center gap-1 rounded-lg bg-accent-soft py-0.5 pr-0.5 pl-3 text-sm text-accent">
              {t('audit.filter.actor', { name: actorLabel })}
              <button
                type="button"
                className="inline-flex size-11 items-center justify-center rounded-lg hover:bg-surface-2 sm:size-7"
                aria-label={t('audit.filter.removeActor')}
                data-tooltip={t('audit.filter.removeActor')}
                onClick={() => set('actor', null)}
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            </span>
          )}
          {filtered && (
            <Button size="sm" variant="ghost" onClick={clear}>
              {t('audit.filter.clear')}
            </Button>
          )}
        </div>
      )}

      {body}
    </div>
  );
}
