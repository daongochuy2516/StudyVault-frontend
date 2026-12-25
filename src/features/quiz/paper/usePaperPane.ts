import { useCallback, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { PdfPageRequest } from '../../../components/pdf/PdfViewer';
import { useMediaQuery } from '../../../components/ui';
import { useQuizParams } from '../useQuizView';
import { parsePane, type PaperPane } from './paperSession';

/** Từ đây trở lên PDF và phiếu trả lời nằm cạnh nhau (khớp `lg:` của PaperLayout). */
export const PAPER_SPLIT_QUERY = '(min-width: 64rem)';

/** Ô đang hiện (`?pane=`) và trang PDF cần nhảy tới khi bấm "tr. N" trên phiếu. */
export function usePaperPane(fallback: PaperPane) {
  const [searchParams] = useSearchParams();
  const { setParam } = useQuizParams();
  const split = useMediaQuery(PAPER_SPLIT_QUERY, false);
  const [pageRequest, setPageRequest] = useState<PdfPageRequest | null>(null);
  const onPane = useCallback((p: PaperPane) => setParam('pane', p), [setParam]);
  const onPage = useCallback(
    (page: number) => {
      setPageRequest((prev) => ({ page, nonce: (prev?.nonce ?? 0) + 1 }));
      // Dưới 1024px đề và phiếu không cùng hiện: chuyển sang ô đề.
      if (!split) setParam('pane', 'paper');
    },
    [split, setParam],
  );
  return { pane: parsePane(searchParams.get('pane'), fallback), onPane, pageRequest, onPage };
}
