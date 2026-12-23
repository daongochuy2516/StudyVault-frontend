import { Check } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { ScrollArea, cx } from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import { WIZARD_STEPS, type WizardStep } from './steps';

export const STEP_LABELS: Record<WizardStep, TranslationKey> = {
  template: 'import.step.template',
  options: 'import.step.options',
  prompt: 'import.step.prompt',
  paste: 'import.step.paste',
  check: 'import.step.check',
  preview: 'import.step.preview',
  save: 'import.step.save',
};

export interface StepBarProps {
  current: WizardStep;
  /** Lý do chưa vào được từng bước (khoá i18n); null = vào được. */
  blockers: Record<WizardStep, TranslationKey | null>;
  /** Bước đã làm xong (hiện dấu ✓). */
  completed: Record<WizardStep, boolean>;
  onSelect: (step: WizardStep) => void;
}

/**
 * Thanh bước 1–7. Trên điện thoại cuộn ngang, mỗi bước cao 44px; bước đang làm luôn được cuộn vào
 * khung. Bước chưa vào được vẫn focus được (aria-disabled) để bàn phím / trình đọc màn hình biết lý do.
 */
export function StepBar({ current, blockers, completed, onSelect }: StepBarProps) {
  const activeRef = useRef<HTMLButtonElement>(null);
  const shown = useRef<WizardStep | null>(null);
  useEffect(() => {
    if (shown.current === current) return;
    shown.current = current;
    // scrollIntoView không có trong jsdom nên gọi tuỳ chọn.
    activeRef.current?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
  });

  return (
    // `relative`: các span sr-only (position absolute) lấy khung cuộn này làm khối chứa, nếu không
    // chúng thoát khỏi overflow và kéo cả trang cuộn ngang ở 375px (bắt được ở P4-33).
    <ScrollArea
      as="nav"
      axis="x"
      aria-label={t('import.steps')}
      rootClassName="-mx-4"
      className="relative overflow-x-auto px-4"
    >
      <ol className="flex min-w-max gap-1">
        {WIZARD_STEPS.map((step, i) => {
          const active = step === current;
          const done = !active && completed[step];
          const blocker = active ? null : blockers[step];
          const reasonId = `import-step-reason-${step}`;
          return (
            <li key={step}>
              <button
                ref={active ? activeRef : undefined}
                type="button"
                aria-current={active ? 'step' : undefined}
                aria-disabled={blocker !== null ? true : undefined}
                aria-describedby={blocker ? reasonId : undefined}
                data-tooltip={blocker ? t(blocker) : undefined}
                onClick={() => {
                  if (blocker === null) onSelect(step);
                }}
                className={cx(
                  'inline-flex h-11 items-center gap-2 rounded-lg px-2.5 text-sm transition-colors aria-disabled:cursor-not-allowed aria-disabled:opacity-50 sm:h-9',
                  active
                    ? 'bg-accent-soft font-semibold text-accent'
                    : 'text-muted hover:bg-surface-2 hover:text-text',
                )}
              >
                <span
                  aria-hidden="true"
                  className={cx(
                    'flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-semibold',
                    active
                      ? 'bg-accent text-accent-fg'
                      : done
                        ? 'bg-success/15 text-success'
                        : 'bg-surface-2 text-muted',
                  )}
                >
                  {done ? <Check className="size-3.5" /> : i + 1}
                </span>
                <span className="whitespace-nowrap">{t(STEP_LABELS[step])}</span>
                {done && <span className="sr-only">{t('import.step.doneSr')}</span>}
              </button>
              {blocker && (
                <span id={reasonId} className="sr-only">
                  {t(blocker)}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </ScrollArea>
  );
}
