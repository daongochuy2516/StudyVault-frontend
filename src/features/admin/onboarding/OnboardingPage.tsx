import { BookOpen, Check, FileDown, FileText, ListChecks } from 'lucide-react';
import { useMemo, useRef, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import {
  buildOnboardingPrompt,
  findGoal,
  goalTemplate,
  onboardingFileName,
  visibleOptions,
  type OnboardingGoal,
  type OnboardingGoalId,
} from '../../../ai/onboarding';
import type { OptionValue, TemplateOutput } from '../../../ai/templates/types';
import { usePromptOverrides } from '../../../api/prompts';
import { Badge, Button, cx, useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import { formatCount } from '../../../lib/format';
import { downloadText } from '../../quiz/util';
import { InstructionsDownload } from '../import/InstructionsDownload';
import { OptionsStep } from '../import/OptionsStep';
import { CopyButton } from '../import/PromptStep';
import { SkillDownload } from '../import/SkillDownload';
import { PageHeader } from '../people/PageHeader';
import { FallbackHint, NextStep } from './NextStep';
import { goalBodyKey, goalTitleKey } from './routes';

/** Mục tiêu theo nhóm, theo thứ tự hiển thị. */
const GROUPS: readonly {
  id: string;
  label: TranslationKey;
  icon: ReactNode;
  goals: readonly OnboardingGoalId[];
}[] = [
  {
    id: 'quiz',
    label: 'onboarding.group.quiz',
    icon: <ListChecks className="size-5 text-accent" aria-hidden="true" />,
    goals: ['quiz-extract', 'quiz-generate', 'quiz-solve'],
  },
  {
    id: 'lesson',
    label: 'onboarding.group.lesson',
    icon: <BookOpen className="size-5 text-accent" aria-hidden="true" />,
    goals: ['lesson-convert', 'lesson-solve-exam'],
  },
  {
    id: 'pdf',
    label: 'onboarding.group.pdf',
    icon: <FileText className="size-5 text-accent" aria-hidden="true" />,
    goals: ['paper-key', 'pdf-reading', 'pdf-exam'],
  },
];

const OUTPUT_LABEL: Record<TemplateOutput, TranslationKey> = {
  svqf: 'onboarding.output.svqf',
  svlf: 'onboarding.output.svlf',
  svaf: 'onboarding.output.svaf',
  pdf: 'onboarding.output.pdf',
};

const GUIDE: readonly TranslationKey[] = [
  'onboarding.guide.1',
  'onboarding.guide.2',
  'onboarding.guide.3',
  'onboarding.guide.4',
];

const TIPS: readonly TranslationKey[] = [
  'onboarding.tips.any',
  'onboarding.tips.claude',
  'onboarding.tips.chatgpt',
  'onboarding.tips.gemini',
  'onboarding.tips.long',
];

/**
 * /admin/agent (Phase 7, D-54): tạo prompt cho AI của người dùng, mọi nhà cung cấp. Mục tiêu nằm trên URL
 * (?goal=); tuỳ chọn, prompt và bước tiếp theo hiện khi đã chọn mục tiêu.
 */
export default function OnboardingPage() {
  const [params, setParams] = useSearchParams();
  const goal = findGoal(params.get('goal'));
  const workRef = useRef<HTMLDivElement>(null);

  const pick = (id: OnboardingGoalId) => {
    setParams({ goal: id }, { replace: true });
    // Thẻ mục tiêu chiếm cả màn hình điện thoại: đưa phần tuỳ chọn lên tầm mắt.
    requestAnimationFrame(() => workRef.current?.scrollIntoView?.({ block: 'start' }));
  };

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={t('onboarding.title')} subtitle={t('onboarding.intro')} />

      <section aria-labelledby="onboarding-goal" className="flex flex-col gap-4">
        <h3 id="onboarding-goal" className="text-base font-semibold text-text">
          {t('onboarding.step.goal')}
        </h3>
        {GROUPS.map((group) => (
          <div key={group.id} className="flex flex-col gap-2">
            <h4
              id={`onboarding-group-${group.id}`}
              className="flex items-center gap-2 text-sm font-semibold text-text"
            >
              {group.icon}
              {t(group.label)}
            </h4>
            <ul
              aria-labelledby={`onboarding-group-${group.id}`}
              className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
            >
              {group.goals.map((id) => {
                const active = goal?.id === id;
                return (
                  <li key={id} className="flex">
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => pick(id)}
                      className={cx(
                        'flex min-h-11 w-full flex-col items-start gap-2 rounded-xl border bg-surface p-4 text-left transition-colors hover:bg-surface-2',
                        active ? 'border-accent' : 'border-border',
                      )}
                    >
                      <span className="flex w-full items-center gap-2">
                        <span className="min-w-0 flex-1 text-base font-semibold text-text">
                          {t(goalTitleKey(id))}
                        </span>
                        <span
                          aria-hidden="true"
                          className={cx(
                            'flex size-6 shrink-0 items-center justify-center rounded-full border',
                            active ? 'border-accent bg-accent text-accent-fg' : 'border-border',
                          )}
                        >
                          {active && <Check className="size-4" />}
                        </span>
                      </span>
                      <span className="text-sm text-muted">{t(goalBodyKey(id))}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </section>

      <div ref={workRef} className="scroll-mt-20">
        {goal ? (
          <GoalWorkspace key={goal.id} goal={goal} />
        ) : (
          <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted">
            {t('onboarding.goal.pick')}
          </p>
        )}
      </div>
    </div>
  );
}

/** Tuỳ chọn, prompt và bước tiếp theo của một mục tiêu. Đổi mục tiêu thì khởi tạo lại (key). */
function GoalWorkspace({ goal }: { goal: OnboardingGoal }) {
  const notify = useNotify();
  const overrides = usePromptOverrides().data;
  const [values, setValues] = useState<Record<string, OptionValue>>({});
  const template = useMemo(() => goalTemplate(goal, overrides), [goal, overrides]);
  const formTemplate = useMemo(
    () => ({ ...template, options: visibleOptions(goal) }),
    [template, goal],
  );
  const prompt = useMemo(
    () => buildOnboardingPrompt(goal.id, values, overrides),
    [goal.id, values, overrides],
  );

  const onDownload = () => {
    if (!downloadText(onboardingFileName(goal.id), prompt.text, 'text/markdown')) {
      notify.error(t('onboarding.prompt.downloadFailed'));
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <section aria-labelledby="onboarding-options" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 id="onboarding-options" className="text-base font-semibold text-text">
            {t('onboarding.step.options')}
          </h3>
          <Badge tone="neutral">{t(OUTPUT_LABEL[goal.template.output])}</Badge>
        </div>
        {formTemplate.options.length > 0 && (
          <OptionsStep
            template={formTemplate}
            values={values}
            onChange={(key, value) => setValues((v) => ({ ...v, [key]: value }))}
            onReset={() => setValues({})}
          />
        )}
      </section>

      <section aria-labelledby="onboarding-prompt" className="flex flex-col gap-3">
        <h3 id="onboarding-prompt" className="text-base font-semibold text-text">
          {t('onboarding.step.prompt')}
        </h3>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <CopyButton text={prompt.text} label={t('onboarding.prompt.copy')} />
              <Button
                variant="secondary"
                icon={<FileDown className="size-4" aria-hidden="true" />}
                onClick={onDownload}
              >
                {t('onboarding.prompt.download')}
              </Button>
            </div>
            {prompt.overrideSkipped && (
              <p className="rounded-lg border border-warning/40 bg-warning/10 p-3 text-sm text-text">
                {t('onboarding.prompt.overrideSkipped')}
              </p>
            )}
            <label htmlFor="onboarding-prompt-text" className="text-sm font-medium text-text">
              {t('onboarding.prompt.label')}
            </label>
            <textarea
              id="onboarding-prompt-text"
              readOnly
              value={prompt.text}
              rows={14}
              onFocus={(e) => e.currentTarget.select()}
              className="min-h-64 w-full resize-y rounded-lg border border-border bg-surface-2 p-3 font-mono text-xs text-text outline-none focus-visible:ring-2 focus-visible:ring-accent"
            />
            <p className="text-xs text-muted">
              {t('onboarding.prompt.chars', { count: formatCount(prompt.text.length) })}
            </p>
          </div>

          <aside className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4 lg:w-80">
            <h4 className="text-base font-semibold text-text">{t('onboarding.guide.title')}</h4>
            <ol className="flex list-decimal flex-col gap-2 pl-5 text-sm text-text">
              {GUIDE.map((key) => (
                <li key={key}>{t(key, { attach: template.attachHint })}</li>
              ))}
            </ol>
            <details className="rounded-lg border border-border">
              <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm font-medium text-text sm:min-h-9">
                {t('onboarding.tips.title')}
              </summary>
              <ul className="flex list-disc flex-col gap-2 border-t border-border py-3 pr-3 pl-8 text-sm text-text">
                {TIPS.map((key) => (
                  <li key={key}>{t(key)}</li>
                ))}
              </ul>
            </details>
          </aside>
        </div>

        <div className="flex flex-col gap-2 rounded-xl border border-border p-4">
          <h4 className="text-base font-semibold text-text">{t('onboarding.reuse.title')}</h4>
          <p className="text-sm text-muted">{t('onboarding.reuse.body')}</p>
          <div className="flex flex-wrap gap-2">
            <InstructionsDownload />
            <SkillDownload />
          </div>
        </div>
      </section>

      <section aria-labelledby="onboarding-next" className="flex flex-col gap-3">
        <h3 id="onboarding-next" className="text-base font-semibold text-text">
          {t('onboarding.step.next')}
        </h3>
        <NextStep goal={goal} />
        {goal.fallback && <FallbackHint fallback={goal.fallback} />}
      </section>
    </div>
  );
}
