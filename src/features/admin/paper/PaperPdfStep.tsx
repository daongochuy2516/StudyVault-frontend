import { FileUp, Info } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent } from 'react';
import { errorMessage } from '../../../api/errors';
import { validateItemFile } from '../../../api/itemFiles';
import type { PdfPageRequest } from '../../../components/pdf/PdfViewer';
import { PdfViewerLazy } from '../../../components/pdf';
import { Button, Spinner } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatBytes, formatCount } from '../../../lib/format';
import { countPdfPages, objectUrl, revokeObjectUrl, type PaperPdf } from './paperPdf';

/**
 * File đề đang chọn. blob URL tạo lúc chọn / cắt file (trong hàm xử lý sự kiện) và được thu hồi ở đây
 * khi file đổi hoặc khi rời trang.
 */
export function usePaperPdf() {
  const [pdf, setPdf] = useState<PaperPdf | null>(null);
  const shown = useRef<PaperPdf | null>(null);
  useLayoutEffect(() => {
    const prev = shown.current;
    shown.current = pdf;
    if (prev && prev.url !== pdf?.url) revokeObjectUrl(prev.url);
  }, [pdf]);
  useEffect(
    () => () => {
      if (shown.current) revokeObjectUrl(shown.current.url);
      shown.current = null;
    },
    [],
  );
  return [pdf, setPdf] as const;
}

/** Trình xem file đề đang chọn (blob URL, không tải lên đâu cả). */
export function LocalPdfViewer({
  pdf,
  pageRequest,
}: {
  pdf: PaperPdf;
  pageRequest?: PdfPageRequest | null;
}) {
  if (!pdf.url) return null;
  return <PdfViewerLazy src={pdf.url} title={pdf.original.name} pageRequest={pageRequest} />;
}

export interface PaperPdfStepProps {
  pdf: PaperPdf | null;
  onPdf: (pdf: PaperPdf | null) => void;
}

/**
 * Bước 2: chọn file PDF của đề. File chỉ nằm trong bộ nhớ của tab (không vào bản nháp); pdf.js đếm
 * trang để đối chiếu với bảng đáp án. Tải lên ở bước Lưu.
 */
export function PaperPdfStep({ pdf, onPdf }: PaperPdfStepProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    try {
      validateItemFile('pdf', file, file.name);
    } catch (err) {
      setError(errorMessage(err));
      return;
    }
    setChecking(true);
    const pages = await countPdfPages(file);
    setChecking(false);
    if (pages === null) {
      setError(t('paperImport.pdf.unreadable'));
      return;
    }
    onPdf({ original: file, originalPages: pages, file, url: objectUrl(file), pages, removed: [] });
  };

  return (
    <div className="flex flex-col gap-5">
      <p className="text-sm text-muted">{t('paperImport.pdf.hint')}</p>
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        data-testid="paper-pdf-input"
        onChange={(e) => void onPick(e)}
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant={pdf ? 'secondary' : 'primary'}
          onClick={() => inputRef.current?.click()}
          disabled={checking}
          icon={<FileUp className="size-4" aria-hidden="true" />}
        >
          {t(pdf ? 'paperImport.pdf.change' : 'paperImport.pdf.choose')}
        </Button>
        {checking && (
          <span className="inline-flex items-center gap-2 text-sm text-muted" role="status">
            <Spinner size="sm" />
            {t('paperImport.pdf.checking')}
          </span>
        )}
        {pdf && !checking && (
          <span className="min-w-0 break-all text-sm text-text" role="status">
            {t('paperImport.pdf.chosen', {
              name: pdf.original.name,
              size: formatBytes(pdf.original.size),
              pages: formatCount(pdf.originalPages),
            })}
          </span>
        )}
      </div>
      {error && (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      )}
      <p className="flex items-start gap-2 text-sm text-muted">
        <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {t('paperImport.pdf.memoryOnly')}
      </p>
      {pdf && <LocalPdfViewer pdf={pdf} />}
    </div>
  );
}
