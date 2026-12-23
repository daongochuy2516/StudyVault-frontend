import { Check, Copy, ExternalLink, Lightbulb } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { withPreamble } from '../../../ai/onboarding';
import { Button, useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';
import type { TranslationKey } from '../../../i18n/vi';
import { copyText } from '../people/password';
import { AGENT_PATH } from '../onboarding/routes';
import { InstructionsDownload } from './InstructionsDownload';
import { SkillDownload } from './SkillDownload';

export const CLAUDE_URL = 'https://claude.ai/new';

const GUIDE: readonly TranslationKey[] = [
  'import.prompt.guide1',
  'import.prompt.guide2',
  'import.prompt.guide3',
  'import.prompt.guide4',
];

export interface PromptStepProps {
  prompt: string;
  attachHint: string;
  batchSize: number;
  /** Mẹo chia lô thay cho câu mặc định (mẫu bài học đếm theo mục, không theo câu). */
  batchTip?: string;
}

/** Nút Copy to: đổi thành "Đã copy" vài giây sau khi copy được. */
export function CopyButton({
  text,
  label,
  size = 'md',
}: {
  text: string;
  label: string;
  size?: 'sm' | 'md';
}) {
  const notify = useNotify();
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const onCopy = async () => {
    if (await copyText(text)) {
      setCopied(true);
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(() => setCopied(false), 2500);
    } else notify.error(t('import.prompt.copyFailed'));
  };

  return (
    <Button
      size={size}
      variant={copied ? 'secondary' : 'primary'}
      icon={
        copied ? (
          <Check className="size-4 text-success" aria-hidden="true" />
        ) : (
          <Copy className="size-4" aria-hidden="true" />
        )
      }
      onClick={() => void onCopy()}
      aria-live="polite"
    >
      {copied ? t('import.prompt.copied') : label}
    </Button>
  );
}

/**
 * Bước 3: xem prompt, Copy, hướng dẫn gửi cho Claude (P3-13). Prompt hiện và copy có lời dặn chung
 * AGENT_PREAMBLE ở đầu (D-54), như trang /admin/agent.
 */
export function PromptStep({ prompt: body, attachHint, batchSize, batchTip }: PromptStepProps) {
  const prompt = withPreamble(body);
  return (
    <div className="flex flex-col gap-5">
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
          <label htmlFor="import-prompt" className="text-sm font-medium text-text">
            {t('import.prompt.label')}
          </label>
          <textarea
            id="import-prompt"
            readOnly
            value={prompt}
            rows={14}
            onFocus={(e) => e.currentTarget.select()}
            className="min-h-64 w-full resize-y rounded-lg border border-border bg-surface-2 p-3 font-mono text-xs text-text outline-none focus-visible:ring-2 focus-visible:ring-accent"
          />
          <p className="text-xs text-muted">
            {t('import.prompt.chars', { count: formatCount(prompt.length) })}{' '}
            {t('onboarding.wizard.preamble')}
          </p>
        </div>

        <aside className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 lg:w-80">
          <h4 className="text-base font-semibold text-text">{t('import.prompt.guideTitle')}</h4>
          <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm text-text">
            {GUIDE.map((key) => (
              <li key={key}>{t(key, { attach: attachHint })}</li>
            ))}
          </ol>
          {/* P3-21: chỗ đặt ảnh minh hoạ cách đính kèm file trong Claude (chưa có ảnh). */}
          <p className="flex items-start gap-2 rounded-lg bg-accent-soft p-3 text-sm text-text">
            <Lightbulb className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
            <span>{batchTip ?? t('import.prompt.batchTip', { size: batchSize })}</span>
          </p>
        </aside>
      </div>

      <section
        aria-labelledby="import-project-title"
        className="flex flex-col gap-2 rounded-xl border border-border p-4"
      >
        <h4 id="import-project-title" className="text-base font-semibold text-text">
          {t('import.project.title')}
        </h4>
        <p className="text-sm text-muted">{t('import.project.body')}</p>
        <div className="flex flex-wrap gap-2">
          <InstructionsDownload />
          <SkillDownload />
        </div>
        <p className="text-sm text-muted">
          {t('onboarding.choices.agentHint')}{' '}
          <Link
            to={AGENT_PATH}
            className="inline-flex min-h-11 items-center font-medium text-accent underline-offset-2 hover:underline sm:min-h-0"
          >
            {t('onboarding.choices.agentLink')}
          </Link>
        </p>
      </section>
    </div>
  );
}
