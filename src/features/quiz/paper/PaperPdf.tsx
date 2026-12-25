import { FileX } from 'lucide-react';
import { useCallback, useEffect, useRef } from 'react';
import { errorMessage } from '../../../api/errors';
import { useSignedFileUrl, type ExamSignContext } from '../../../api/files';
import { PdfViewerLazy } from '../../../components/pdf';
import type { PdfPageRequest } from '../../../components/pdf/PdfViewer';
import type { PdfErrorKind } from '../../../components/pdf/types';
import { EmptyState, LoadError, Spinner, cx } from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { QuizPaper } from '../types';

/** Ký lại URL khi lỗi mạng, nhưng không quá một lần mỗi chừng này (như trang mục PDF). */
const RESIGN_MIN_AGE_MS = 60_000;

/**
 * Chiều cao khung PDF: vừa khung nhìn trừ thanh trên / nút chọn ô / thanh dưới (và BottomNav dưới
 * 640px). `!` để thắng chiều cao mặc định của trình xem (h-[80dvh] min-h-96).
 */
const FRAME =
  'h-[calc(100dvh-15rem)]! min-h-80! sm:h-[calc(100dvh-12rem)]! lg:h-[calc(100dvh-10rem)]!';

export interface PaperPdfProps {
  paper: QuizPaper;
  title: string;
  /** Phiên thi: đề của quiz chỉ thi chỉ ký được theo phiên (D-74). */
  exam?: ExamSignContext | null;
  pageRequest?: PdfPageRequest | null;
}

/** File đề của quiz (item_files): URL ký một lần suốt lượt xem, ký lại khi mở file lỗi mạng. */
export function PaperPdf({ paper, title, exam, pageRequest }: PaperPdfProps) {
  const signed = useSignedFileUrl(paper.storage_path, { exam });
  const latest = useRef(signed);
  useEffect(() => {
    latest.current = signed;
  });
  const onLoadError = useCallback((kind: PdfErrorKind) => {
    if (kind !== 'network') return;
    const s = latest.current;
    if (Date.now() - s.dataUpdatedAt < RESIGN_MIN_AGE_MS || s.isFetching) return;
    void s.refetch();
  }, []);

  if (signed.isPending) {
    return (
      <div
        className={cx(
          'flex items-center justify-center rounded-xl border border-border bg-surface-2',
          FRAME,
        )}
      >
        <Spinner size="lg" label={t('reader.pdf.loading')} />
      </div>
    );
  }
  if (signed.isError) {
    return (
      <LoadError
        message={errorMessage(signed.error)}
        onRetry={() => void signed.refetch()}
        retrying={signed.isFetching}
      />
    );
  }
  if (!signed.data) {
    return (
      <EmptyState
        icon={<FileX className="size-6" aria-hidden="true" />}
        title={t('paperExam.pdf.noAccess')}
        body={t('paperExam.pdf.noAccessBody')}
      />
    );
  }
  return (
    <PdfViewerLazy
      src={signed.data}
      title={paper.original_name || title}
      allowDownload={paper.allow_download}
      pageRequest={pageRequest}
      onLoadError={onLoadError}
      className={FRAME}
    />
  );
}
