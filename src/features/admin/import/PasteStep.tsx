import { CircleAlert, CircleCheck, ClipboardPaste, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, ConfirmDialog, IconButton } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatBytes, formatCount } from '../../../lib/format';
import { analyzeBatches, type Analysis, type BatchReport } from './analyze';
import { MAX_BATCHES, MAX_BATCH_CHARS, type PastedBatch } from './draft';

const DEBOUNCE_MS = 300;

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const h = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(h);
  }, [value, ms]);
  return debounced;
}

export interface PasteStepProps {
  /** Chữ trong ô dán (cha giữ để rời bước không mất). */
  text: string;
  onText: (text: string) => void;
  batches: readonly PastedBatch[];
  analysis: Analysis;
  onAdd: (text: string) => void;
  onRemove: (id: string) => void;
}

/** Bước 4: dán kết quả của Claude, nhiều lô (P3-14). */
export function PasteStep({ text, onText, batches, analysis, onAdd, onRemove }: PasteStepProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [toRemove, setToRemove] = useState<BatchReport | null>(null);
  const [removeOpen, setRemoveOpen] = useState(false);
  const pending = useDebounced(text, DEBOUNCE_MS);
  const tooLarge = text.length > MAX_BATCH_CHARS;
  const full = batches.length >= MAX_BATCHES;

  // Kiểm thử ngay phần đang dán (chưa thêm vào danh sách) để biết đọc được gì.
  const live = useMemo(
    () =>
      pending.trim() === '' || pending.length > MAX_BATCH_CHARS
        ? null
        : analyzeBatches([{ id: 'pending', text: pending, seq: 0 }], []),
    [pending],
  );
  const liveCount = live
    ? live.questionCount + live.errorRows.filter((r) => r.scope === 'question').length
    : 0;

  const add = () => {
    if (text.trim() === '' || tooLarge || full) return;
    onAdd(text);
    onText('');
    // Nút "Thêm lô" bị khoá ngay khi ô trống: đưa focus về ô dán để dán lô tiếp.
    textareaRef.current?.focus();
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <label htmlFor="import-paste" className="text-sm font-medium text-text">
          {t('import.paste.label')}
        </label>
        <p id="import-paste-hint" className="text-sm text-muted">
          {t('import.paste.hint')}
        </p>
        <textarea
          ref={textareaRef}
          id="import-paste"
          aria-describedby="import-paste-hint import-paste-status"
          value={text}
          onChange={(e) => onText(e.target.value)}
          rows={12}
          spellCheck={false}
          placeholder={t('import.paste.placeholder')}
          className="min-h-56 w-full resize-y rounded-lg border border-border bg-surface p-3 font-mono text-xs text-text outline-none placeholder:text-muted focus-visible:ring-2 focus-visible:ring-accent"
        />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p id="import-paste-status" className="text-sm" role="status">
            {tooLarge ? (
              <span className="text-danger">
                {t('import.paste.tooLarge', { max: formatBytes(MAX_BATCH_CHARS) })}
              </span>
            ) : full ? (
              <span className="text-danger">{t('import.paste.tooMany', { max: MAX_BATCHES })}</span>
            ) : live ? (
              <span className={live.errors.length > 0 ? 'text-warning' : 'text-success'}>
                {t('import.paste.live', {
                  count: formatCount(liveCount),
                  errors: formatCount(live.errors.length),
                })}
              </span>
            ) : null}
          </p>
          <Button
            icon={<Plus className="size-4" aria-hidden="true" />}
            onClick={add}
            disabled={text.trim() === '' || tooLarge || full}
          >
            {t('import.paste.add')}
          </Button>
        </div>
      </div>

      <section aria-labelledby="import-batches-title" className="flex flex-col gap-3">
        <h4 id="import-batches-title" className="text-base font-semibold text-text">
          {t('import.paste.batches', { count: formatCount(batches.length) })}
        </h4>
        {batches.length === 0 ? (
          <p className="flex items-center gap-2 rounded-xl border border-dashed border-border p-4 text-sm text-muted">
            <ClipboardPaste className="size-4 shrink-0" aria-hidden="true" />
            {t('import.paste.empty')}
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {analysis.batches.map((b) => {
              const raw = batches.find((x) => x.id === b.id);
              return (
                <li
                  key={b.id}
                  className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-3"
                >
                  <div className="flex items-start gap-3">
                    {b.errors > 0 ? (
                      <CircleAlert
                        className="mt-0.5 size-4 shrink-0 text-danger"
                        aria-hidden="true"
                      />
                    ) : (
                      <CircleCheck
                        className="mt-0.5 size-4 shrink-0 text-success"
                        aria-hidden="true"
                      />
                    )}
                    <div className="flex min-w-0 flex-1 flex-col gap-1">
                      <p className="text-sm font-medium text-text">
                        {t('import.paste.batch', { n: b.index + 1 })}
                      </p>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                        <span>{t('import.paste.blocks', { count: formatCount(b.blocks) })}</span>
                        <Badge tone="success">
                          {t('import.paste.added', { count: formatCount(b.added) })}
                        </Badge>
                        {b.replaced > 0 && (
                          <Badge tone="accent">
                            {t('import.paste.replaced', { count: formatCount(b.replaced) })}
                          </Badge>
                        )}
                        {b.errors > 0 && (
                          <Badge tone="danger">
                            {t('import.paste.errors', { count: formatCount(b.errors) })}
                          </Badge>
                        )}
                      </div>
                      {b.keyConflicts.map((c) => (
                        <p key={`${c.key}|${c.newKey}`} className="text-xs text-warning">
                          {t('import.paste.keyConflict', {
                            key: c.key,
                            title: c.title,
                            existing: c.existingTitle,
                            newKey: c.newKey,
                          })}
                        </p>
                      ))}
                    </div>
                    <IconButton
                      size="sm"
                      variant="danger"
                      label={t('import.paste.remove', { n: b.index + 1 })}
                      icon={<Trash2 className="size-4" aria-hidden="true" />}
                      onClick={() => {
                        setToRemove(b);
                        setRemoveOpen(true);
                      }}
                    />
                  </div>
                  {raw && (
                    <details className="rounded-lg border border-border">
                      <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm text-text sm:min-h-9">
                        {t('import.paste.showRaw', { size: formatBytes(b.chars) })}
                      </summary>
                      <pre className="max-h-64 overflow-auto border-t border-border bg-surface-2 p-3 font-mono text-xs text-text">
                        {raw.text}
                      </pre>
                    </details>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {batches.length > 0 && (
          <p className="text-sm text-muted">{t('import.paste.replaceHint')}</p>
        )}
      </section>

      <ConfirmDialog
        open={removeOpen}
        onClose={() => setRemoveOpen(false)}
        title={t('import.paste.removeTitle', { n: (toRemove?.index ?? 0) + 1 })}
        message={t('import.paste.removeBody')}
        confirmLabel={t('import.paste.removeConfirm')}
        danger
        onConfirm={() => {
          if (toRemove) onRemove(toRemove.id);
        }}
      />
    </div>
  );
}
