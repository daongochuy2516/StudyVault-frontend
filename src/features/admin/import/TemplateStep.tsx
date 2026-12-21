import { Check, Paperclip } from 'lucide-react';
import {
  LESSON_TEMPLATES,
  QUIZ_TEMPLATES,
  type PromptTemplate,
  type TemplateId,
} from '../../../ai';
import { cx } from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';

/** Mẫu quiz (SVQF) và mẫu bài học (SVLF, P4-21) hiện thành hai nhóm. */
const GROUPS: readonly {
  id: string;
  label: TranslationKey;
  templates: readonly PromptTemplate[];
}[] = [
  { id: 'quiz', label: 'importLesson.template.quizGroup', templates: QUIZ_TEMPLATES },
  { id: 'lesson', label: 'importLesson.template.lessonGroup', templates: LESSON_TEMPLATES },
];

export interface TemplateStepProps {
  selected: TemplateId | null;
  onSelect: (id: TemplateId) => void;
  onSkipToPaste: () => void;
}

/** Bước 1: chọn mẫu prompt (P3-11). Tên, mô tả, ví dụ của mẫu là nội dung, không qua t(). */
export function TemplateStep({ selected, onSelect, onSkipToPaste }: TemplateStepProps) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">{t('import.template.hint')}</p>
      {GROUPS.map((group) => (
        <section key={group.id} className="flex flex-col gap-2">
          <h4
            id={`import-template-group-${group.id}`}
            className="text-base font-semibold text-text"
          >
            {t(group.label)}
          </h4>
          <ul
            className="grid grid-cols-1 gap-3 lg:grid-cols-3"
            aria-labelledby={`import-template-group-${group.id}`}
          >
            {group.templates.map((tpl) => {
              const active = tpl.id === selected;
              return (
                <li
                  key={tpl.id}
                  className={cx(
                    'flex min-w-0 flex-col gap-3 rounded-xl border bg-surface p-4',
                    active ? 'border-accent' : 'border-border',
                  )}
                >
                  <button
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelect(tpl.id)}
                    className="flex min-h-11 flex-col items-start gap-2 rounded-lg text-left"
                  >
                    <span className="flex w-full items-center gap-2">
                      <span className="min-w-0 flex-1 text-base font-semibold text-text">
                        {tpl.title}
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
                    <span className="text-sm text-muted">{tpl.description}</span>
                    <span className="flex items-start gap-2 text-sm text-text">
                      <Paperclip className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
                      {tpl.attachHint}
                    </span>
                  </button>
                  <details className="rounded-lg border border-border">
                    <summary className="flex min-h-11 cursor-pointer items-center px-3 text-sm text-text sm:min-h-9">
                      {t('import.template.example')}
                    </summary>
                    <pre className="max-h-72 overflow-auto border-t border-border bg-surface-2 p-3 font-mono text-xs text-text">
                      {tpl.example}
                    </pre>
                  </details>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
      <p className="text-sm text-muted">
        {t('import.template.projectHint')}{' '}
        <button
          type="button"
          onClick={onSkipToPaste}
          className="inline-flex min-h-11 items-center font-medium text-accent underline-offset-2 hover:underline sm:min-h-0"
        >
          {t('import.template.skip')}
        </button>
      </p>
    </div>
  );
}
