import { CircleAlert, CircleCheck, ClipboardPaste, Plus, Trash2 } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Badge, Button, ConfirmDialog, IconButton } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatBytes, formatCount } from '../../../lib/format';
import { MAX_BATCHES, MAX_BATCH_CHARS, type PastedBatch } from './draft';
import { analyzeLessonBatches, type LessonAnalysis, type LessonBatchReport } from './lessonAnalyze';

const DEBOUNCE_MS = 300;

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const h = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(h);
  }, [value, ms]);
  return debounced;
}

export interface LessonPasteStepProps {
  text: string;
  onText: (text: string) => void;
  batches: readonly PastedBatch[];
  analysis: LessonAnalysis;
  onAdd: (text: string) => void;
  onRemove: (id: string) => void;
}

/** Bước 4 với mẫu bài học: dán từng lô SVLF (khối ````markdown), 07 §2.6. */
export function LessonPasteStep({
  text,
  onText,
  batches,
  analysis,
  onAdd,
  onRemove,
}: LessonPasteStepProps) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const [toRemove, setToRemove] = useState<LessonBatchReport | null>(null);
  const [removeOpen, setRemoveOpen] = useState(false);
  const pending = useDebounced(text, DEBOUNCE_MS);
  const tooLarge = text.length > MAX_BATCH_CHARS;
  const full = batches.length >= MAX_BATCHES;

  // Kiểm thử ngay phần đang dán (nối sau các lô đã có, như khi bấm "Thêm lô").
  const live = useMemo(
    () =>
      pending.trim() === '' || pending.length > MAX_BATCH_CHARS
        ? null
        : analyzeLessonBatches([...batches, { id: 'pending', text: pending, seq: 0 }]),
    [pending, batches],
  );

  const add = () => {
    if (text.trim() === '' || tooLarge || full) return;
    onAdd(text);
    onText('');
    textareaRef.current?.focus();
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-2">
        <label htmlFor="import-paste" className="text-sm font-medium text-text">
          {t('import.paste.label')}
        </label>
        <p id="import-paste-hint" className="text-sm text-muted">
          {t('importLesson.paste.hint')}
        </p>
        <textarea
          ref={textareaRef}
          id="import-paste"
          aria-describedby="import-paste-hint import-paste-status"
          value={text}
          onChange={(e) => onText(e.target.value)}
          rows={12}
          spellCheck={false}
          placeholder={t('importLesson.paste.placeholder')}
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
                {live.doc
                  ? t('importLesson.paste.live', {
                      title: live.doc.frontMatter.title,
                      sections: formatCount(live.result.toc.length),
                      minutes: formatCount(live.result.readingMinutes),
                    })
                  : t('importLesson.paste.liveErrors', {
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
              const bad = b.empty || b.frontMatterDiffers;
              return (
                <li
                  key={b.id}
                  className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-3"
                >
                  <div className="flex items-start gap-3">
                    {bad ? (
                      <CircleAlert
                        className="mt-0.5 size-4 shrink-0 text-warning"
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
                        <span>
                          {b.blocks > 0
                            ? t('importLesson.paste.blocks', { count: formatCount(b.blocks) })
                            : t('importLesson.paste.noBlock')}
                        </span>
                        {b.empty && <Badge tone="warning">{t('importLesson.paste.empty')}</Badge>}
                      </div>
                      {b.frontMatterDiffers && (
                        <p className="text-xs text-warning">
                          {t('importLesson.paste.frontMatterDiffers')}
                        </p>
                      )}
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
          <p className="text-sm text-muted">{t('importLesson.paste.order')}</p>
        )}
      </section>

      <ConfirmDialog
        open={removeOpen}
        onClose={() => setRemoveOpen(false)}
        title={t('import.paste.removeTitle', { n: (toRemove?.index ?? 0) + 1 })}
        message={t('importLesson.paste.removeBody')}
        confirmLabel={t('import.paste.removeConfirm')}
        danger
        onConfirm={() => {
          if (toRemove) onRemove(toRemove.id);
        }}
      />
    </div>
  );
}
