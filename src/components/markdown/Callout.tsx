import { CircleAlert, Info, Lightbulb, MessageSquareWarning, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { t } from '../../i18n/t';
import type { TranslationKey } from '../../i18n/vi';
import { cx } from '../ui/cx';
import type { CalloutType } from './rehype';

// Viền và icon theo token màu; nền giữ bg-surface-2 để chữ đủ tương phản ở cả hai theme.
const STYLES: Record<
  CalloutType,
  { box: string; icon: string; Icon: typeof Info; title: TranslationKey }
> = {
  note: { box: 'border-accent', icon: 'text-accent', Icon: Info, title: 'reader.callout.note' },
  tip: {
    box: 'border-success',
    icon: 'text-success',
    Icon: Lightbulb,
    title: 'reader.callout.tip',
  },
  important: {
    box: 'border-accent',
    icon: 'text-accent',
    Icon: MessageSquareWarning,
    title: 'reader.callout.important',
  },
  warning: {
    box: 'border-warning',
    icon: 'text-warning',
    Icon: TriangleAlert,
    title: 'reader.callout.warning',
  },
  caution: {
    box: 'border-danger',
    icon: 'text-danger',
    Icon: CircleAlert,
    title: 'reader.callout.caution',
  },
};

export function isCalloutType(value: unknown): value is CalloutType {
  return typeof value === 'string' && Object.hasOwn(STYLES, value);
}

export function Callout({ type, children }: { type: CalloutType; children: ReactNode }) {
  const style = STYLES[type];
  const Icon = style.Icon;
  return (
    <aside
      data-callout={type}
      aria-label={t(style.title)}
      className={cx(
        'rounded-lg border-l-4 bg-surface-2 px-4 py-3 text-text [&>*+*]:mt-2',
        style.box,
      )}
    >
      <p className={cx('flex items-center gap-2 font-semibold', style.icon)}>
        <Icon className="size-4 shrink-0" aria-hidden="true" />
        <span>{t(style.title)}</span>
      </p>
      {children}
    </aside>
  );
}
