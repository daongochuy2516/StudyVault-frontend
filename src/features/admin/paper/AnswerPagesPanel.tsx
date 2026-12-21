import { CircleCheck, RotateCcw, Scissors, TriangleExclamationPoint } from 'lucide-react';
import { useState } from 'react';
import { Button, Checkbox, TextField } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';
import {
  PdfPageRemovalError,
  formatPageList,
  objectUrl,
  parsePageList,
  removePdfPages,
  type PaperPdf,
} from './paperPdf';

/**
 * Trang đáp án AI báo mà file sẽ tải lên vẫn còn (đếm theo file gốc). Trang ngoài file gốc không tính
 * (W_KEY_PAGE_RANGE đã báo; không bỏ được nên không được khoá bước Lưu).
 */
export function answerPagesLeft(answerPages: readonly number[], pdf: PaperPdf | null): number[] {
  const removed = new Set(pdf?.removed ?? []);
  const max = pdf?.originalPages ?? Number.POSITIVE_INFINITY;
  return answerPages.filter((p) => p >= 1 && p <= max && !removed.has(p));
}

export interface AnswerPagesPanelProps {
  pdf: PaperPdf;
  onPdf: (pdf: PaperPdf) => void;
  /** Trang đáp án / lời giải theo bảng đáp án ("answerPages", đếm theo file gốc). */
  answerPages: readonly number[];
  /** Người soạn đã xác nhận giữ các trang còn lại (không lộ đáp án). */
  confirmed: boolean;
  onConfirm: (value: boolean) => void;
}

/**
 * Trang đáp án trong file đề (W_KEY_ANSWER_PAGES, critique #12): người thi thấy nguyên file PDF, nên
 * trang có bảng đáp án / lời giải phải bỏ trước khi giao đề. Bỏ ngay trên máy bằng pdf-lib (tải lười),
 * luôn cắt từ file gốc nên đổi ý được; hoặc xác nhận giữ nguyên. Bước Lưu khoá tới khi xong một trong
 * hai.
 */
export function AnswerPagesPanel({
  pdf,
  onPdf,
  answerPages,
  confirmed,
  onConfirm,
}: AnswerPagesPanelProps) {
  const [text, setText] = useState(() =>
    formatPageList(
      [...pdf.removed, ...answerPages].filter((p) => p >= 1 && p <= pdf.originalPages),
    ),
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const left = answerPagesLeft(answerPages, pdf);
  const reported = answerPages.filter((p) => p >= 1 && p <= pdf.originalPages);
  const parsed = text.trim() === '' ? [] : parsePageList(text, pdf.originalPages);
  const fieldError =
    parsed === null
      ? t('paperImport.pages.invalid', { max: formatCount(pdf.originalPages) })
      : parsed.length >= pdf.originalPages
        ? t('paperImport.pages.allPages')
        : null;

  const apply = async (pages: number[]) => {
    setError(null);
    if (pages.length === 0) {
      onPdf({
        ...pdf,
        file: pdf.original,
        url: objectUrl(pdf.original),
        pages: pdf.originalPages,
        removed: [],
      });
      return;
    }
    setBusy(true);
    try {
      const file = await removePdfPages(pdf.original, pages);
      onPdf({
        ...pdf,
        file,
        url: objectUrl(file),
        pages: pdf.originalPages - pages.length,
        removed: pages,
      });
    } catch (err) {
      setError(
        err instanceof PdfPageRemovalError && err.reason === 'all_pages'
          ? t('paperImport.pages.allPages')
          : err instanceof PdfPageRemovalError && err.reason === 'unsafe'
            ? t('paperImport.pages.unsafe')
            : t('paperImport.pages.failed'),
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <section
      aria-labelledby="paper-pages-title"
      className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4"
    >
      <h4 id="paper-pages-title" className="text-base font-semibold text-text">
        {t('paperImport.pages.title')}
      </h4>
      {left.length > 0 ? (
        <p className="flex items-start gap-2 text-sm text-text" role="status">
          <TriangleExclamationPoint
            className="mt-0.5 size-4 shrink-0 text-warning"
            aria-hidden="true"
          />
          {t('paperImport.pages.warn', { pages: formatPageList(left) })}
        </p>
      ) : reported.length > 0 ? (
        <p className="flex items-start gap-2 text-sm text-success" role="status">
          <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('paperImport.pages.done', { pages: formatPageList(reported) })}
        </p>
      ) : (
        <p className="text-sm text-muted">{t('paperImport.pages.none')}</p>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
        <TextField
          label={t('paperImport.pages.field', { max: formatCount(pdf.originalPages) })}
          hint={t('paperImport.pages.fieldHint')}
          value={text}
          onChange={(e) => setText(e.target.value)}
          error={fieldError}
          disabled={busy}
          inputMode="numeric"
          fieldClassName="sm:w-72"
        />
        <div className="flex flex-wrap gap-2 sm:pt-6">
          <Button
            variant="secondary"
            icon={<Scissors className="size-4" aria-hidden="true" />}
            loading={busy}
            disabled={parsed === null || parsed.length === 0 || fieldError !== null}
            onClick={() => void apply(parsed ?? [])}
          >
            {t('paperImport.pages.remove')}
          </Button>
          {pdf.removed.length > 0 && (
            <Button
              variant="ghost"
              icon={<RotateCcw className="size-4" aria-hidden="true" />}
              disabled={busy}
              onClick={() => void apply([])}
            >
              {t('paperImport.pages.restore')}
            </Button>
          )}
        </div>
      </div>
      {pdf.removed.length > 0 && (
        <p className="text-sm text-muted" role="status">
          {t('paperImport.pages.result', {
            pages: formatCount(pdf.pages),
            removed: formatPageList(pdf.removed),
          })}
        </p>
      )}
      {error && (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      )}
      {left.length > 0 && (
        <Checkbox
          checked={confirmed}
          onChange={onConfirm}
          label={t('paperImport.pages.keep')}
          description={t('paperImport.pages.keepHint')}
        />
      )}
    </section>
  );
}
