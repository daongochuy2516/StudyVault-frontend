import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Button, Modal, Switch } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';
import type { Analysis } from './analyze';
import { fixPromptParts } from './editing';
import { CopyButton } from './PromptStep';

export interface FixPromptModalProps {
  open: boolean;
  onClose: () => void;
  analysis: Analysis;
  onGoPaste: () => void;
}

/**
 * "Tạo prompt sửa lỗi" (08 §4.7): mỗi prompt tối đa 50 lỗi; còn nữa thì sang prompt tiếp theo sau
 * khi đã dán kết quả của prompt trước.
 */
export function FixPromptModal({ open, onClose, analysis, onGoPaste }: FixPromptModalProps) {
  const [withWarnings, setWithWarnings] = useState(analysis.errors.length === 0);
  const [page, setPage] = useState(0);
  const parts = useMemo(() => fixPromptParts(analysis, withWarnings), [analysis, withWarnings]);
  const index = Math.min(page, Math.max(0, parts.length - 1));
  const part = parts[index];

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={t('import.fix.title')}
      description={t('import.fix.hint')}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose}>
            {t('import.fix.close')}
          </Button>
          <Button variant="secondary" onClick={onGoPaste}>
            {t('import.fix.goPaste')}
          </Button>
          {part && <CopyButton text={part.text} label={t('import.fix.copy')} />}
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Switch
          checked={withWarnings}
          onChange={(v) => {
            setWithWarnings(v);
            setPage(0);
          }}
          label={t('import.fix.withWarnings')}
          description={t('import.fix.withWarningsHint')}
        />
        {part ? (
          <>
            {parts.length > 1 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-accent-soft p-3 text-sm text-text">
                <span>
                  {t('import.fix.part', {
                    n: index + 1,
                    total: parts.length,
                    count: formatCount(part.included.length),
                    remaining: formatCount(part.remaining.length),
                  })}
                </span>
                <span className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={<ChevronLeft className="size-4" aria-hidden="true" />}
                    disabled={index === 0}
                    onClick={() => setPage(index - 1)}
                  >
                    {t('import.fix.prev')}
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={index >= parts.length - 1}
                    onClick={() => setPage(index + 1)}
                  >
                    {t('import.fix.next')}
                    <ChevronRight className="size-4" aria-hidden="true" />
                  </Button>
                </span>
              </div>
            )}
            <label htmlFor="import-fix-prompt" className="sr-only">
              {t('import.fix.title')}
            </label>
            <textarea
              id="import-fix-prompt"
              readOnly
              value={part.text}
              rows={14}
              onFocus={(e) => e.currentTarget.select()}
              className="min-h-64 w-full resize-y rounded-lg border border-border bg-surface-2 p-3 font-mono text-xs text-text outline-none focus-visible:ring-2 focus-visible:ring-accent"
            />
          </>
        ) : (
          <p className="text-sm text-muted">{t('import.fix.nothing')}</p>
        )}
      </div>
    </Modal>
  );
}
