import { ExternalLink, Paperclip } from 'lucide-react';
import type { OptionValue, PromptTemplate } from '../../../ai';
import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';
import { OptionsStep } from '../import/OptionsStep';
import { CLAUDE_URL, CopyButton } from '../import/PromptStep';

export interface PaperPromptStepProps {
  template: PromptTemplate;
  values: Record<string, OptionValue>;
  onOption: (key: string, value: OptionValue) => void;
  onResetOptions: () => void;
  prompt: string;
  /** Tên file PDF đã chọn ở bước 2: nhắc đính kèm đúng file đó. */
  fileName: string;
}

/**
 * Bước 3: tuỳ chọn của mẫu `pdf-exam-key` và prompt để gửi cho trợ lý AI kèm chính file PDF đã chọn.
 * Trợ lý trả bảng đáp án SVAF (chỉ đáp án theo số câu, không chép đề).
 */
export function PaperPromptStep({
  template,
  values,
  onOption,
  onResetOptions,
  prompt,
  fileName,
}: PaperPromptStepProps) {
  return (
    <div className="flex flex-col gap-6">
      <OptionsStep
        template={template}
        values={values}
        onChange={onOption}
        onReset={onResetOptions}
      />
      <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <CopyButton text={prompt} label={t('import.prompt.copy')} />
            <a
              href={CLAUDE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex h-11 items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-2 sm:h-(--control-h)"
            >
              <ExternalLink className="size-4" aria-hidden="true" />
              {t('import.prompt.openClaude')}
              <span className="sr-only">{t('content.opensInNewTab')}</span>
            </a>
          </div>
          <label htmlFor="paper-prompt" className="text-sm font-medium text-text">
            {t('import.prompt.label')}
          </label>
          <textarea
            id="paper-prompt"
            readOnly
            value={prompt}
            rows={14}
            onFocus={(e) => e.currentTarget.select()}
            className="min-h-64 w-full resize-y rounded-lg border border-border bg-surface-2 p-3 font-mono text-xs text-text outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
          <p className="text-xs text-muted">
            {t('import.prompt.chars', { count: formatCount(prompt.length) })}
          </p>
        </div>
        <aside className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 lg:w-80">
          <h4 className="text-base font-semibold text-text">{t('import.prompt.guideTitle')}</h4>
          <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm text-text">
            <li>{t('paperImport.prompt.guide1')}</li>
            <li>{t('paperImport.prompt.guide2', { name: fileName })}</li>
            <li>{t('paperImport.prompt.guide3')}</li>
            <li>{t('paperImport.prompt.guide4')}</li>
          </ol>
          <p className="flex items-start gap-2 rounded-lg bg-accent-soft p-3 text-sm text-text">
            <Paperclip className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
            <span>{template.attachHint}</span>
          </p>
        </aside>
      </div>
    </div>
  );
}
