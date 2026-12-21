import { lazy, Suspense } from 'react';
import { t } from '../../i18n/t';
import { Spinner } from '../ui/Spinner';
import type { PdfViewerProps } from './PdfViewer';

export type { PdfViewerProps } from './PdfViewer';

// Giao diện trình xem là chunk riêng; pdf.js (+ worker) lại là chunk riêng nữa, chỉ tải khi mở.
const PdfViewerImpl = lazy(() => import('./PdfViewer').then((m) => ({ default: m.PdfViewer })));

/** Dùng trong trang mục PDF thay cho import thẳng PdfViewer. */
export function PdfViewerLazy(props: PdfViewerProps) {
  return (
    <Suspense
      fallback={
        <div className="flex h-[80dvh] min-h-96 items-center justify-center rounded-xl border border-border bg-surface-2">
          <Spinner size="lg" label={t('reader.pdf.loading')} />
        </div>
      }
    >
      <PdfViewerImpl {...props} />
    </Suspense>
  );
}
