import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { cx } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';
import type { PaperPane } from './paperSession';

export interface PaperLayoutProps {
  /** Ô đang hiện dưới 1024px. */
  pane: PaperPane;
  onPane: (pane: PaperPane) => void;
  answered: number;
  total: number;
  pdf: ReactNode;
  sheet: ReactNode;
  /** Phần trên (tiêu đề màn xem lại…). */
  header?: ReactNode;
  /** Thanh dưới (đồng hồ, số câu, nộp bài): nằm cuối để dính đáy khung nhìn. */
  footer?: ReactNode;
}

/**
 * Bố cục đề PDF: từ 1024px trở lên PDF dính bên trái, phiếu trả lời cuộn bên phải. Hẹp hơn: nút chọn
 * "Đề | Phiếu trả lời (n/N)" (`?pane=`), cả hai ô luôn được gắn (trình xem giữ trang đang đọc, phiếu
 * giữ chỗ đang làm), ô kia chỉ ẩn. Trình xem PDF tự đo lại khung khi hiện ra (ResizeObserver). Mỗi ô
 * nhớ vị trí cuộn trang của mình: nhảy sang đề rồi quay lại phiếu vẫn đúng chỗ đang làm.
 */
export function PaperLayout({
  pane,
  onPane,
  answered,
  total,
  pdf,
  sheet,
  header,
  footer,
}: PaperLayoutProps) {
  const scrollOf = useRef<Record<PaperPane, number>>({ paper: 0, sheet: 0 });
  const shownPane = useRef(pane);
  useEffect(() => {
    const onScroll = () => {
      scrollOf.current[shownPane.current] = window.scrollY;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);
  useLayoutEffect(() => {
    if (shownPane.current === pane) return;
    shownPane.current = pane;
    // Từ 1024px hai ô cùng hiện: không có gì để khôi phục.
    if (window.matchMedia?.('(min-width: 64rem)').matches) return;
    const top = scrollOf.current[pane];
    if (Math.abs(window.scrollY - top) > 1) window.scrollTo({ top });
  }, [pane]);

  const tab = (value: PaperPane, label: string) => (
    <button
      type="button"
      aria-pressed={pane === value}
      aria-controls={`paper-pane-${value}`}
      onClick={() => onPane(value)}
      className={cx(
        'inline-flex h-11 min-w-0 items-center justify-center rounded-lg px-3 text-sm font-medium transition-colors',
        pane === value ? 'bg-accent text-accent-fg' : 'text-text hover:bg-surface-2',
      )}
    >
      <span className="truncate">{label}</span>
    </button>
  );
  return (
    <div className="space-y-3">
      {header}
      <div
        role="group"
        aria-label={t('paperExam.pane.label')}
        data-toast-avoid=""
        className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 -mx-4 border-b border-border bg-bg/95 px-4 py-1.5 backdrop-blur lg:hidden"
      >
        <div className="grid grid-cols-2 gap-1 rounded-xl border border-border bg-surface p-1">
          {tab('paper', t('paperExam.pane.paper'))}
          {tab(
            'sheet',
            t('paperExam.pane.sheet', {
              answered: formatCount(answered),
              total: formatCount(total),
            }),
          )}
        </div>
      </div>
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(20rem,26rem)] lg:items-start lg:gap-4">
        <div
          id="paper-pane-paper"
          data-testid="paper-pane-paper"
          className={cx(
            pane === 'paper' ? 'block' : 'hidden',
            'lg:sticky lg:top-[calc(4.5rem+env(safe-area-inset-top))] lg:block',
          )}
        >
          {pdf}
        </div>
        <div
          id="paper-pane-sheet"
          data-testid="paper-pane-sheet"
          className={cx(pane === 'sheet' ? 'block' : 'hidden', 'min-w-0 lg:block')}
        >
          {sheet}
        </div>
      </div>
      {footer}
    </div>
  );
}
