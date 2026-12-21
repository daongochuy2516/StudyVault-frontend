import { Bot } from 'lucide-react';
import { ButtonLink } from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import { AGENT_PATH } from '../../admin/onboarding/routes';
import { HelpSectionFrame, type HelpSectionProps } from './HelpSectionFrame';

const STEPS: readonly TranslationKey[] = [
  'help.agent.step1',
  'help.agent.step2',
  'help.agent.step3',
  'help.agent.step4',
];

/** Mục "Dùng AI của bạn" (Phase 7, D-54): trang /admin/agent tạo prompt cho mọi trợ lý AI. */
export function AgentSection(props: HelpSectionProps) {
  return (
    <HelpSectionFrame
      {...props}
      headingId="help-agent"
      icon={<Bot className="size-5 text-accent" aria-hidden="true" />}
    >
      <p className="text-sm text-text">{t('help.agent.intro')}</p>
      <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm text-text">
        {STEPS.map((key) => (
          <li key={key}>{t(key)}</li>
        ))}
      </ol>
      <p className="text-sm text-muted">{t('help.agent.pdf')}</p>
      <p className="text-sm text-muted">{t('help.agent.preamble')}</p>
      <ButtonLink to={AGENT_PATH} variant="secondary" className="w-fit">
        {t('help.agent.open')}
      </ButtonLink>
    </HelpSectionFrame>
  );
}
