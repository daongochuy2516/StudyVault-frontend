import { FileQuestion, FileX } from 'lucide-react';
import { useCallback, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router';
import { errorMessage } from '../../api/errors';
import { useSignedFileUrl } from '../../api/files';
import { useItemFile } from '../../api/itemFiles';
import { PdfViewerLazy } from '../../components/pdf';
import { PdfFillFrame, type PdfFill } from '../../components/pdf/PdfFillFrame';
import type { PdfErrorKind } from '../../components/pdf/types';
import { EmptyState, LoadError, Spinner } from '../../components/ui';
import { t } from '../../i18n/t';

/** Ký lại URL khi lỗi mạng, nhưng không quá một lần mỗi chừng này (tránh vòng lặp khi mất mạng). */
export const RESIGN_MIN_AGE_MS = 60_000;

/** Trang trên URL (`?page=`), số nguyên ≥ 1; sai thì 1. */
export function pageFromSearch(value: string | null): number {
  if (!value || !/^\d{1,6}$/.test(value)) return 1;
  const n = Number(value);
  return n >= 1 ? n : 1;
}

export interface PdfItemViewProps {
  itemId: string;
  title: string;
  /** Trình xem phủ cả cửa sổ (D-65): nút quay lại và nhãn nằm trên thanh công cụ. */
  fill: PdfFill;
}

/**
 * Mục PDF (P4-12): trình xem pdf.js với signed URL của item_files.storage_path. URL giữ nguyên
 * suốt lượt xem (trình xem dựng lại khi `src` đổi); chỉ ký lại khi mở file lỗi mạng (hết hạn).
 * Trang hiện tại nằm trên URL (`?page=`, thay thế, không thêm lịch sử).
 */
export default function PdfItemView({ itemId, title, fill }: PdfItemViewProps) {
  const file = useItemFile(itemId);
  const path = file.data?.storage_path;
  const signed = useSignedFileUrl(path);
  const [params, setParams] = useSearchParams();
  // Chỉ đọc lúc trình xem dựng (mount / đổi src); sau đó trình xem tự giữ trang.
  const initialPage = pageFromSearch(params.get('page'));

  // Bản mới nhất cho các callback ổn định (trình xem chạy lại effect khi callback đổi).
  const latest = useRef({ params, signed });
  useEffect(() => {
    latest.current = { params, signed };
  });

  const onPageChange = useCallback(
    (page: number) => {
      const prev = latest.current.params;
      const has = prev.has('page');
      if (page <= 1 ? !has : pageFromSearch(prev.get('page')) === page && has) return;
      const next = new URLSearchParams(prev);
      if (page <= 1) next.delete('page');
      else next.set('page', String(page));
      setParams(next, { replace: true, preventScrollReset: true });
    },
    [setParams],
  );

  const onLoadError = useCallback((kind: PdfErrorKind) => {
    if (kind !== 'network') return;
    const s = latest.current.signed;
    if (Date.now() - s.dataUpdatedAt < RESIGN_MIN_AGE_MS || s.isFetching) return;
    void s.refetch();
  }, []);

  if (file.isPending || (path && signed.isPending)) {
    return (
      <PdfFillFrame fill={fill} title={title}>
        <Spinner size="lg" label={t('reader.pdf.loading')} />
      </PdfFillFrame>
    );
  }
  // Đọc lại item_files nền lỗi (mạng chập chờn) mà đã có dữ liệu: giữ trình xem đang mở. URL ký
  // chỉ ký lại khi trình xem đã mở file lỗi, nên ký lại lỗi thì hiện màn lỗi có nút thử lại.
  const fileFailed = file.isError && file.data === undefined;
  const signedFailed = signed.isError;
  if (fileFailed || signedFailed) {
    const error = fileFailed ? file.error : signed.error;
    return (
      <PdfFillFrame fill={fill} title={title}>
        <LoadError
          className="w-full max-w-md"
          message={errorMessage(error)}
          onRetry={() => void (fileFailed ? file.refetch() : signed.refetch())}
          retrying={file.isFetching || signed.isFetching}
        />
      </PdfFillFrame>
    );
  }
  if (!file.data) {
    return (
      <PdfFillFrame fill={fill} title={title}>
        <EmptyState
          icon={<FileQuestion className="size-6" aria-hidden="true" />}
          title={t('fileView.missing')}
          body={t('fileView.missingBody')}
        />
      </PdfFillFrame>
    );
  }
  if (!signed.data) {
    return (
      <PdfFillFrame fill={fill} title={title}>
        <EmptyState
          icon={<FileX className="size-6" aria-hidden="true" />}
          title={t('fileView.noAccess')}
          body={t('fileView.noAccessBody')}
        />
      </PdfFillFrame>
    );
  }
  return (
    <PdfViewerLazy
      src={signed.data}
      itemId={itemId}
      title={title}
      allowDownload={file.data.allow_download}
      initialPage={initialPage}
      onPageChange={onPageChange}
      onLoadError={onLoadError}
      fill={fill}
    />
  );
}
