import { Bold, Code, Heading, ImagePlus, Italic, MessageSquareQuote, Sigma } from 'lucide-react';
import {
  useRef,
  useState,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
  type RefObject,
} from 'react';
import { IconButton, Spinner, cx } from '../../../components/ui';
import { t } from '../../../i18n/t';
import {
  applyEdit,
  toolbarEdit,
  type Placeholders,
  type TextEdit,
  type ToolbarAction,
} from './editorTransforms';
import { filesFromTransfer } from './imageUpload';

export function placeholders(): Placeholders {
  return {
    bold: t('lessonAdmin.ph.bold'),
    italic: t('lessonAdmin.ph.italic'),
    heading: t('lessonAdmin.ph.heading'),
    formula: t('lessonAdmin.ph.formula'),
    code: t('lessonAdmin.ph.code'),
    callout: t('lessonAdmin.ph.callout'),
  };
}

/**
 * Áp một lần sửa lên textarea. Dùng execCommand('insertText') để trình duyệt ghi vào lịch sử hoàn
 * tác (Ctrl Z); trình duyệt không hỗ trợ (hoặc jsdom) thì đặt giá trị qua onChange.
 */
export function applyTextEdit(
  textarea: HTMLTextAreaElement | null,
  value: string,
  edit: TextEdit,
  onChange: (value: string) => void,
) {
  const expected = applyEdit(value, edit);
  if (!textarea) {
    onChange(expected);
    return;
  }
  textarea.focus();
  textarea.setSelectionRange(edit.from, edit.to);
  let ok = false;
  try {
    ok =
      typeof document.execCommand === 'function' &&
      (edit.insert === ''
        ? document.execCommand('delete', false)
        : document.execCommand('insertText', false, edit.insert));
  } catch {
    ok = false;
  }
  if (!ok || textarea.value !== expected) onChange(expected);
  // Đặt vùng chọn sau khi React vẽ lại giá trị mới.
  requestAnimationFrame(() => {
    if (document.activeElement === textarea) textarea.setSelectionRange(edit.selStart, edit.selEnd);
  });
}

const TOOLS: readonly {
  action: ToolbarAction;
  icon: typeof Bold;
  label: Parameters<typeof t>[0];
}[] = [
  { action: 'bold', icon: Bold, label: 'lessonAdmin.tool.bold' },
  { action: 'italic', icon: Italic, label: 'lessonAdmin.tool.italic' },
  { action: 'heading', icon: Heading, label: 'lessonAdmin.tool.heading' },
  { action: 'formula', icon: Sigma, label: 'lessonAdmin.tool.formula' },
  { action: 'code', icon: Code, label: 'lessonAdmin.tool.code' },
  { action: 'callout', icon: MessageSquareQuote, label: 'lessonAdmin.tool.callout' },
];

export interface BodyEditorProps {
  value: string;
  onChange: (value: string) => void;
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  onScroll?: () => void;
  /** Ảnh dán / thả / chọn từ máy. */
  onFiles: (files: File[]) => void;
  /** Tên ảnh đang tải lên. */
  uploading: readonly string[];
  error?: string | null;
  /** Khoá ô soạn (vd. đang hỏi khôi phục bản nháp). */
  disabled?: boolean;
  className?: string;
}

/** Ô soạn thân bài: thanh công cụ nhỏ + textarea (D-29: không CodeMirror), dán / thả ảnh. */
export function BodyEditor({
  value,
  onChange,
  textareaRef,
  onScroll,
  onFiles,
  uploading,
  error,
  disabled = false,
  className,
}: BodyEditorProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const run = (action: ToolbarAction) => {
    const ta = textareaRef.current;
    const sel = ta
      ? { start: ta.selectionStart, end: ta.selectionEnd }
      : { start: value.length, end: value.length };
    applyTextEdit(ta, value, toolbarEdit(action, value, sel, placeholders()), onChange);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const key = e.key.toLowerCase();
    // Ctrl S do trang soạn bắt ở window (lưu được từ mọi ô).
    if (key === 'b' || key === 'i') {
      e.preventDefault();
      run(key === 'b' ? 'bold' : 'italic');
    }
  };

  const onPaste = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    // Word / Excel / PowerPoint chép chữ kèm luôn ảnh chụp vùng chọn: có chữ thì dán chữ. ("Sao
    // chép ảnh" từ trình duyệt chỉ có text/html + ảnh, không có text/plain, vẫn nhận là ảnh.)
    if (e.clipboardData.getData('text/plain').trim() !== '') return;
    const files = filesFromTransfer(e.clipboardData).filter((f) => f.type.startsWith('image/'));
    if (files.length === 0) return;
    e.preventDefault();
    onFiles(files);
  };

  const hasFiles = (e: DragEvent) => Array.from(e.dataTransfer?.types ?? []).includes('Files');
  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    if (disabled || !hasFiles(e)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    if (!dragging) setDragging(true);
  };
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    setDragging(false);
    if (disabled) return;
    const files = filesFromTransfer(e.dataTransfer);
    if (files.length === 0) return;
    e.preventDefault();
    onFiles(files);
  };

  return (
    // fieldset: `disabled` khoá luôn textarea, nút công cụ và ô chọn ảnh.
    <fieldset disabled={disabled} className={cx('flex min-h-0 min-w-0 flex-col gap-2', className)}>
      <div
        role="toolbar"
        aria-label={t('lessonAdmin.toolbar')}
        aria-controls="lesson-body"
        className="flex flex-wrap items-center gap-1 rounded-lg border border-border bg-surface p-1"
      >
        {TOOLS.map(({ action, icon: Icon, label }) => (
          <IconButton
            key={action}
            size="sm"
            label={t(label)}
            icon={<Icon className="size-4" aria-hidden="true" />}
            // Giữ vùng chọn của textarea khi bấm nút.
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => run(action)}
          />
        ))}
        <IconButton
          size="sm"
          label={t('lessonAdmin.tool.image')}
          icon={<ImagePlus className="size-4" aria-hidden="true" />}
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => fileRef.current?.click()}
        />
        <input
          ref={fileRef}
          type="file"
          accept="image/png,image/jpeg,image/webp,image/gif,image/avif"
          multiple
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = '';
            if (files.length > 0) onFiles(files);
          }}
        />
        {uploading.length > 0 && (
          <span
            className="ml-auto inline-flex items-center gap-2 px-2 text-xs text-muted"
            role="status"
          >
            <Spinner size="sm" />
            {t('lessonAdmin.uploading', { count: uploading.length })}
          </span>
        )}
      </div>
      <div
        className="relative flex min-h-0 flex-1 flex-col"
        onDragOver={onDragOver}
        onDragLeave={() => setDragging(false)}
        onDrop={onDrop}
      >
        <label htmlFor="lesson-body" className="sr-only">
          {t('lessonAdmin.body')}
        </label>
        <textarea
          ref={textareaRef}
          id="lesson-body"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          onScroll={onScroll}
          spellCheck={false}
          aria-describedby="lesson-body-hint"
          aria-invalid={error ? true : undefined}
          placeholder={t('lessonAdmin.bodyPlaceholder')}
          className={cx(
            'min-h-[60vh] w-full flex-1 resize-none rounded-lg border bg-surface p-3 font-mono text-sm leading-6 text-text outline-none placeholder:text-muted focus-visible:ring-2 focus-visible:ring-accent disabled:opacity-60 lg:min-h-0',
            error ? 'border-danger' : 'border-border',
          )}
        />
        {dragging && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center rounded-lg border-2 border-dashed border-accent bg-accent-soft text-sm font-medium text-accent">
            {t('lessonAdmin.dropHere')}
          </div>
        )}
      </div>
      <p id="lesson-body-hint" className="text-xs text-muted">
        {t('lessonAdmin.bodyHint')}
      </p>
      {error && (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      )}
    </fieldset>
  );
}
