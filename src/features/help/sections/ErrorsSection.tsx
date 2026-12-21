import { TriangleExclamationPoint } from 'lucide-react';
import { ERROR_CODES } from '../../../formats';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import { HelpSectionFrame, type HelpSectionProps } from './HelpSectionFrame';

const WARNING_HELP: readonly { code: string; text: TranslationKey }[] = [
  { code: 'W_PREFIX', text: 'help.warning.W_PREFIX' },
  { code: 'W_LOCK_SUGGEST', text: 'help.warning.W_LOCK_SUGGEST' },
  { code: 'W_NUMBER_GAP', text: 'help.warning.W_NUMBER_GAP' },
  { code: 'W_LOW_CONFIDENCE', text: 'help.warning.W_LOW_CONFIDENCE' },
  { code: 'W_DUP_STEM', text: 'help.warning.W_DUP_STEM' },
  { code: 'W_ANSWER_SKEW', text: 'help.warning.W_ANSWER_SKEW' },
];

/** Mục "Lỗi thường gặp": giải thích mọi mã lỗi E_* và cảnh báo W_* của bộ kiểm tra nhập liệu. */
export function ErrorsSection(props: HelpSectionProps) {
  return (
    <HelpSectionFrame
      {...props}
      headingId="help-errors"
      icon={<TriangleExclamationPoint className="size-5 text-warning" aria-hidden="true" />}
    >
      <p className="text-sm text-text">{t('help.errors.intro')}</p>
      <dl className="flex flex-col gap-3">
        {ERROR_CODES.map((code) => (
          <div key={code} className="rounded-xl border border-border bg-surface p-3">
            <dt className="flex flex-wrap items-baseline gap-2">
              <code className="font-mono text-xs text-danger">{code}</code>
              <span className="text-sm font-medium text-text">
                {t(`help.error.${code}` as const)}
              </span>
            </dt>
            <dd className="mt-1 text-sm text-muted">{t(`help.errorFix.${code}` as const)}</dd>
          </div>
        ))}
      </dl>
      <h3 className="text-base font-semibold text-text">{t('help.warnings.title')}</h3>
      <dl className="flex flex-col gap-3">
        {WARNING_HELP.map((w) => (
          <div key={w.code} className="rounded-xl border border-border bg-surface p-3">
            <dt>
              <code className="font-mono text-xs text-warning">{w.code}</code>
            </dt>
            <dd className="mt-1 text-sm text-muted">{t(w.text)}</dd>
          </div>
        ))}
      </dl>
    </HelpSectionFrame>
  );
}
