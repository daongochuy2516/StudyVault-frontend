import { useLayoutEffect, useRef, useState } from 'react';
import { MarkdownView } from '../../../components/MarkdownView';
import { TextArea, cx } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { applyTextEdit } from '../lesson/BodyEditor';
import { insertImage } from '../lesson/editorTransforms';
import { InsertImageButton, type AssetPart, type EditorAssetContext } from './InsertImage';

export interface MarkdownFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  hint?: string;
  error?: string | null;
  required?: boolean;
  rows?: number;
  maxLength?: number;
  /** Có (trang soạn quiz): thanh công cụ có nút "Chèn ảnh" (tải ảnh riêng của quiz hoặc chọn ảnh có sẵn). */
  assetContext?: EditorAssetContext | null;
  /** Phần của câu (lời giải của quiz kín không chọn được ảnh dùng chung). */
  assetPart?: AssetPart;
}

/**
 * Ô Markdown của trình soạn câu: textarea + nút chuyển sang xem trước (render qua MarkdownView,
 * cùng bộ plugin với trang học, có Mermaid và ảnh `asset:`). Phase 2 chưa dùng CodeMirror (xem báo
 * cáo P2-51).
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
  assetContext,
  assetPart = 'stem',
}: MarkdownFieldProps) {
  const [preview, setPreview] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  // Giá trị mới nhất cho lần chèn sau khi tải ảnh xong (prop value lúc bấm nút có thể đã cũ).
  const valueRef = useRef(value);
  useLayoutEffect(() => {
    valueRef.current = value;
  }, [value]);

  // Chưa đặt con trỏ vào ô lần nào (vùng chọn mặc định 0): chèn ở cuối thay vì đầu ô.
  const focused = useRef(false);
  const getSelection = () => {
    const ta = textareaRef.current;
    const end = valueRef.current.length;
    return ta && focused.current
      ? { start: ta.selectionStart, end: ta.selectionEnd }
      : { start: end, end };
  };

  const onInsert = (name: string, selection: { start: number; end: number }) => {
    const current = valueRef.current;
    applyTextEdit(textareaRef.current, current, insertImage(current, selection, name), onChange);
  };

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center justify-end gap-1">
        {assetContext && (
          <InsertImageButton
            context={assetContext}
            part={assetPart}
            fieldLabel={label}
            getSelection={getSelection}
            onInsert={onInsert}
          />
        )}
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
              <MarkdownView compact diagrams>
                {value}
              </MarkdownView>
            ) : (
              <p className="text-muted">{t('quizAdmin.md.empty')}</p>
            )}
          </div>
          {error && <p className="text-sm text-danger">{error}</p>}
        </div>
      ) : (
        <TextArea
          ref={textareaRef}
          label={label}
          hint={hint}
          error={error}
          required={required}
          value={value}
          rows={rows}
          maxLength={maxLength}
          onFocus={() => {
            focused.current = true;
          }}
          onChange={(e) => onChange(e.target.value)}
        />
      )}
    </div>
  );
}
