import { ExternalLink, PackageOpen } from 'lucide-react';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import { CLAUDE_URL } from '../../admin/import/PromptStep';
import { SkillDownload } from '../../admin/import/SkillDownload';
import { HelpSectionFrame, type HelpSectionProps } from './HelpSectionFrame';

const SKILL_STEPS: readonly TranslationKey[] = [
  'help.skill.step1',
  'help.skill.step2',
  'help.skill.step3',
  'help.skill.step4',
];

/** Mục "Claude Skill" (P6-25): tải gói skill và cài trên claude.ai. */
export function ClaudeSkillSection(props: HelpSectionProps) {
  return (
    <HelpSectionFrame
      {...props}
      headingId="help-skill"
      icon={<PackageOpen className="size-5 text-accent" aria-hidden="true" />}
    >
      <p className="text-sm text-text">{t('help.skill.intro')}</p>
      <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm text-text">
        {SKILL_STEPS.map((key) => (
          <li key={key}>{t(key)}</li>
        ))}
      </ol>
      <p className="text-sm text-muted">{t('help.skill.update')}</p>
      <p className="text-sm text-muted">{t('help.skill.vsProject')}</p>
      <div className="flex flex-wrap gap-2">
        <SkillDownload />
        <a
          href={CLAUDE_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-11 items-center gap-2 rounded-lg border border-border bg-surface px-4 text-sm font-medium text-text transition-colors hover:bg-surface-2 sm:h-10"
        >
          <ExternalLink className="size-4" aria-hidden="true" />
          {t('import.prompt.openClaude')}
        </a>
      </div>
    </HelpSectionFrame>
  );
}
