import {
  CircleAlert,
  CircleCheck,
  MessageSquareText,
  Pencil,
  TriangleExclamationPoint,
} from 'lucide-react';
import { Badge, Button, cx } from '../../../components/ui';
import type { FormatIssue } from '../../../formats';
import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';
import { markdownToPlainText } from '../../space/plainText';
import { useChunkedList } from '../../quiz/useChunkedList';
import { issueFieldText, issueMessage } from '../quiz/issueText';
import type { CheckRow, RowStatus } from './analyze';

const ISSUES_SHOWN = 3;
const STEM_CHARS = 160;

function StatusIcon({ status }: { status: RowStatus }) {
  if (status === 'error') {
    return (
      <span className="shrink-0 text-danger" data-tooltip={t('import.check.status.error')}>
        <CircleAlert className="size-5" aria-hidden="true" />
        <span className="sr-only">{t('import.check.status.error')}</span>
      </span>
    );
  }
  if (status === 'warning') {
    return (
      <span className="shrink-0 text-warning" data-tooltip={t('import.check.status.warning')}>
        <TriangleExclamationPoint className="size-5" aria-hidden="true" />
        <span className="sr-only">{t('import.check.status.warning')}</span>
      </span>
    );
  }
  return (
    <span className="shrink-0 text-success" data-tooltip={t('import.check.status.ok')}>
      <CircleCheck className="size-5" aria-hidden="true" />
      <span className="sr-only">{t('import.check.status.ok')}</span>
    </span>
  );
}

export function IssueLine({ issue }: { issue: FormatIssue }) {
  const field = issueFieldText(issue);
  return (
    <li className="text-sm">
      {field && <span className="font-medium text-muted">{field}: </span>}
      <span className={issue.code.startsWith('E_') ? 'text-danger' : 'text-text'}>
        {issueMessage(issue)}
      </span>
    </li>
  );
}

function rowTitle(row: CheckRow): string {
  if (row.kind === 'error' && row.scope === 'block') {
    return row.batchIndex >= 0
      ? t('import.check.blockRow', { n: row.batchIndex + 1 })
      : t('import.check.limitRow');
  }
  const section = row.sectionKey ?? '?';
  if (row.kind === 'error' && row.scope === 'section') {
    return t('import.check.sectionRow', { section });
  }
  const n = row.kind === 'question' ? row.question.number : row.n;
  return n === null
    ? t('import.check.questionNoNumber', { section })
    : t('import.check.questionRow', { section, n });
}

function rowStem(row: CheckRow): string {
  const stem = row.kind === 'question' ? row.question.stem_md : row.stem;
  const plain = markdownToPlainText(stem);
  return plain.length > STEM_CHARS ? `${plain.slice(0, STEM_CHARS)}…` : plain;
}

export interface CheckRowsProps {
  rows: readonly CheckRow[];
  /** Đổi khi bộ lọc đổi: danh sách vẽ lại từ đầu. */
  resetKey: string;
  onEdit: (row: CheckRow) => void;
}

/** Danh sách dòng của bảng kiểm tra; vẽ dần từng đợt (2000 câu). */
export function CheckRows({ rows, resetKey, onEdit }: CheckRowsProps) {
  const { limit, hasMore, showMore, sentinelRef } = useChunkedList(rows.length, resetKey, 60);
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-2" aria-label={t('import.check.listLabel')}>
        {rows.slice(0, limit).map((row) => {
          const editable = row.kind === 'question' || row.scope === 'question';
          const shown = row.issues.slice(0, ISSUES_SHOWN);
          const stem = rowStem(row);
          return (
            <li
              key={row.qid}
              className={cx(
                'flex items-start gap-3 rounded-xl border bg-surface p-3',
                row.status === 'error' ? 'border-danger' : 'border-border',
              )}
            >
              <StatusIcon status={row.status} />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-sm font-medium text-text">{rowTitle(row)}</span>
                  {row.kind === 'question' && row.edited && (
                    <Badge tone="accent">{t('import.check.edited')}</Badge>
                  )}
                  {row.kind === 'error' && row.batchIndex >= 0 && row.scope !== 'block' && (
                    <Badge>{t('import.paste.batch', { n: row.batchIndex + 1 })}</Badge>
                  )}
                </div>
                {stem && <p className="break-words text-sm text-muted">{stem}</p>}
                {shown.length > 0 && (
                  <ul className="flex flex-col gap-0.5">
                    {shown.map((issue, i) => (
                      <IssueLine key={`${issue.code}|${issue.path}|${i}`} issue={issue} />
                    ))}
                    {row.issues.length > ISSUES_SHOWN && (
                      <li className="text-xs text-muted">
                        {t('import.check.moreIssues', {
                          count: formatCount(row.issues.length - ISSUES_SHOWN),
                        })}
                      </li>
                    )}
                  </ul>
                )}
                {row.kind === 'question' && row.note && (
                  <p className="flex items-start gap-1.5 text-sm text-text">
                    <MessageSquareText
                      className="mt-0.5 size-4 shrink-0 text-muted"
                      aria-hidden="true"
                    />
                    <span className="whitespace-pre-line">
                      <span className="sr-only">{t('import.check.note')}: </span>
                      {row.note}
                    </span>
                  </p>
                )}
                {!editable && <p className="text-xs text-muted">{t('import.check.notEditable')}</p>}
              </div>
              {editable && (
                <Button
                  variant="ghost"
                  size="sm"
                  icon={<Pencil className="size-4" aria-hidden="true" />}
                  aria-label={t('import.check.editRow', { row: rowTitle(row) })}
                  onClick={() => onEdit(row)}
                >
                  {t('import.check.edit')}
                </Button>
              )}
            </li>
          );
        })}
      </ul>
      {hasMore && (
        <div ref={sentinelRef}>
          <Button variant="ghost" size="sm" onClick={showMore}>
            {t('quizAdmin.showMore', { count: formatCount(rows.length - limit) })}
          </Button>
        </div>
      )}
    </div>
  );
}
