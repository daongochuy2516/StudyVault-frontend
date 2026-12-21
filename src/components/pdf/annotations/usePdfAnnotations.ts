import { useCallback, useMemo, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  useAddAnnotation,
  useClearItemAnnotations,
  useDeleteAnnotation,
  useItemAnnotations,
  useUpdateAnnotation,
  type AnnotationColor,
  type BookmarkMode,
  type PdfAnchor,
  type ReaderAnnotation,
} from '../../../api/annotations';
import { useBookmarkMode } from '../BookmarkButton';
import { readPageText, type TextEntry } from '../textIndex';
import type { PageLoader } from '../usePageCanvas';

/** Công cụ trên trang: chọn chữ (mặc định), bút vẽ, cục tẩy. */
export type PdfTool = 'select' | 'pen' | 'eraser';

export type PdfPop =
  | { kind: 'new'; anchor: PdfAnchor; keyboard?: boolean }
  | { kind: 'edit'; id: string; page: number };

const EMPTY: ReaderAnnotation<'pdf'>[] = [];

export interface PdfAnnotations {
  itemId: string;
  mode: BookmarkMode;
  numPages: number;
  tool: PdfTool;
  setTool: (tool: PdfTool) => void;
  barOpen: boolean;
  setBarOpen: (open: boolean) => void;
  penColor: AnnotationColor;
  setPenColor: (color: AnnotationColor) => void;
  list: ReaderAnnotation<'pdf'>[];
  /** Theo trang (từ 1). */
  byPage: Map<number, ReaderAnnotation<'pdf'>[]>;
  query: ReturnType<typeof useItemAnnotations<'pdf'>>;
  add: ReturnType<typeof useAddAnnotation<'pdf'>>;
  update: ReturnType<typeof useUpdateAnnotation<'pdf'>>;
  remove: ReturnType<typeof useDeleteAnnotation<'pdf'>>;
  clear: ReturnType<typeof useClearItemAnnotations<'pdf'>>;
  /** Chữ của trang (từ 0) cho lớp chữ; đọc một lần mỗi trang. */
  textFor: (index: number) => Promise<TextEntry>;
  loadPage: PageLoader;
  pop: PdfPop | null;
  setPop: Dispatch<SetStateAction<PdfPop | null>>;
  panelOpen: boolean;
  setPanelOpen: (open: boolean) => void;
  /** Tới trang (từ 1), `frac` = vị trí dọc trong trang (0..1) đặt khoảng một phần ba khung nhìn. */
  goTo: (page: number, frac: number) => void;
}

/** Phần cần QueryClient (đọc / ghi ghi chú) và trạng thái công cụ: chỉ gọi khi có itemId. */
export function usePdfAnnotationState(itemId: string) {
  const mode = useBookmarkMode(itemId);
  const query = useItemAnnotations(itemId, 'pdf', mode);
  const add = useAddAnnotation(itemId, 'pdf', mode);
  const update = useUpdateAnnotation(itemId, 'pdf', mode);
  const remove = useDeleteAnnotation(itemId, 'pdf', mode);
  const clear = useClearItemAnnotations(itemId, 'pdf', mode);
  const [tool, setToolState] = useState<PdfTool>('select');
  const [barOpen, setBarOpenState] = useState(false);
  const [penColor, setPenColor] = useState<AnnotationColor>('blue');
  const [pop, setPop] = useState<PdfPop | null>(null);
  const [panelOpen, setPanelOpen] = useState(false);

  const setTool = useCallback((next: PdfTool) => {
    setToolState(next);
    if (next !== 'select') setPop(null);
  }, []);
  const setBarOpen = useCallback((open: boolean) => {
    setBarOpenState(open);
    if (!open) setToolState('select');
  }, []);

  return {
    itemId,
    mode,
    tool,
    setTool,
    barOpen,
    setBarOpen,
    penColor,
    setPenColor,
    list: query.data ?? EMPTY,
    query,
    add,
    update,
    remove,
    clear,
    pop,
    setPop,
    panelOpen,
    setPanelOpen,
  };
}

export type PdfAnnotationState = ReturnType<typeof usePdfAnnotationState>;

/**
 * Ghép trạng thái ghi chú với phần của trình xem (số trang, tải trang, nhảy trang). `state` null
 * (xem trước khi soạn, không có itemId) → null: trình xem không có lớp ghi chú. Chỉ dùng hook không
 * cần QueryClient, nên trình xem không có provider (test, xem trước) vẫn chạy.
 */
export function usePdfAnnotations(
  state: PdfAnnotationState | null,
  opts: { numPages: number; loadPage: PageLoader; goTo: (page: number, frac: number) => void },
): PdfAnnotations | null {
  const list = state?.list ?? EMPTY;
  const byPage = useMemo(() => {
    const map = new Map<number, ReaderAnnotation<'pdf'>[]>();
    for (const a of list) {
      const arr = map.get(a.anchor.page);
      if (arr) arr.push(a);
      else map.set(a.anchor.page, [a]);
    }
    return map;
  }, [list]);

  const { loadPage, goTo, numPages } = opts;
  const texts = useRef(new Map<number, Promise<TextEntry>>());
  const textFor = useCallback(
    (index: number) => {
      let p = texts.current.get(index);
      if (!p) {
        p = loadPage(index).then(readPageText);
        texts.current.set(index, p);
        p.catch(() => texts.current.delete(index));
      }
      return p;
    },
    [loadPage],
  );

  if (!state) return null;
  return { ...state, numPages, byPage, textFor, loadPage, goTo };
}
