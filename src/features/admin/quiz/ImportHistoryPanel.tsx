import { History, TriangleExclamationPoint, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { findTemplate } from '../../../ai';
import { ApiError, errorMessage } from '../../../api/errors';
import { useImportRuns, useUndoImportRun, type ImportRun } from '../../../api/imports';
import {
  Badge,
  Button,
  ConfirmDialog,
  LoadError,
  Spinner,
  useNotify,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import { formatBytes, formatCount, formatDate, formatTime } from '../../../lib/format';

/** Trần ảnh chụp của server (012: import_snapshot_max_bytes). Lớn hơn = "quá lớn để hoàn tác". */
const SNAPSHOT_MAX_BYTES = 8 * 1024 * 1024;
const PAGE = 10;

const MODE_KEY: Record<ImportRun['mode'], TranslationKey> = {
  append: 'importHistory.mode.append',
  replace_section: 'importHistory.mode.replace_section',
  replace_all: 'importHistory.mode.replace_all',
  new_section: 'importHistory.mode.new_section',
  lesson: 'importHistory.mode.lesson',
};

const VIA_KEY: Record<string, TranslationKey> = {
  'ai-paste': 'importHistory.via.aiPaste',
  file: 'importHistory.via.file',
  legacy: 'importHistory.via.legacy',
  editor: 'importHistory.via.editor',
};

export function formatWhen(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : `${formatDate(iso)} ${formatTime(d)}`;
}

function countsText(run: ImportRun): string {
  if (run.kind === 'lesson') {
    return t('importHistory.countsLesson', {
      chars: formatCount(run.stats.body_chars ?? 0),
      toc: formatCount(run.stats.toc ?? 0),
    });
  }
  const base = t('importHistory.countsQuiz', {
    inserted: formatCount(run.stats.inserted ?? run.inserted_count),
    updated: formatCount(run.stats.updated ?? 0),
    deleted: formatCount(run.stats.deleted ?? run.deleted_count),
  });
  return run.sections_created_count > 0
    ? `${base} · ${t('importHistory.countsSections', { count: formatCount(run.sections_created_count) })}`
    : base;
}

export interface ImportHistoryPanelProps {
  itemId: string;
  kind: 'quiz' | 'lesson';
  /** Hoàn tác xong (đã làm mới cache): ví dụ trang soạn bài học dựng lại trình soạn. */
  onUndone?: () => void | Promise<unknown>;
}

/**
 * Lịch sử nhập của một mục + nút hoàn tác lần mới nhất (P6-07). Gắn ở tab Xuất / Nhập của trang soạn
 * quiz và dưới trình soạn bài học. Server quyết định ai xem / hoàn tác được (012, can_edit_item).
 */
export function ImportHistoryPanel({ itemId, kind, onUndone }: ImportHistoryPanelProps) {
  const notify = useNotify();
  const runs = useImportRuns(itemId, { kind });
  const undo = useUndoImportRun();
  const [target, setTarget] = useState<ImportRun | null>(null);
  // Server báo "stale" giữa lúc hộp thoại mở (có người vừa sửa): hỏi lại với cảnh báo.
  const [forceStale, setForceStale] = useState(false);
  const [limit, setLimit] = useState(PAGE);

  const list = runs.data ?? [];
  const stale = Boolean(target?.stale) || forceStale;

  const onConfirm = async () => {
    if (!target) return;
    try {
      const res = await undo.mutateAsync({ runId: target.id, itemId, kind, force: stale });
      notify.success(
        kind === 'lesson'
          ? t('importHistory.doneLesson')
          : t('importHistory.done', {
              deleted: formatCount(res.deleted),
              restored: formatCount(res.restored),
              reinserted: formatCount(res.reinserted),
            }),
      );
      setTarget(null);
      setForceStale(false);
      await onUndone?.();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'stale' && !stale) {
        setForceStale(true);
      } else {
        setTarget(null);
        setForceStale(false);
      }
      notify.error(errorMessage(err));
      throw err;
    }
  };

  return (
    <section aria-labelledby={`import-history-${itemId}`} className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h3
          id={`import-history-${itemId}`}
          className="flex items-center gap-2 text-base font-semibold text-text"
        >
          <History className="size-4 text-muted" aria-hidden="true" />
          {t('importHistory.title')}
        </h3>
        <p className="text-sm text-muted">
          {t(kind === 'lesson' ? 'importHistory.introLesson' : 'importHistory.intro')}
        </p>
      </div>

      {runs.isPending ? (
        <span className="inline-flex items-center gap-2 text-sm text-muted" role="status">
          <Spinner size="sm" />
          {t('ui.loading')}
        </span>
      ) : runs.isError ? (
        <LoadError
          message={errorMessage(runs.error)}
          onRetry={() => void runs.refetch()}
          retrying={runs.isFetching}
        />
      ) : list.length === 0 ? (
        <p className="text-sm text-muted">{t('importHistory.empty')}</p>
      ) : (
        <>
          <ol className="flex flex-col divide-y divide-border rounded-xl border border-border bg-surface">
            {list.slice(0, limit).map((run) => (
              <RunRow key={run.id} run={run} busy={undo.isPending} onUndo={() => setTarget(run)} />
            ))}
          </ol>
          {list.length > limit && (
            <Button
              variant="ghost"
              size="sm"
              className="w-fit"
              onClick={() => setLimit((n) => n + PAGE * 2)}
            >
              {t('importHistory.showMore', { count: formatCount(list.length - limit) })}
            </Button>
          )}
        </>
      )}

      <ConfirmDialog
        open={target !== null}
        onClose={() => {
          setTarget(null);
          setForceStale(false);
        }}
        title={t('importHistory.confirmTitle')}
        message={
          <span className="flex flex-col gap-2">
            <span>
              {kind === 'lesson'
                ? t('importHistory.confirmLesson')
                : t('importHistory.confirmQuiz', {
                    inserted: formatCount(target?.inserted_count ?? 0),
                  })}
            </span>
            {stale && (
              <span className="flex items-start gap-2 text-warning">
                <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                {t('importHistory.staleWarn')}
              </span>
            )}
          </span>
        }
        confirmLabel={t(stale ? 'importHistory.confirmForce' : 'importHistory.confirm')}
        danger
        onConfirm={onConfirm}
      />
    </section>
  );
}

function RunRow({ run, busy, onUndo }: { run: ImportRun; busy: boolean; onUndo: () => void }) {
  const when = formatWhen(run.created_at);
  const template = run.source.template ? findTemplate(run.source.template) : undefined;
  const via = run.source.via ? VIA_KEY[run.source.via] : undefined;
  const undone = run.undone_at !== null;
  const tooLarge = !run.undoable && run.snapshot_bytes > SNAPSHOT_MAX_BYTES;

  return (
    <li className="flex flex-col gap-2 p-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-text">{t(MODE_KEY[run.mode])}</span>
          {run.latest && !undone && <Badge tone="accent">{t('importHistory.latest')}</Badge>}
          {undone && <Badge tone="neutral">{t('importHistory.undoneBadge')}</Badge>}
          {run.latest && !undone && run.stale && run.undoable && (
            <Badge tone="warning">{t('importHistory.staleBadge')}</Badge>
          )}
        </div>
        <p className="text-sm text-text">{countsText(run)}</p>
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
          <span>
            {t('importHistory.by', {
              name: run.actor_name ?? t('importHistory.unknownActor'),
              time: when,
            })}
          </span>
          {via && <span>· {t(via)}</span>}
          {template && run.source.templateVersion !== undefined && (
            <span>
              ·{' '}
              {t('importHistory.template', {
                name: template.title,
                version: run.source.templateVersion,
              })}
            </span>
          )}
          {run.source.override && (
            <span data-tooltip={t('importHistory.overrideHint')}>
              <Badge tone="warning">{t('importHistory.override')}</Badge>
            </span>
          )}
        </p>
        {undone && (
          <p className="text-xs text-muted">
            {t('importHistory.undoneAt', {
              name: run.undone_by_name ?? t('importHistory.unknownActor'),
              time: formatWhen(run.undone_at!),
            })}
          </p>
        )}
      </div>
      {run.latest && !undone && (
        <div className="shrink-0">
          {run.undoable ? (
            <Button
              variant="secondary"
              size="sm"
              icon={<Undo2 className="size-4" aria-hidden="true" />}
              disabled={busy}
              onClick={onUndo}
              aria-label={t('importHistory.undoLabel', { time: when })}
              className="max-sm:h-11"
            >
              {t('importHistory.undo')}
            </Button>
          ) : (
            <span
              className="text-xs text-muted"
              data-tooltip={t(
                tooLarge ? 'importHistory.tooLargeHint' : 'importHistory.expiredHint',
              )}
            >
              {tooLarge
                ? t('importHistory.tooLarge', { size: formatBytes(run.snapshot_bytes) })
                : t('importHistory.expired')}
            </span>
          )}
        </div>
      )}
    </li>
  );
}
