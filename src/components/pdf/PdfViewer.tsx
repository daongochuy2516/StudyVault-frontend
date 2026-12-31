import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Download,
  Maximize,
  Minimize,
  MoveHorizontal,
  PanelLeft,
  Scan,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { t } from '../../i18n/t';
import { slugify } from '../../lib/text';
import { cx } from '../ui/cx';
import { IconButton } from '../ui/IconButton';
import { LoadError } from '../ui/LoadError';
import { PdfBookmarks } from './BookmarkButton';
import {
  PdfAnnotationsBar,
  PdfAnnotationsLayer,
  PdfAnnotationsToggle,
} from './annotations/PdfAnnotationsLayer';
import { PdfPageOverlay } from './annotations/PdfPageOverlay';
import {
  usePdfAnnotationState,
  usePdfAnnotations,
  type PdfAnnotationState,
} from './annotations/usePdfAnnotations';
import { PSEUDO_FULLSCREEN_CLASS, useFullscreen } from '../useFullscreen';
import { Spinner } from '../ui/Spinner';
import { DESKTOP_QUERY, useMediaQuery } from '../ui/useMediaQuery';
import { FILL_CLASS, PdfFillFrame, PdfFillHeading, type PdfFill } from './PdfFillFrame';
import { PdfOutline } from './PdfOutline';
import { PdfPage } from './PdfPage';
import { PdfThumbnails } from './PdfThumbnails';
import { findMatches, firstMatchFrom, type SearchMatch } from './search';
import { readPageText, type TextEntry } from './textIndex';
import type { PdfDocumentLike, PdfErrorKind, PdfLoader, PdfPageLike } from './types';
import type { PageRetainer } from './usePageCanvas';
import {
  computeLayout,
  currentIndex as currentIndexOf,
  scrollTopFor,
  visibleRange,
} from './virtual';
import {
  anchoredScroll,
  PDF_TO_CSS,
  pinchZoom,
  resolveZoom,
  zoomIn,
  zoomOut,
  zoomPercent,
  type Size,
  type ZoomMode,
} from './zoom';

/*
  Trình xem PDF (P4-12, P4-13). pdf.js tải lười (./pdfjs, worker là file riêng cùng origin).
  - Trang ảo hoá: chỉ trang gần khung nhìn có canvas; cỡ khung giữ chỗ lấy từ viewport của trang
    1 rồi được thay dần bằng cỡ thật của từng trang (đọc nền).
  - Zoom: vừa bề rộng (mặc định) / vừa trang / mức cố định; chụm hai ngón và Ctrl + lăn chuột giữ
    điểm dưới ngón tay đứng yên.
  - Thanh bên: mục lục (outline) và ảnh thu nhỏ (ảo hoá). Tìm chữ không dấu, đếm, nhảy, tô sáng.
  - Phím (khi focus trong trình xem): PageUp/PageDown đổi trang, ←/→ đổi trang khi trang không
    tràn ngang (tràn thì để cuộn ngang), Home/End, +/− zoom, Ctrl+F mở ô tìm của trình xem (tìm
    từ trang đang đọc), Esc đóng ô tìm / thoát toàn màn hình giả.
  - Bộ nhớ: canvas bị thay / gỡ thu về cỡ 0; trang không còn ô nào hiển thị (trang chính lẫn ảnh
    thu nhỏ) thì page.cleanup() bỏ ảnh / font đã giải mã.
  - Nút tải chỉ hiện khi allowDownload; tải từ dữ liệu đã có trong bộ nhớ (blob cùng origin).
    Lưu ý: không cho tải chỉ là che nút, file vẫn tới trình duyệt để hiển thị.
*/

const GAP = 12;
const PAD = 12;
const SEARCH_DEBOUNCE = 250;

export interface PdfViewerProps {
  /** URL của file (signed URL qua Worker stvfiles, hoặc blob: khi xem trước upload). */
  src: string;
  title: string;
  allowDownload?: boolean;
  /** Trang mở đầu, đếm từ 1. */
  initialPage?: number;
  /**
   * Yêu cầu nhảy tới trang (đếm từ 1) từ bên ngoài, ví dụ phiếu trả lời của đề PDF bấm "tr. 3".
   * Đổi `nonce` để nhảy lại cùng trang. Yêu cầu tới trước khi trình xem đo xong khung (đang tải, khung
   * đang ẩn) được giữ lại và thực hiện khi trình xem sẵn sàng.
   */
  pageRequest?: PdfPageRequest | null;
  onPageChange?: (page: number) => void;
  /**
   * Mở file lỗi (trước khi hiện thông báo lỗi). Trang mục PDF dùng để ký lại URL khi lỗi mạng
   * (signed URL hết hạn): đổi `src` thì trình xem tự dựng lại.
   */
  onLoadError?: (kind: PdfErrorKind) => void;
  className?: string;
  /** Chỉ cho test: thay bộ tải pdf.js. */
  loader?: PdfLoader;
  /**
   * Id mục PDF (trang người học): bật nút dấu trang cho trang hiện tại + danh sách dấu trang
   * (P6-17). Không truyền (xem trước khi soạn) thì không có dấu trang.
   */
  itemId?: string;
  /**
   * Phủ cả cửa sổ (trang mục PDF, D-65): không viền, tiêu đề và nút quay lại nằm trên thanh công
   * cụ, phím tắt chạy ngay không cần bấm vào trình xem. Nơi gọi phải là khung flex dọc có chiều cao.
   */
  fill?: PdfFill;
}

export interface PdfPageRequest {
  page: number;
  nonce: number;
}

type Status =
  | { kind: 'loading'; loaded: number; total: number }
  | { kind: 'ready'; doc: PdfDocumentLike }
  | { kind: 'error'; error: PdfErrorKind };

const defaultLoader: PdfLoader = (src, options) => {
  let destroyed = false;
  let inner: { destroy: () => void } | undefined;
  const promise = import('./pdfjs').then((mod) => {
    if (destroyed) throw new Error('destroyed');
    const handle = mod.loadPdf(src, options);
    inner = handle;
    return handle.promise.catch((error: unknown) => {
      throw Object.assign(new Error('pdf_load'), { kind: mod.errorKind(error) });
    });
  });
  return {
    promise,
    destroy: () => {
      destroyed = true;
      inner?.destroy();
    },
  };
};

function errorKindOf(error: unknown): PdfErrorKind {
  const kind = (error as { kind?: unknown } | null)?.kind;
  return kind === 'password' || kind === 'invalid' || kind === 'network' ? kind : 'unknown';
}

export function PdfViewer(props: PdfViewerProps) {
  const [attempt, setAttempt] = useState(0);
  // Đổi src hoặc bấm thử lại: dựng lại từ đầu (trạng thái tải, cache trang, chỉ mục chữ).
  return (
    <LoadingViewer
      key={`${props.src}#${attempt}`}
      {...props}
      onRetry={() => setAttempt((n) => n + 1)}
    />
  );
}

function LoadingViewer({
  src,
  title,
  allowDownload = false,
  initialPage = 1,
  pageRequest,
  onPageChange,
  className,
  loader = defaultLoader,
  onRetry,
  onLoadError,
  itemId,
  fill,
}: PdfViewerProps & { onRetry: () => void }) {
  const [status, setStatus] = useState<Status>({ kind: 'loading', loaded: 0, total: 0 });
  const onLoadErrorRef = useRef(onLoadError);
  useEffect(() => {
    onLoadErrorRef.current = onLoadError;
  });

  useEffect(() => {
    const handle = loader(src, {
      onProgress: (loaded, total) =>
        setStatus((s) => (s.kind === 'loading' ? { kind: 'loading', loaded, total } : s)),
    });
    let alive = true;
    handle.promise.then(
      (doc) => alive && setStatus({ kind: 'ready', doc }),
      (error: unknown) => {
        if (!alive) return;
        const kind = errorKindOf(error);
        setStatus({ kind: 'error', error: kind });
        onLoadErrorRef.current?.(kind);
      },
    );
    return () => {
      alive = false;
      handle.destroy();
    };
  }, [src, loader]);

  const rootClass = cx(FRAME_CLASS, className);

  if (status.kind === 'loading') {
    const percent = status.total > 0 ? Math.round((status.loaded / status.total) * 100) : null;
    const progress = (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-sm text-muted">
        <Spinner size="lg" label={t('reader.pdf.loading')} />
        {percent !== null && (
          <div className="w-48">
            <div className="h-1.5 overflow-hidden rounded-full bg-border">
              <div
                className="h-full bg-accent transition-[width]"
                style={{ width: `${percent}%` }}
              />
            </div>
            <p className="mt-1 text-center">{t('reader.pdf.loadingPercent', { percent })}</p>
          </div>
        )}
      </div>
    );
    return fill ? (
      <PdfFillFrame fill={fill} title={title}>
        {progress}
      </PdfFillFrame>
    ) : (
      <div className={rootClass}>{progress}</div>
    );
  }
  if (status.kind === 'error') {
    const message =
      status.error === 'password'
        ? t('reader.pdf.errorPassword')
        : status.error === 'invalid'
          ? t('reader.pdf.errorInvalid')
          : status.error === 'network'
            ? t('reader.pdf.errorNetwork')
            : undefined;
    const failure = <LoadError message={message} onRetry={onRetry} className="w-full max-w-md" />;
    return fill ? (
      <PdfFillFrame fill={fill} title={title}>
        {failure}
      </PdfFillFrame>
    ) : (
      <div className={cx(rootClass, 'items-center justify-center p-4')}>{failure}</div>
    );
  }
  return (
    <ReadyViewer
      doc={status.doc}
      title={title}
      allowDownload={allowDownload}
      initialPage={initialPage}
      pageRequest={pageRequest}
      onPageChange={onPageChange}
      className={className}
      itemId={itemId}
      fill={fill}
    />
  );
}

const FRAME_CLASS =
  'flex h-[80dvh] min-h-96 flex-col overflow-hidden rounded-xl border border-border bg-surface-2';

interface ReadyViewerProps {
  doc: PdfDocumentLike;
  title: string;
  allowDownload: boolean;
  initialPage: number;
  pageRequest?: PdfPageRequest | null;
  onPageChange?: (page: number) => void;
  className?: string;
  itemId?: string;
  fill?: PdfFill;
}

type Panel = 'outline' | 'thumbs' | null;

interface Anchor {
  index: number;
  frac: number;
  left: number;
}

interface PendingFocal {
  x: number;
  y: number;
  ratio: number;
  scrollLeft: number;
  scrollTop: number;
}

function ReadyViewer(props: ReadyViewerProps) {
  // Ghi chú cần QueryClient: chỉ trang người học (có itemId) mới đọc / ghi ghi chú.
  return props.itemId ? (
    <AnnotatedViewer {...props} itemId={props.itemId} />
  ) : (
    <ReadyViewerImpl {...props} annotState={null} />
  );
}

function AnnotatedViewer(props: ReadyViewerProps & { itemId: string }) {
  const annotState = usePdfAnnotationState(props.itemId);
  return <ReadyViewerImpl {...props} annotState={annotState} />;
}

function ReadyViewerImpl({
  doc,
  title,
  allowDownload,
  initialPage,
  pageRequest,
  onPageChange,
  className,
  itemId,
  fill,
  annotState,
}: ReadyViewerProps & { annotState: PdfAnnotationState | null }) {
  const numPages = doc.numPages;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const desktop = useMediaQuery(DESKTOP_QUERY, true);
  const searchId = useId();
  const annotBarId = useId();

  // ---- Trang và cỡ trang -------------------------------------------------------------------
  const pageCache = useRef(new Map<number, Promise<PdfPageLike>>());
  const loadPage = useCallback(
    (index: number) => {
      let p = pageCache.current.get(index);
      if (!p) {
        p = doc.getPage(index + 1);
        pageCache.current.set(index, p);
        p.catch(() => pageCache.current.delete(index));
      }
      return p;
    },
    [doc],
  );

  // Trang không còn ô nào hiển thị: pdf.js bỏ ảnh / font đã giải mã (vẽ lại thì tự nạp lại).
  // Proxy trang vẫn giữ trong cache (nhẹ) cho đọc cỡ trang và chỉ mục chữ.
  const retainer = useMemo<PageRetainer>(() => {
    const users = new Map<number, number>();
    return {
      retain: (index) => users.set(index, (users.get(index) ?? 0) + 1),
      release: (index) => {
        const left = (users.get(index) ?? 1) - 1;
        if (left > 0) {
          users.set(index, left);
          return;
        }
        users.delete(index);
        pageCache.current.get(index)?.then(
          (page) => {
            if (!users.has(index)) page.cleanup?.();
          },
          () => undefined,
        );
      },
    };
  }, []);

  const [sizes, setSizes] = useState<Size[]>([]);

  useEffect(() => {
    const run = { alive: true };
    void (async () => {
      try {
        const first = (await loadPage(0)).getViewport({ scale: 1 });
        if (!run.alive) return;
        const base = { width: first.width * PDF_TO_CSS, height: first.height * PDF_TO_CSS };
        const list: Size[] = Array.from({ length: numPages }, () => base);
        setSizes(list.slice());
        // Đọc nền cỡ thật của các trang còn lại (tài liệu trộn khổ ngang/dọc).
        let changed = false;
        for (let i = 1; i < numPages && run.alive; i++) {
          const vp = (await loadPage(i)).getViewport({ scale: 1 });
          const size = { width: vp.width * PDF_TO_CSS, height: vp.height * PDF_TO_CSS };
          if (size.width !== base.width || size.height !== base.height) {
            list[i] = size;
            changed = true;
          }
          if (changed && (i % 25 === 0 || i === numPages - 1) && run.alive) {
            setSizes(list.slice());
            changed = false;
          }
        }
      } catch {
        // Trang hỏng: giữ cỡ ước lượng, PdfPage tự báo lỗi trên trang đó.
      }
    })();
    return () => {
      run.alive = false;
    };
  }, [loadPage, numPages]);

  // ---- Khung nhìn, zoom, bố cục -------------------------------------------------------------
  const [box, setBox] = useState<Size>({ width: 0, height: 0 });
  const [mode, setMode] = useState<ZoomMode>(fill ? 'auto' : 'fit-width');
  const [scrollTop, setScrollTop] = useState(0);

  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    const measure = () => setBox({ width: el.clientWidth, height: el.clientHeight });
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const refSize = sizes[0] ?? { width: 0, height: 0 };
  const zoom = resolveZoom(mode, refSize, box, PAD);
  const cssScale = zoom * PDF_TO_CSS;
  const layout = useMemo(
    () =>
      computeLayout(
        sizes.map((s) => s.height * zoom),
        GAP,
        PAD,
      ),
    [sizes, zoom],
  );
  const maxWidth = useMemo(
    () => sizes.reduce((m, s) => Math.max(m, s.width * zoom), 0),
    [sizes, zoom],
  );
  const contentWidth = Math.max(box.width, maxWidth + 2 * PAD);
  const range = visibleRange(layout, scrollTop, box.height, 1);
  const current = currentIndexOf(layout, scrollTop, box.height);

  // Neo vị trí đọc để đổi zoom / cỡ trang không làm nhảy trang.
  const anchorRef = useRef<Anchor>({
    index: Math.max(0, Math.min(numPages - 1, initialPage - 1)),
    frac: 0,
    left: 0,
  });
  const pendingFocal = useRef<PendingFocal | null>(null);
  const initialDone = useRef(false);
  // Đã cuộn tới initialPage: trước đó scrollTop = 0 nên "trang hiện tại" là trang 1 giả.
  const [positioned, setPositioned] = useState(false);
  const prevLayout = useRef(layout);

  const recordAnchor = useCallback(
    (top: number) => {
      const el = scrollerRef.current;
      const index = currentIndexOf(layout, top, el?.clientHeight ?? 0);
      const h = layout.heights[index] || 1;
      anchorRef.current = {
        index,
        frac: (top - (layout.tops[index] ?? 0)) / h,
        left:
          el && el.scrollWidth > el.clientWidth
            ? el.scrollLeft / Math.max(1, el.scrollWidth - el.clientWidth)
            : 0,
      };
    },
    [layout],
  );

  useLayoutEffect(() => {
    const el = scrollerRef.current;
    if (!el || layout.tops.length === 0 || box.width === 0) return;
    if (!initialDone.current) {
      initialDone.current = true;
      el.scrollTop = scrollTopFor(layout, anchorRef.current.index, 0, PAD);
      setScrollTop(el.scrollTop);
      setPositioned(true);
      prevLayout.current = layout;
      return;
    }
    if (prevLayout.current === layout) return;
    prevLayout.current = layout;
    const focal = pendingFocal.current;
    pendingFocal.current = null;
    if (focal) {
      el.scrollLeft = anchoredScroll(focal.scrollLeft, focal.x, focal.ratio);
      el.scrollTop = anchoredScroll(focal.scrollTop, focal.y, focal.ratio);
    } else {
      const { index, frac, left } = anchorRef.current;
      el.scrollTop = (layout.tops[index] ?? 0) + frac * (layout.heights[index] ?? 0);
      el.scrollLeft = left * Math.max(0, el.scrollWidth - el.clientWidth);
    }
    setScrollTop(el.scrollTop);
  }, [layout, box.width]);

  const rafRef = useRef(0);
  const onScroll = () => {
    if (rafRef.current) return;
    rafRef.current = window.requestAnimationFrame(() => {
      rafRef.current = 0;
      const el = scrollerRef.current;
      if (!el) return;
      setScrollTop(el.scrollTop);
      recordAnchor(el.scrollTop);
    });
  };
  useEffect(() => () => window.cancelAnimationFrame(rafRef.current), []);

  const reported = useRef<number | null>(null);
  useEffect(() => {
    if (!positioned || sizes.length === 0 || reported.current === current) return;
    reported.current = current;
    onPageChange?.(current + 1);
  }, [positioned, current, sizes.length, onPageChange]);

  const goTo = useCallback(
    (index: number, offset = 0) => {
      const el = scrollerRef.current;
      if (!el || layout.tops.length === 0) return;
      const target = Math.max(0, Math.min(numPages - 1, index));
      el.scrollTop = scrollTopFor(layout, target, offset, offset === 0 ? PAD : 0);
      setScrollTop(el.scrollTop);
      anchorRef.current = {
        ...anchorRef.current,
        index: target,
        frac: offset / (layout.heights[target] || 1),
      };
    },
    [layout, numPages],
  );

  // Nhảy trang theo yêu cầu từ ngoài (pageRequest). Chưa đặt vị trí đầu (khung chưa đo, đang ẩn):
  // ghi vào neo để lần đặt vị trí đầu dùng luôn, rồi nhảy lại khi đã sẵn sàng.
  const doneRequest = useRef<number | null>(null);
  useEffect(() => {
    if (!pageRequest || doneRequest.current === pageRequest.nonce) return;
    const index = Math.max(0, Math.min(numPages - 1, Math.trunc(pageRequest.page) - 1));
    if (!positioned) {
      anchorRef.current = { index, frac: 0, left: 0 };
      return;
    }
    doneRequest.current = pageRequest.nonce;
    goTo(index);
  }, [pageRequest, positioned, goTo, numPages]);

  const setZoom = useCallback(
    (next: ZoomMode) => {
      const el = scrollerRef.current;
      if (el) recordAnchor(el.scrollTop);
      setMode(next);
    },
    [recordAnchor],
  );

  // ---- Tô sáng / ghi chú / nét vẽ (P6-14): chỉ trang người học (có itemId) --------------------
  const annot = usePdfAnnotations(annotState, {
    numPages,
    loadPage,
    goTo: (page, frac) => {
      const index = page - 1;
      const h = layout.heights[index] ?? 0;
      goTo(index, Math.max(0, frac * h - box.height / 3));
    },
  });

  // ---- Chụm hai ngón và Ctrl + lăn chuột ----------------------------------------------------
  const zoomRef = useRef(zoom);
  useLayoutEffect(() => {
    zoomRef.current = zoom;
  }, [zoom]);
  const [pinch, setPinch] = useState<{ ratio: number; x: number; y: number } | null>(null);

  useEffect(() => {
    const el = scrollerRef.current;
    if (!el) return;
    let start: { distance: number; zoom: number; x: number; y: number } | null = null;
    let lastRatio = 1;

    const point = (e: TouchEvent) => {
      const rect = el.getBoundingClientRect();
      const [a, b] = [e.touches[0], e.touches[1]];
      if (!a || !b) return null;
      return {
        distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
        x: (a.clientX + b.clientX) / 2 - rect.left,
        y: (a.clientY + b.clientY) / 2 - rect.top,
      };
    };
    const onStart = (e: TouchEvent) => {
      if (e.touches.length !== 2) return;
      const p = point(e);
      if (!p) return;
      start = { ...p, zoom: zoomRef.current };
      lastRatio = 1;
    };
    const onMove = (e: TouchEvent) => {
      if (!start || e.touches.length !== 2) return;
      const p = point(e);
      if (!p) return;
      lastRatio = pinchZoom(start.zoom, start.distance, p.distance) / start.zoom;
      setPinch({ ratio: lastRatio, x: start.x + el.scrollLeft, y: start.y + el.scrollTop });
    };
    const onEnd = () => {
      if (!start) return;
      const s = start;
      start = null;
      setPinch(null);
      if (Math.abs(lastRatio - 1) < 0.01) return;
      pendingFocal.current = {
        x: s.x,
        y: s.y,
        ratio: lastRatio,
        scrollLeft: el.scrollLeft,
        scrollTop: el.scrollTop,
      };
      setMode(s.zoom * lastRatio);
    };
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const next = pinchZoom(zoomRef.current, 1, Math.exp(-e.deltaY * 0.01));
      const ratio = next / zoomRef.current;
      if (Math.abs(ratio - 1) < 0.001) return;
      pendingFocal.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        ratio,
        scrollLeft: el.scrollLeft,
        scrollTop: el.scrollTop,
      };
      setMode(next);
    };
    el.addEventListener('touchstart', onStart, { passive: true });
    el.addEventListener('touchmove', onMove, { passive: true });
    el.addEventListener('touchend', onEnd);
    el.addEventListener('touchcancel', onEnd);
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('touchstart', onStart);
      el.removeEventListener('touchmove', onMove);
      el.removeEventListener('touchend', onEnd);
      el.removeEventListener('touchcancel', onEnd);
      el.removeEventListener('wheel', onWheel);
    };
  }, []);

  // ---- Thanh bên --------------------------------------------------------------------------
  const [panel, setPanel] = useState<Panel>(null);
  const navigateFromPanel = useCallback(
    (index: number) => {
      goTo(index);
      if (!desktop) setPanel(null);
    },
    [goTo, desktop],
  );

  // ---- Tìm chữ ---------------------------------------------------------------------------
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [debounced, setDebounced] = useState('');
  const deferredQuery = useDeferredValue(debounced);
  // Chỉ mục chữ: đọc dần vào ref, mỗi 10 trang chụp một bản sang state để render.
  const textIndex = useRef<(TextEntry | undefined)[]>([]);
  const [entries, setEntries] = useState<readonly (TextEntry | undefined)[]>([]);
  const indexed = entries.length;
  const indexing = useRef(false);
  const [activeMatch, setActiveMatch] = useState(0);
  // Enter đầu tiên sau khi gõ nhảy tới chỗ khớp hiện tại, các lần sau mới sang chỗ kế.
  const [jumped, setJumped] = useState(false);
  // Trang đang đọc lúc gõ: chưa nhảy thì chỗ khớp "hiện tại" là chỗ đầu tiên từ trang này trở đi
  // (như trình xem PDF của trình duyệt), không phải chỗ đầu tài liệu.
  const [searchFrom, setSearchFrom] = useState(0);

  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(query), SEARCH_DEBOUNCE);
    return () => window.clearTimeout(id);
  }, [query]);

  useEffect(() => {
    if (deferredQuery.trim() === '' || indexing.current || indexed >= numPages) return;
    indexing.current = true;
    const run = { alive: true };
    void (async () => {
      for (let i = 0; i < numPages && run.alive; i++) {
        if (!textIndex.current[i]) {
          try {
            textIndex.current[i] = await readPageText(await loadPage(i));
          } catch {
            textIndex.current[i] = { pageText: { text: '', spans: [] }, items: [] };
          }
        }
        if (run.alive && (i % 10 === 9 || i === numPages - 1)) {
          setEntries(textIndex.current.slice(0, i + 1));
        }
      }
      indexing.current = false;
    })();
    return () => {
      run.alive = false;
      indexing.current = false;
    };
  }, [deferredQuery, indexed, numPages, loadPage]);

  const matches = useMemo(
    () =>
      searchOpen
        ? findMatches(
            entries.map((e) => e?.pageText),
            deferredQuery,
          )
        : [],
    [searchOpen, deferredQuery, entries],
  );
  const currentMatch = jumped ? activeMatch : firstMatchFrom(matches, searchFrom);
  const active: SearchMatch | null = matches[Math.min(currentMatch, matches.length - 1)] ?? null;

  const changeQuery = (value: string) => {
    setQuery(value);
    setActiveMatch(0);
    setJumped(false);
    setSearchFrom(current);
  };

  const showMatch = useCallback(
    (index: number) => {
      if (matches.length === 0) return;
      const i = ((index % matches.length) + matches.length) % matches.length;
      setActiveMatch(i);
      setJumped(true);
      const m = matches[i];
      if (!m) return;
      const entry = entries[m.page];
      const span = entry?.pageText.spans.find((s) => s.end > m.start);
      const item = span ? entry?.items[span.item] : undefined;
      const size = sizes[m.page];
      let offset = 0;
      if (item?.transform && size) {
        const pageHeightPts = size.height / PDF_TO_CSS;
        offset = Math.max(
          0,
          (pageHeightPts - (item.transform[5] ?? 0)) * cssScale - box.height / 3,
        );
      }
      goTo(m.page, offset);
    },
    [matches, entries, sizes, cssScale, box.height, goTo],
  );

  const openSearch = useCallback(() => {
    if (!searchOpen) {
      setSearchFrom(current);
      setJumped(false);
    }
    setSearchOpen(true);
    window.requestAnimationFrame(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    });
  }, [searchOpen, current]);
  const closeSearch = () => {
    setSearchOpen(false);
    scrollerRef.current?.focus({ preventScroll: true });
  };

  // ---- Toàn màn hình ----------------------------------------------------------------------
  const fs = useFullscreen(rootRef);
  const fullscreen = fs.active;
  const nativeFs = fs.native;
  const pseudoFs = fs.pseudo;

  // ---- Tải về -----------------------------------------------------------------------------
  const [downloading, setDownloading] = useState(false);
  const download = async () => {
    setDownloading(true);
    try {
      const data = await doc.getData();
      const url = URL.createObjectURL(new Blob([data.slice().buffer], { type: 'application/pdf' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slugify(title) || slugify(t('reader.pdf.downloadName'))}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
    } finally {
      setDownloading(false);
    }
  };

  // ---- Phím tắt ---------------------------------------------------------------------------
  const onKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement;
    const typing = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';
    if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'f') {
      e.preventDefault();
      openSearch();
      return;
    }
    if (e.key === 'Escape') {
      // Esc trong ô nổi / bảng Ghi chú thuộc về chúng (vd. huỷ soạn ghi chú), không đóng thanh
      // tìm hay thoát toàn màn hình.
      if (target.closest('[data-annot-popover], [data-annot-panel]')) return;
      if (searchOpen) {
        e.preventDefault();
        closeSearch();
      } else if (pseudoFs) {
        e.preventDefault();
        fs.exitPseudo();
      }
      return;
    }
    if (typing || e.altKey) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      // Trang tràn ngang (đang phóng to): ←/→ để trình duyệt cuộn ngang (WCAG 2.1.1). Trong
      // thanh tab của thanh bên: phím mũi tên chuyển tab, không đổi trang.
      if (target.closest('[role="tablist"]')) return;
      const el = scrollerRef.current;
      if (el && el.scrollWidth > el.clientWidth + 1) return;
    }
    switch (e.key) {
      case 'ArrowLeft':
      case 'PageUp':
        e.preventDefault();
        goTo(current - 1);
        break;
      case 'ArrowRight':
      case 'PageDown':
        e.preventDefault();
        goTo(current + 1);
        break;
      case 'Home':
        if (e.ctrlKey || target === scrollerRef.current) {
          e.preventDefault();
          goTo(0);
        }
        break;
      case 'End':
        if (e.ctrlKey || target === scrollerRef.current) {
          e.preventDefault();
          goTo(numPages - 1);
        }
        break;
      case '+':
      case '=':
        e.preventDefault();
        setZoom(zoomIn(zoom));
        break;
      case '-':
      case '_':
        e.preventDefault();
        setZoom(zoomOut(zoom));
        break;
      default:
    }
  };

  // Gắn bằng addEventListener: phím tắt áp cho cả vùng trình xem (kể cả thanh công cụ), không biến
  // khung chứa thành phần tử tương tác.
  const keyHandler = useRef(onKeyDown);
  useLayoutEffect(() => {
    keyHandler.current = onKeyDown;
  });
  // Phủ cả cửa sổ: trình xem là cả trang, nên phím tắt chạy cả khi chưa bấm vào đâu (focus ở body /
  // <main>). Phím trong hộp thoại, bảng nổi ngoài trình xem vẫn thuộc về chúng.
  const filled = fill !== undefined;
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const host: HTMLElement | Document = filled ? document : el;
    const outside = (target: EventTarget | null) =>
      !(target instanceof Node) || !(el.contains(target) || target.contains(el));
    const handler = (e: Event) => {
      if (!outside(e.target)) keyHandler.current(e as KeyboardEvent);
    };
    host.addEventListener('keydown', handler);
    // ↑ ↓ và phím cách cuộn được ngay khi mở, trừ khi người dùng đang đứng ở một điều khiển khác.
    const focused = document.activeElement;
    if (filled && (focused === null || focused.contains(el))) {
      scrollerRef.current?.focus({ preventScroll: true });
    }
    return () => host.removeEventListener('keydown', handler);
  }, [filled]);

  // ---- Ô số trang -------------------------------------------------------------------------
  const [pageDraft, setPageDraft] = useState<string | null>(null);
  const commitPage = () => {
    if (pageDraft === null) return;
    const n = Number.parseInt(pageDraft, 10);
    setPageDraft(null);
    if (Number.isFinite(n)) goTo(n - 1);
  };

  // ---- Render -----------------------------------------------------------------------------
  const pages = [];
  for (let i = range.first; i <= range.last; i++) {
    const size = sizes[i];
    if (!size) continue;
    const width = size.width * zoom;
    pages.push(
      <PdfPage
        key={i}
        index={i}
        loadPage={loadPage}
        retainer={retainer}
        cssScale={cssScale}
        top={layout.tops[i] ?? 0}
        // Căn giữa theo khung nhìn, không theo trang rộng nhất: một trang ngang giữa tài liệu dọc
        // không được đẩy mọi trang lệch phải (bị cắt trên điện thoại).
        left={Math.max(PAD, (Math.max(box.width, width + 2 * PAD) - width) / 2)}
        width={width}
        height={layout.heights[i] ?? 0}
        matches={searchOpen ? matches.filter((m) => m.page === i) : NO_MATCHES}
        activeMatch={searchOpen ? active : null}
        text={searchOpen ? entries[i] : undefined}
      />,
    );
    if (annot) {
      pages.push(
        <PdfPageOverlay
          key={`annot-${i}`}
          index={i}
          top={layout.tops[i] ?? 0}
          left={Math.max(PAD, (Math.max(box.width, width + 2 * PAD) - width) / 2)}
          width={width}
          height={layout.heights[i] ?? 0}
          cssScale={cssScale}
          ctl={annot}
        />,
      );
    }
  }

  const searchStatus =
    deferredQuery.trim() === ''
      ? ''
      : matches.length > 0
        ? t('reader.pdf.matchCount', {
            current: Math.min(currentMatch, matches.length - 1) + 1,
            total: matches.length,
          })
        : indexed < numPages
          ? t('reader.pdf.indexing', { done: indexed, total: numPages })
          : t('reader.pdf.noMatch');

  return (
    <div
      ref={rootRef}
      role="region"
      aria-label={t('reader.pdf.viewer', { title })}
      // Toàn màn hình: bỏ hẳn bo góc / viền / chiều cao của khung thường (cx chỉ nối chuỗi, class
      // nào thắng tuỳ thứ tự trong CSS) và className của trang gọi.
      className={
        pseudoFs
          ? cx('flex flex-col overflow-hidden bg-surface-2', PSEUDO_FULLSCREEN_CLASS)
          : nativeFs
            ? 'flex h-full flex-col overflow-hidden bg-surface-2'
            : fill
              ? FILL_CLASS
              : cx(FRAME_CLASS, className)
      }
    >
      {/*
        Thanh công cụ: dưới 640px chỉ giữ thứ cần cho ngón tay (zoom bằng chụm). Đủ 7 nút + ô số
        trang ở 375px (6×44 + ô 44 + "/ 999" + khe 2px ≈ 355px trong 367px) nên khe hẹp lại.
      */}
      <div
        data-toast-avoid=""
        className={cx(
          'flex items-center gap-0.5 border-b border-border bg-surface px-1 py-1 sm:gap-1 sm:px-2',
          fill && 'flex-wrap md:flex-nowrap',
        )}
      >
        {fill && (
          <PdfFillHeading
            fill={fullscreen ? { ...fill, back: null } : fill}
            title={title}
            className={fullscreen ? 'max-md:hidden' : undefined}
          />
        )}
        <IconButton
          label={t('reader.pdf.sidebarToggle')}
          icon={<PanelLeft className="size-5" aria-hidden="true" />}
          aria-pressed={panel !== null}
          onClick={() => setPanel((p) => (p ? null : 'outline'))}
        />
        {!fill && (
          <p className="hidden min-w-0 flex-1 truncate px-1 text-sm font-medium text-text sm:block">
            {title}
          </p>
        )}
        <div
          className={cx(
            'flex min-w-0 flex-1 items-center gap-0.5 sm:gap-1',
            fill ? 'sm:justify-end md:order-1 md:flex-none' : 'sm:flex-none',
          )}
        >
          <div className="flex flex-1 items-center justify-center gap-0.5 sm:flex-none sm:gap-1">
            <span className="hidden sm:inline-flex">
              <IconButton
                label={t('reader.pdf.prevPage')}
                icon={<ChevronLeft className="size-5" aria-hidden="true" />}
                disabled={current <= 0}
                onClick={() => goTo(current - 1)}
              />
            </span>
            <div className="flex items-center gap-1 text-sm text-muted">
              <input
                aria-label={t('reader.pdf.pageInput', { total: numPages })}
                inputMode="numeric"
                value={pageDraft ?? String(current + 1)}
                onChange={(e) => setPageDraft(e.target.value.replace(/\D/g, '').slice(0, 6))}
                onFocus={(e) => e.currentTarget.select()}
                onBlur={commitPage}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitPage();
                  }
                }}
                className="h-11 w-11 rounded-lg border border-border bg-surface text-center text-text sm:h-8 sm:w-12"
              />
              <span aria-hidden="true">/ {numPages}</span>
            </div>
            <span className="hidden sm:inline-flex">
              <IconButton
                label={t('reader.pdf.nextPage')}
                icon={<ChevronRight className="size-5" aria-hidden="true" />}
                disabled={current >= numPages - 1}
                onClick={() => goTo(current + 1)}
              />
            </span>
          </div>
          <div className="hidden items-center gap-1 sm:flex">
            <IconButton
              label={t('reader.pdf.zoomOut')}
              icon={<ZoomOut className="size-5" aria-hidden="true" />}
              onClick={() => setZoom(zoomOut(zoom))}
            />
            <span
              className={cx(
                'hidden w-12 text-center text-sm tabular-nums text-muted',
                // Tiêu đề cùng hàng với nút: màn hẹp nhường chỗ của số % cho tiêu đề.
                fill ? 'min-[900px]:block' : 'md:block',
              )}
              aria-live="polite"
            >
              {t('reader.pdf.zoomValue', { percent: zoomPercent(zoom) })}
            </span>
            <IconButton
              label={t('reader.pdf.zoomIn')}
              icon={<ZoomIn className="size-5" aria-hidden="true" />}
              onClick={() => setZoom(zoomIn(zoom))}
            />
            <IconButton
              label={t('reader.pdf.fitWidth')}
              icon={<MoveHorizontal className="size-5" aria-hidden="true" />}
              aria-pressed={mode === 'fit-width'}
              onClick={() => setZoom('fit-width')}
            />
            <IconButton
              label={t('reader.pdf.fitPage')}
              icon={<Scan className="size-5" aria-hidden="true" />}
              aria-pressed={mode === 'fit-page'}
              onClick={() => setZoom('fit-page')}
            />
          </div>
          {itemId && (
            <PdfBookmarks
              itemId={itemId}
              page={current + 1}
              numPages={numPages}
              onGoTo={(page) => goTo(page - 1)}
            />
          )}
          {annot && <PdfAnnotationsToggle ctl={annot} controls={annotBarId} />}
          <IconButton
            label={t('reader.pdf.search')}
            icon={<Search className="size-5" aria-hidden="true" />}
            aria-pressed={searchOpen}
            aria-controls={searchOpen ? searchId : undefined}
            onClick={() => (searchOpen ? closeSearch() : openSearch())}
          />
          <IconButton
            label={fullscreen ? t('reader.pdf.exitFullscreen') : t('reader.pdf.fullscreen')}
            icon={
              fullscreen ? (
                <Minimize className="size-5" aria-hidden="true" />
              ) : (
                <Maximize className="size-5" aria-hidden="true" />
              )
            }
            onClick={() => void fs.toggle()}
          />
          {allowDownload && (
            <IconButton
              label={t('reader.pdf.download')}
              icon={<Download className="size-5" aria-hidden="true" />}
              loading={downloading}
              onClick={() => void download()}
            />
          )}
        </div>
      </div>

      {annot?.barOpen && <PdfAnnotationsBar ctl={annot} id={annotBarId} />}

      {searchOpen && (
        <div
          id={searchId}
          role="search"
          data-toast-avoid=""
          className="flex items-center gap-1 border-b border-border bg-surface px-2 py-1"
        >
          <input
            ref={searchInputRef}
            type="search"
            value={query}
            aria-label={t('reader.pdf.searchLabel')}
            placeholder={t('reader.pdf.searchPlaceholder')}
            onChange={(e) => changeQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                showMatch(jumped ? activeMatch + (e.shiftKey ? -1 : 1) : currentMatch);
              }
            }}
            className="sv-search-input h-11 min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 text-sm text-text sm:h-8"
          />
          <span className="shrink-0 px-1 text-xs text-muted tabular-nums" role="status">
            {searchStatus}
          </span>
          <IconButton
            label={t('reader.pdf.prevMatch')}
            icon={<ChevronUp className="size-5" aria-hidden="true" />}
            disabled={matches.length === 0}
            onClick={() => showMatch(currentMatch - 1)}
          />
          <IconButton
            label={t('reader.pdf.nextMatch')}
            icon={<ChevronDown className="size-5" aria-hidden="true" />}
            disabled={matches.length === 0}
            onClick={() => showMatch(jumped ? activeMatch + 1 : currentMatch)}
          />
          <IconButton
            label={t('reader.pdf.closeSearch')}
            icon={<X className="size-5" aria-hidden="true" />}
            onClick={closeSearch}
          />
        </div>
      )}

      <div className="relative flex min-h-0 flex-1">
        {panel && (
          <>
            {!desktop && (
              <button
                type="button"
                aria-label={t('reader.pdf.hideSidebar')}
                className="absolute inset-0 z-10 bg-bg/60"
                onClick={() => setPanel(null)}
              />
            )}
            <aside
              aria-label={t('reader.pdf.sidebar')}
              className={cx(
                'flex w-64 shrink-0 flex-col border-r border-border bg-surface',
                !desktop && 'absolute inset-y-0 left-0 z-20 w-[min(85%,18rem)] shadow-lg',
              )}
            >
              <div
                role="tablist"
                aria-label={t('reader.pdf.sidebar')}
                className="flex border-b border-border p-1"
              >
                {(['outline', 'thumbs'] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    role="tab"
                    aria-selected={panel === p}
                    onClick={() => setPanel(p)}
                    className={cx(
                      'h-11 flex-1 rounded-lg text-sm font-medium sm:h-9',
                      panel === p ? 'bg-accent-soft text-accent' : 'text-muted hover:bg-surface-2',
                    )}
                  >
                    {p === 'outline' ? t('reader.pdf.outline') : t('reader.pdf.thumbnails')}
                  </button>
                ))}
              </div>
              <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto">
                {panel === 'outline' ? (
                  <PdfOutline doc={doc} onNavigate={navigateFromPanel} />
                ) : (
                  <PdfThumbnails
                    sizes={sizes}
                    loadPage={loadPage}
                    retainer={retainer}
                    currentIndex={current}
                    onSelect={navigateFromPanel}
                  />
                )}
              </div>
            </aside>
          </>
        )}

        <div
          ref={scrollerRef}
          // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- vùng cuộn phải focus được để cuộn bằng bàn phím (WCAG 2.1.1)
          tabIndex={0}
          aria-label={t('reader.pdf.pages')}
          onScroll={onScroll}
          data-pdf-scroller=""
          // Phủ cả cửa sổ thì vùng này là cả trang và nhận focus sẵn: không vẽ viền focus quanh nó.
          className={cx(
            'relative min-w-0 flex-1 touch-pan-x touch-pan-y overflow-auto overscroll-contain outline-none',
            !fill && 'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset',
          )}
        >
          <div
            ref={contentRef}
            className="relative"
            style={{
              height: layout.total,
              width: contentWidth,
              transform: pinch ? `scale(${pinch.ratio})` : undefined,
              transformOrigin: pinch ? `${pinch.x}px ${pinch.y}px` : undefined,
            }}
          >
            {pages}
          </div>
        </div>
      </div>
      {annot && <PdfAnnotationsLayer ctl={annot} scrollerRef={scrollerRef} />}
    </div>
  );
}

const NO_MATCHES: readonly SearchMatch[] = [];
