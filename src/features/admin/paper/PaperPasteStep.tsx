import { CircleAlert, CircleCheck, ClipboardPaste, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Badge, Button, ConfirmDialog, IconButton } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatBytes, formatCount } from '../../../lib/format';
import { analyzeBatches, type Analysis, type BatchReport } from '../import/analyze';
import { MAX_BATCHES, MAX_BATCH_CHARS, type PastedBatch } from '../import/draft';

const DEBOUNCE_MS = 300;

/** Có lô là bộ câu hỏi SVQF (dán nhầm kết quả của mẫu quiz): gợi ý dùng trình nhập quiz thường. */
export function pastedQuizFormat(analysis: Analysis): boolean {
  return analysis.errors.some((e) => e.code === 'E_FORMAT' && e.params?.reason === 'quiz');
}

export interface PaperPasteStepProps {
  text: string;
  onText: (text: string) => void;
  batches: readonly PastedBatch[];
  analysis: Analysis;
  onAdd: (text: string) => void;
  onRemove: (id: string) => void;
}

/** Bước 4: dán bảng đáp án SVAF trợ lý AI trả về (một hay nhiều lô). */
export function PaperPasteStep({
  text,
  onText,
  batches,
  analysis,
  onAdd,
  onRemove,
}: PaperPasteStepProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [toRemove, setToRemove] = useState<BatchReport | null>(null);
  const [pending, setPending] = useState(text);
  useEffect(() => {
    const h = window.setTimeout(() => setPending(text), DEBOUNCE_MS);
    return () => window.clearTimeout(h);
  }, [text]);
  const tooLarge = text.length > MAX_BATCH_CHARS;
  const full = batches.length >= MAX_BATCHES;

  const live = useMemo(
    () =>
      pending.trim() === '' || pending.length > MAX_BATCH_CHARS
        ? null
        : analyzeBatches([{ id: 'pending', text: pending, seq: 0 }], [], { format: 'svaf' }),
    [pending],
  );

  const add = () => {
    if (text.trim() === '' || tooLarge || full) return;
    onAdd(text);
    onText('');
    textareaRef.current?.focus();
  };

  const quizPasted = pastedQuizFormat(analysis) || (live !== null && pastedQuizFormat(live));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <label htmlFor="paper-paste" className="text-sm font-medium text-text">
          {t('paperImport.paste.label')}
        </label>
        <p className="text-sm text-muted">{t('paperImport.paste.hint')}</p>
        <textarea
          ref={textareaRef}
          id="paper-paste"
          value={text}
          onChange={(e) => onText(e.target.value)}
          rows={10}
          placeholder={t('paperImport.paste.placeholder')}
          className="min-h-48 w-full resize-y rounded-lg border border-border bg-surface p-3 font-mono text-xs text-text outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted" role="status">
            {tooLarge ? (
              <span className="text-danger">
                {t('import.paste.tooLarge', { max: formatBytes(MAX_BATCH_CHARS) })}
              </span>
            ) : full ? (
              <span className="text-danger">{t('import.paste.tooMany', { max: MAX_BATCHES })}</span>
            ) : live ? (
              t('paperImport.paste.live', {
                count: formatCount(live.questionCount),
                errors: formatCount(live.errors.length),
              })
            ) : null}
          </p>
          <Button
            onClick={add}
            disabled={text.trim() === '' || tooLarge || full}
            icon={<Plus className="size-4" aria-hidden="true" />}
          >
            {t('import.paste.add')}
          </Button>
        </div>
      </div>

      {quizPasted && (
        <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-text">
          <CircleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
          <span>
            {t('paperImport.paste.quizHint')}{' '}
            <Link to="/admin/import" className="font-medium text-accent underline">
              {t('paperImport.paste.quizLink')}
            </Link>
          </span>
        </p>
      )}

      <section aria-labelledby="paper-batches-title" className="flex flex-col gap-2">
        <h4 id="paper-batches-title" className="text-base font-semibold text-text">
          {t('import.paste.batches', { count: formatCount(batches.length) })}
        </h4>
        {analysis.batches.length === 0 ? (
          <p className="flex items-center gap-2 rounded-xl border border-dashed border-border p-4 text-sm text-muted">
            <ClipboardPaste className="size-4 shrink-0" aria-hidden="true" />
            {t('import.paste.empty')}
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {analysis.batches.map((b) => (
              <li
                key={b.id}
                className="flex items-center gap-3 rounded-xl border border-border bg-surface p-3"
              >
                {b.errors > 0 ? (
                  <CircleAlert className="size-5 shrink-0 text-danger" aria-hidden="true" />
                ) : (
                  <CircleCheck className="size-5 shrink-0 text-success" aria-hidden="true" />
                )}
                <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 text-sm">
                  <span className="font-medium text-text">
                    {t('import.paste.batch', { n: b.index + 1 })}
                  </span>
                  <span className="text-muted">
                    {t('import.paste.added', { count: formatCount(b.added) })}
                  </span>
                  {b.replaced > 0 && (
                    <span className="text-muted">
                      {t('import.paste.replaced', { count: formatCount(b.replaced) })}
                    </span>
                  )}
                  {b.errors > 0 && (
                    <Badge tone="danger">
                      {t('import.paste.errors', { count: formatCount(b.errors) })}
                    </Badge>
                  )}
                </div>
                <IconButton
                  label={t('import.paste.remove', { n: b.index + 1 })}
                  icon={<Trash2 className="size-4" aria-hidden="true" />}
                  onClick={() => setToRemove(b)}
                />
              </li>
            ))}
          </ul>
        )}
        {batches.length > 0 && (
          <p className="text-sm text-muted">{t('paperImport.paste.replaceHint')}</p>
        )}
      </section>

      <ConfirmDialog
        open={toRemove !== null}
        onClose={() => setToRemove(null)}
        title={t('import.paste.removeTitle', { n: (toRemove?.index ?? 0) + 1 })}
        message={t('import.paste.removeBody')}
        confirmLabel={t('import.paste.removeConfirm')}
        danger
        onConfirm={() => {
          if (toRemove) onRemove(toRemove.id);
          setToRemove(null);
        }}
      />
    </div>
  );
}
