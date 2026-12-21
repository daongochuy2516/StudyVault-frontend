import { useState } from 'react';
import { MarkdownView } from '../../../components/MarkdownView';
import { TextArea, cx } from '../../../components/ui';
import { t } from '../../../i18n/t';

export interface MarkdownFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string | null;
  required?: boolean;
  rows?: number;
  maxLength?: number;
}

/**
 * Ô Markdown của trình soạn câu: textarea + nút chuyển sang xem trước (render qua MarkdownView,
 * cùng bộ plugin với trang học). Phase 2 chưa dùng CodeMirror (xem báo cáo P2-51).
 */
export function MarkdownField({
  label,
  value,
  onChange,
  hint,
  error,
  required,
  rows = 4,
  maxLength,
}: MarkdownFieldProps) {
  const [preview, setPreview] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-end">
        <div className="inline-flex rounded-lg border border-border p-0.5" role="group">
          {[false, true].map((isPreview) => (
            <button
              key={String(isPreview)}
              type="button"
              aria-pressed={preview === isPreview}
              onClick={() => setPreview(isPreview)}
              className={cx(
                'inline-flex h-11 items-center rounded-md px-3 text-xs font-medium transition-colors sm:h-7',
                preview === isPreview ? 'bg-surface-2 text-text' : 'text-muted hover:text-text',
              )}
            >
              {t(isPreview ? 'quizAdmin.md.preview' : 'quizAdmin.md.write')}
              <span className="sr-only">{` · ${label}`}</span>
            </button>
          ))}
        </div>
      </div>
      {preview ? (
        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-medium text-text">{label}</p>
          <div className="min-h-24 rounded-lg border border-border bg-surface-2 px-3 py-2 text-sm">
            {value.trim() ? (
              <MarkdownView compact>{value}</MarkdownView>
            ) : (
              <p className="text-muted">{t('quizAdmin.md.empty')}</p>
            )}
          </div>
          {error && <p className="text-sm text-danger">{error}</p>}
        </div>
      ) : (
        <TextArea
          label={label}
          hint={hint}
          error={error}
          required={required}
          value={value}
          rows={rows}
          maxLength={maxLength}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}
