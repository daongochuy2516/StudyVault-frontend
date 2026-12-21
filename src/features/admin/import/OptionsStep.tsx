import { RotateCcw } from 'lucide-react';
import type { OptionValue, PromptTemplate, TemplateOption } from '../../../ai';
import { Button, Field, Select, Switch, TextField } from '../../../components/ui';
import { t } from '../../../i18n/t';

export interface OptionsStepProps {
  template: PromptTemplate;
  values: Record<string, OptionValue>;
  onChange: (key: string, value: OptionValue) => void;
  onReset: () => void;
}

/** Ô số còn đang gõ (chuỗi) hay đã ngoài phạm vi: báo ngay, prompt dùng giá trị mặc định. */
export function numberError(option: TemplateOption, raw: OptionValue | undefined): string | null {
  if (option.kind !== 'number' || raw === undefined) return null;
  const n = typeof raw === 'number' ? raw : Number(String(raw).trim());
  const ok = String(raw).trim() !== '' && Number.isInteger(n) && n >= option.min && n <= option.max;
  return ok ? null : t('import.options.range', { min: option.min, max: option.max });
}

/** Bước 2: form sinh từ khai báo `options` của mẫu (P3-12). Nhãn tuỳ chọn là nội dung của mẫu. */
export function OptionsStep({ template, values, onChange, onReset }: OptionsStepProps) {
  return (
    <div className="flex max-w-2xl flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted">
          {t('import.options.hint', { template: template.title })}
        </p>
        <Button
          variant="ghost"
          size="sm"
          icon={<RotateCcw className="size-4" aria-hidden="true" />}
          onClick={onReset}
        >
          {t('import.options.reset')}
        </Button>
      </div>
      {template.options.map((o) => {
        const value = values[o.key] ?? o.default;
        switch (o.kind) {
          case 'number':
            return (
              <TextField
                key={o.key}
                label={o.label}
                hint={o.hint ?? t('import.options.range', { min: o.min, max: o.max })}
                type="number"
                inputMode="numeric"
                min={o.min}
                max={o.max}
                step={o.step ?? 1}
                value={String(value)}
                onChange={(e) => onChange(o.key, e.target.value)}
                error={numberError(o, values[o.key])}
                className="max-w-40"
              />
            );
          case 'select':
            return (
              <Field key={o.key} label={o.label} hint={o.hint}>
                {(c) => (
                  <Select<string>
                    {...c}
                    options={o.choices.map((ch) => ({ value: ch.value, label: ch.label }))}
                    value={String(value)}
                    onChange={(v) => onChange(o.key, v)}
                  />
                )}
              </Field>
            );
          case 'boolean':
            return (
              <Switch
                key={o.key}
                checked={value === true}
                onChange={(v) => onChange(o.key, v)}
                label={o.label}
                description={o.hint}
              />
            );
          case 'text':
            return (
              <TextField
                key={o.key}
                label={o.label}
                hint={o.hint}
                placeholder={o.placeholder}
                maxLength={o.maxLength}
                value={String(value)}
                onChange={(e) => onChange(o.key, e.target.value)}
              />
            );
        }
      })}
    </div>
  );
}
