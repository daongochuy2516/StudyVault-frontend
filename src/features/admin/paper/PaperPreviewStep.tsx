import { FileText } from 'lucide-react';
import { useRef, useState } from 'react';
import type { PdfPageRequest } from '../../../components/pdf/PdfViewer';
import { OPTION_LETTERS, labelFromStem, pageFromSourceRef } from '../../../formats';
import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';
import type { ImportPayload, ImportQuestion } from '../../quiz/types';
import { LocalPdfViewer } from './PaperPdfStep';
import type { PaperPdf } from './paperPdf';

/** Đáp án của một câu bảng đáp án để người soạn đối chiếu: "B", "A, C", "Đúng", "0,5 | 0.5". */
export function answerText(q: ImportQuestion): string {
  const ids = Array.isArray(q.answer) ? q.answer : [q.answer];
  switch (q.type) {
    case 'true_false':
      return t(q.answer === 'a' ? 'paperImport.preview.true' : 'paperImport.preview.false');
    case 'short_text':
      return ids.join(' | ');
    default:
      return ids
        .map((id) => OPTION_LETTERS[q.options.findIndex((o) => o.id === id)] ?? '?')
        .join(', ');
  }
}

export interface AnswerKeyListProps {
  payload: ImportPayload;
  /** Bấm số trang của câu: trình xem PDF nhảy tới trang đó. */
  onPage?: (page: number) => void;
}

/** Danh sách đáp án theo phần, mỗi câu một dòng (nhãn, đáp án, trang). */
export function AnswerKeyList({ payload, onPage }: AnswerKeyListProps) {
  return (
    <div className="flex flex-col gap-4">
      {payload.sections.map((s) => (
        <section key={s.key} aria-label={s.title} className="flex flex-col gap-2">
          <h4 className="text-sm font-semibold text-text">{s.title}</h4>
          <ol className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {s.questions.map((q, i) => {
              const page = pageFromSourceRef(q.source_ref);
              const label = labelFromStem(q.stem_md) ?? String(q.number ?? i + 1);
              return (
                <li
                  key={`${q.number ?? 'x'}-${i}`}
                  className="flex min-h-11 items-center gap-2 rounded-lg border border-border bg-surface px-3 text-sm sm:min-h-9"
                >
                  <span className="w-14 shrink-0 font-medium text-text">
                    {t('paperImport.preview.label', { label })}
                  </span>
                  <span className="min-w-0 flex-1 break-words font-mono text-text">
                    {answerText(q)}
                  </span>
                  {page !== null &&
                    (onPage ? (
                      <button
                        type="button"
                        onClick={() => onPage(page)}
                        aria-label={t('paperImport.preview.goPage', { label, page })}
                        className="inline-flex h-11 shrink-0 items-center gap-1 rounded-md px-2 text-xs text-muted hover:bg-surface-2 hover:text-text sm:h-8"
                      >
                        <FileText className="size-3.5" aria-hidden="true" />
                        {t('paperImport.preview.page', { page })}
                      </button>
                    ) : (
                      <span className="shrink-0 text-xs text-muted">
                        {t('paperImport.preview.page', { page })}
                      </span>
                    ))}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}

export interface PaperPreviewStepProps {
  payload: ImportPayload;
  pdf: PaperPdf;
}

/**
 * Bước 6: file PDF sẽ giao cho người thi (đã bỏ trang nếu có) cạnh bảng đáp án đã đánh lại số trang
 * theo file đó. Bấm "tr. N" để nhảy trang và đối chiếu từng câu.
 */
export function PaperPreviewStep({ payload, pdf }: PaperPreviewStepProps) {
  const [pageRequest, setPageRequest] = useState<PdfPageRequest | null>(null);
  const viewerRef = useRef<HTMLDivElement>(null);
  const count = payload.sections.reduce((n, s) => n + s.questions.length, 0);
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">
        {t('paperImport.preview.summary', {
          count: formatCount(count),
          pages: formatCount(pdf.pages),
        })}
      </p>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <div ref={viewerRef} className="scroll-mt-20 lg:sticky lg:top-20">
          <LocalPdfViewer pdf={pdf} pageRequest={pageRequest} />
        </div>
        <AnswerKeyList
          payload={payload}
          onPage={(page) => {
            setPageRequest((prev) => ({ page, nonce: (prev?.nonce ?? 0) + 1 }));
            // Điện thoại: trình xem nằm trên danh sách, đưa nó vào khung nhìn (máy tính: đã dính sẵn).
            viewerRef.current?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
          }}
        />
      </div>
    </div>
  );
}
