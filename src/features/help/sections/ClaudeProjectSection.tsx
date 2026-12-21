import { ExternalLink, FolderPlus } from 'lucide-react';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import { InstructionsDownload } from '../../admin/import/InstructionsDownload';
import { CLAUDE_URL } from '../../admin/import/PromptStep';
import { HelpSectionFrame, type HelpSectionProps } from './HelpSectionFrame';
import { HelpShot } from './HelpShot';

const PROJECT_STEPS: readonly TranslationKey[] = [
  'help.project.step1',
  'help.project.step2',
  'help.project.step3',
  'help.project.step4',
];

/** Mục "Claude Project": tải file hướng dẫn và cách dựng Project trên claude.ai. */
export function ClaudeProjectSection(props: HelpSectionProps) {
  return (
    <HelpSectionFrame
      {...props}
      headingId="help-project"
      icon={<FolderPlus className="size-5 text-accent" aria-hidden="true" />}
    >
      <p className="text-sm text-text">{t('help.project.intro')}</p>
      <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm text-text">
        {PROJECT_STEPS.map((key) => (
          <li key={key}>{t(key)}</li>
        ))}
      </ol>
      <HelpShot id="claude-project" alt={t('help.project.title')} />
      <div className="flex flex-wrap gap-2">
        <InstructionsDownload />
        <a
          href={CLAUDE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-11 items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-2 sm:h-10"
        >
          <ExternalLink className="size-4" aria-hidden="true" />
          {t('import.prompt.openClaude')}
          <span className="sr-only">{t('content.opensInNewTab')}</span>
        </a>
      </div>
      <p className="text-sm text-muted">{t('help.project.update')}</p>
    </HelpSectionFrame>
  );
}
