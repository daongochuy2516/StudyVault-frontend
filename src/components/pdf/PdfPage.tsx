import { memo } from 'react';
import { t } from '../../i18n/t';
import { Spinner } from '../ui/Spinner';
import { itemPartRect, matchParts, toViewportRect, type SearchMatch } from './search';
import type { TextEntry } from './textIndex';
import { usePageCanvas, type PageLoader, type PageRetainer } from './usePageCanvas';

export interface PdfPageProps {
  index: number;
  loadPage: PageLoader;
  retainer?: PageRetainer;
  /** Hệ số PDF điểm → px CSS (zoom × 4/3). */
  cssScale: number;
  top: number;
  left: number;
  width: number;
  height: number;
  /** Chỗ khớp trên trang này (đã lọc theo trang). */
  matches: readonly SearchMatch[];
  activeMatch: SearchMatch | null;
  text: TextEntry | undefined;
}

function PdfPageImpl({
  index,
  loadPage,
  retainer,
  cssScale,
  top,
  left,
  width,
  height,
  matches,
  activeMatch,
  text,
}: PdfPageProps) {
  const { hostRef, rendered, transform, failed } = usePageCanvas(
    loadPage,
    index,
    cssScale,
    40,
    retainer,
  );
  const label = t('reader.pdf.pageLabel', { page: index + 1 });

  return (
    <div
      role="img"
      aria-label={label}
      data-page={index + 1}
      className="absolute overflow-hidden bg-paper shadow-md ring-1 ring-border"
      style={{ top, left, width, height }}
    >
      <div ref={hostRef} className="size-full" />
      {!rendered && (
        <div className="absolute inset-0 flex items-center justify-center text-sm text-muted">
          {failed ? t('reader.pdf.pageError') : <Spinner size="md" />}
        </div>
      )}
      {transform && text && matches.length > 0 && (
        <div className="pointer-events-none absolute inset-0" aria-hidden="true">
          {matches.flatMap((m) =>
            matchParts(text.pageText, m).map((part) => {
              const item = text.items[part.item];
              const rect = item ? itemPartRect(item, part.from, part.to) : null;
              if (!rect) return null;
              const css = toViewportRect(transform, rect);
              const active =
                activeMatch !== null &&
                m.start === activeMatch.start &&
                m.page === activeMatch.page;
              return (
                <span
                  key={`${m.start}-${part.item}`}
                  data-match={active ? 'active' : ''}
                  className={
                    active
                      ? 'absolute rounded-sm bg-accent/45 outline-2 outline-accent'
                      : 'absolute rounded-sm bg-warning/35'
                  }
                  style={{ left: css.left, top: css.top, width: css.width, height: css.height }}
                />
              );
            }),
          )}
        </div>
      )}
    </div>
  );
}

export const PdfPage = memo(PdfPageImpl);
