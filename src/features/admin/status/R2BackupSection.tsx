import { useQueryClient } from '@tanstack/react-query';
import { CloudUpload } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { ApiError, errorMessage } from '../../../api/errors';
import { queryKeys } from '../../../api/keys';
import {
  isBackupOpen,
  useBackups,
  useRequestBackup,
  type BackupRequest,
  type BackupStatus,
} from '../../../api/ops';
import { Badge, Button, LoadError, useNotify, type BadgeTone } from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import { formatBytes, formatRelative } from '../../../lib/format';
import { formatDateTime } from './statusView';

const STATUS_TONE: Record<BackupStatus, BadgeTone> = {
  pending: 'neutral',
  running: 'accent',
  done: 'success',
  failed: 'danger',
};

const STATUS_LABEL: Record<BackupStatus, TranslationKey> = {
  pending: 'ops.r2.status.pending',
  running: 'ops.r2.status.running',
  done: 'ops.r2.status.done',
  failed: 'ops.r2.status.failed',
};

/** Câu báo lỗi khi bấm: rate_limited kèm số giây phải đợi (027: detail = số giây). */
export function requestBackupError(error: unknown): string {
  if (
    error instanceof ApiError &&
    error.code === 'rate_limited' &&
    /^\d+$/.test(error.detail ?? '')
  ) {
    return t('ops.r2.wait', { s: error.detail ?? '' });
  }
  return errorMessage(error);
}

/** Nút "Sao lưu lên R2" + các lần gần nhất, nằm trong thẻ Sao lưu của /admin/status (P6-34, D-59). */
export function R2BackupSection() {
  const qc = useQueryClient();
  const notify = useNotify();
  const backups = useBackups();
  const request = useRequestBackup();
  const list = backups.data ?? [];
  const open = list.some(isBackupOpen);

  // Lần sao lưu vừa xong cũng cập nhật "Lần sao lưu gần nhất" (ops_status do backup.sh ghi).
  const wasOpen = useRef(false);
  useEffect(() => {
    if (wasOpen.current && !open) void qc.invalidateQueries({ queryKey: queryKeys.ops.status });
    wasOpen.current = open;
  }, [open, qc]);

  return (
    <div className="flex flex-col gap-3 border-t border-border pt-3">
      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-semibold text-text">{t('ops.r2.title')}</h4>
        <p className="text-sm text-muted">{t('ops.r2.body')}</p>
      </div>
      <Button
        className="self-start"
        loading={request.isPending || open}
        disabled={open}
        icon={<CloudUpload className="size-4" aria-hidden="true" />}
        onClick={() =>
          request.mutate(undefined, {
            onSuccess: () => notify.success(t('ops.r2.requested')),
            onError: (e) => notify.error(requestBackupError(e)),
          })
        }
      >
        {t('ops.r2.button')}
      </Button>
      {backups.isError ? (
        <LoadError onRetry={() => void backups.refetch()} retrying={backups.isFetching} />
      ) : backups.isPending ? (
        <div className="h-16 animate-pulse rounded-lg bg-surface-2" />
      ) : list.length === 0 ? (
        <p className="text-sm text-muted">{t('ops.r2.empty')}</p>
      ) : (
        <ul aria-label={t('ops.r2.recent')} className="flex flex-col gap-2">
          {list.map((b) => (
            <BackupRow key={b.id} backup={b} />
          ))}
        </ul>
      )}
    </div>
  );
}

function BackupRow({ backup: b }: { backup: BackupRequest }) {
  const at = b.finished_at ?? b.started_at ?? b.requested_at;
  const file = b.object_key?.split('/').pop();
  return (
    <li className="flex min-w-0 flex-col gap-1 rounded-lg bg-surface-2 px-3 py-2 text-sm">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Badge tone={STATUS_TONE[b.status]}>{t(STATUS_LABEL[b.status])}</Badge>
        <span className="text-text">{formatDateTime(at)}</span>
        <span className="text-muted">({formatRelative(at)})</span>
        {b.size_bytes !== null && <span className="text-muted">· {formatBytes(b.size_bytes)}</span>}
      </div>
      {(file || b.requested_by_name) && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-muted">
          {file && <span className="break-all font-mono">{file}</span>}
          {b.requested_by_name && <span>{t('ops.r2.by', { name: b.requested_by_name })}</span>}
        </div>
      )}
      {b.status === 'failed' && b.error && <p className="break-words text-danger">{b.error}</p>}
    </li>
  );
}
