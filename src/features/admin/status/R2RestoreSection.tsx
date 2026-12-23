import { History } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ApiError, errorMessage } from '../../../api/errors';
import {
  backupKeyTime,
  useConfirmRestore,
  useRestoreBackups,
  useRestoreStatus,
  useSendRestoreCode,
  type AdminStatus,
  type RestoreRequest,
  type RestoreStatus,
} from '../../../api/ops';
import {
  Badge,
  Button,
  LoadError,
  Modal,
  Radio,
  RadioGroup,
  Spinner,
  TextField,
  type BadgeTone,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import { formatBytes, formatRelative } from '../../../lib/format';
import { formatDateTime } from './statusView';

const TONE: Record<RestoreRequest['status'], BadgeTone> = {
  pending: 'neutral',
  running: 'accent',
  done: 'success',
  failed: 'danger',
};
const LABEL: Record<RestoreRequest['status'], TranslationKey> = {
  pending: 'ops.restore.status.pending',
  running: 'ops.restore.status.running',
  done: 'ops.restore.status.done',
  failed: 'ops.restore.status.failed',
};
/** Khớp với hạn mã trong 029 (restore_code_create). */
const CODE_TTL_MS = 10 * 60 * 1000;

function restoreError(error: unknown): string {
  if (error instanceof ApiError && /^\d+$/.test(error.detail ?? '')) {
    if (error.code === 'rate_limited')
      return t('ops.restore.error.wait', { s: error.detail ?? '' });
    if (error.code === 'code_wrong')
      return t('ops.restore.error.codeWrongLeft', { n: error.detail ?? '' });
  }
  return errorMessage(error);
}

/**
 * Khôi phục hệ thống từ bản sao lưu R2 (D-67), trong thẻ Sao lưu của /admin/status. Ai được dùng do
 * STUDYVAULT_RESTORE_ADMINS trên máy chủ quyết; ở đây chỉ hiện lại câu trả lời của Edge Function.
 */
export function R2RestoreSection({ migrations }: { migrations: AdminStatus['migrations'] }) {
  const [open, setOpen] = useState(false);
  const [since, setSince] = useState<number | null>(null);
  const status = useRestoreStatus(since !== null);
  const data = status.data;

  return (
    <div className="flex flex-col gap-3 border-t border-border pt-3">
      <div className="flex flex-col gap-1">
        <h4 className="text-sm font-semibold text-text">{t('ops.restore.title')}</h4>
        <p className="text-sm text-muted">{t('ops.restore.body')}</p>
      </div>
      {data ? (
        !data.trusted ? (
          <p className="text-sm text-muted">
            {t(data.configured ? 'ops.restore.notTrusted' : 'ops.restore.off')}
          </p>
        ) : (
          <>
            <Button
              variant="secondary"
              className="self-start"
              icon={<History className="size-4" aria-hidden="true" />}
              onClick={() => setOpen(true)}
            >
              {t('ops.restore.button')}
            </Button>
            {data.requests.length > 0 && (
              <ul aria-label={t('ops.restore.recent')} className="flex flex-col gap-2">
                {data.requests.map((r) => (
                  <RequestRow key={r.id} request={r} />
                ))}
              </ul>
            )}
          </>
        )
      ) : status.isError ? (
        <LoadError onRetry={() => void status.refetch()} retrying={status.isFetching} />
      ) : (
        <div className="h-10 animate-pulse rounded-lg bg-surface-2" />
      )}
      <Modal open={open} onClose={() => setOpen(false)} title={t('ops.restore.title')}>
        {since === null ? (
          <RestoreForm
            email={data?.email ?? ''}
            newestMigration={Math.max(0, ...migrations.map((m) => Date.parse(m.applied_at) || 0))}
            onConfirmed={setSince}
          />
        ) : (
          <RestoreProgress status={data} error={status.error} since={since} />
        )}
      </Modal>
    </div>
  );
}

function RequestRow({ request: r }: { request: RestoreRequest }) {
  const at = r.finished_at ?? r.requested_at;
  return (
    <li className="flex min-w-0 flex-col gap-1 rounded-lg bg-surface-2 px-3 py-2 text-sm">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <Badge tone={TONE[r.status]}>{t(LABEL[r.status])}</Badge>
        <span className="text-text">{formatDateTime(at)}</span>
        <span className="text-muted">({formatRelative(at)})</span>
      </div>
      <p className="text-xs text-muted">
        {t('ops.restore.row', { time: formatDateTime(backupKeyTime(r.object_key)) })}
      </p>
      {r.safety_backup && (
        <p className="break-words text-xs text-muted">
          {t('ops.restore.safety', { file: r.safety_backup })}
        </p>
      )}
      {r.status === 'failed' && r.error && <p className="break-words text-danger">{r.error}</p>}
    </li>
  );
}

function RestoreForm({
  email,
  newestMigration,
  onConfirmed,
}: {
  email: string;
  newestMigration: number;
  /** Thời điểm tạo yêu cầu theo đồng hồ máy chủ (ms). */
  onConfirmed: (since: number) => void;
}) {
  const backups = useRestoreBackups(true);
  const send = useSendRestoreCode();
  const confirm = useConfirmRestore();
  const [key, setKey] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const codeRef = useRef<HTMLInputElement>(null);
  const time = formatDateTime(key ? backupKeyTime(key) : null);

  // Sang bước nhập mã: nút vừa bấm đã biến mất, đưa focus vào ô mã.
  const codeSent = send.isSuccess;
  useEffect(() => {
    if (codeSent) codeRef.current?.focus();
  }, [codeSent]);

  if (send.data) {
    const sent = send.data;
    return (
      <form
        className="flex flex-col gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          confirm.mutate(
            { id: sent.id, code },
            {
              onSuccess: () => onConfirmed(Date.parse(sent.expires_at) - CODE_TTL_MS),
              onError: () => {
                setCode('');
                codeRef.current?.focus();
              },
            },
          );
        }}
      >
        <p className="text-sm font-medium text-text">{t('ops.restore.target', { time })}</p>
        <p className="text-sm text-danger">{t('ops.restore.lose')}</p>
        <TextField
          ref={codeRef}
          label={t('ops.restore.code')}
          hint={t('ops.restore.codeHint', { email })}
          error={confirm.isError ? restoreError(confirm.error) : null}
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          className="font-mono"
        />
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            type="button"
            variant="ghost"
            disabled={confirm.isPending}
            onClick={() => {
              send.reset();
              confirm.reset();
              setCode('');
            }}
          >
            {t('ops.restore.back')}
          </Button>
          <Button
            type="submit"
            variant="danger"
            loading={confirm.isPending}
            disabled={code.length !== 6}
          >
            {t('ops.restore.confirm')}
          </Button>
        </div>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {backups.isError ? (
        <LoadError onRetry={() => void backups.refetch()} retrying={backups.isFetching} />
      ) : backups.isPending ? (
        <div className="h-24 animate-pulse rounded-lg bg-surface-2" />
      ) : backups.data.length === 0 ? (
        <p className="text-sm text-muted">{t('ops.restore.empty')}</p>
      ) : (
        <RadioGroup label={t('ops.restore.pick')} value={key} onChange={setKey} variant="card">
          {backups.data.map((b) => {
            const at = backupKeyTime(b.key);
            return (
              <Radio
                key={b.key}
                value={b.key}
                label={`${formatDateTime(at)} · ${formatBytes(b.size)}`}
                description={
                  at && Date.parse(at) < newestMigration ? t('ops.restore.old') : undefined
                }
              />
            );
          })}
        </RadioGroup>
      )}
      <div className="flex flex-col gap-1 text-sm text-muted">
        <p>{t('ops.restore.lose')}</p>
        <p>{t('ops.restore.down')}</p>
      </div>
      {send.isError && (
        <p role="alert" className="text-sm text-danger">
          {restoreError(send.error)}
        </p>
      )}
      <Button
        className="self-end"
        loading={send.isPending}
        disabled={!key}
        onClick={() => key && send.mutate(key)}
      >
        {t('ops.restore.send', { email })}
      </Button>
    </div>
  );
}

/** Theo dõi sau khi nhập đúng mã. Lỗi mạng trong lúc này là bình thường: API đang ngừng. */
function RestoreProgress({
  status,
  error,
  since,
}: {
  status: RestoreStatus | undefined;
  error: unknown;
  since: number;
}) {
  const code = error instanceof ApiError ? error.code : null;
  // Dòng kết quả nằm trong database mới nên id khác: nhận ra bằng thời điểm xong.
  const result = status?.requests.find((r) => r.finished_at && Date.parse(r.finished_at) >= since);
  let message: string | null = null;
  if (code === 'unauthorized') message = t('ops.restore.signedOut');
  else if (code === 'restore_not_ready') message = t('ops.restore.error.notReady');
  else if (result?.status === 'done') message = t('ops.restore.done');
  else if (result?.status === 'failed')
    message = t('ops.restore.failed', { error: result.error ?? '' });

  return (
    <div role="status" className="flex flex-col gap-4 text-sm text-text">
      {message ? (
        <>
          <p className="break-words">{message}</p>
          <Button className="self-end" onClick={() => window.location.reload()}>
            {t('ops.restore.reload')}
          </Button>
        </>
      ) : (
        <div className="flex items-start gap-3">
          <Spinner size="sm" />
          <p>{t('ops.restore.working')}</p>
        </div>
      )}
    </div>
  );
}
