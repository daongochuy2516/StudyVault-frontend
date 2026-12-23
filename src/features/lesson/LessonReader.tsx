import {
  BookOpen,
  BookX,
  CircleCheck,
  Clock,
  FileText,
  Printer,
  TableOfContents,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useAssetUrls } from '../../api/assets';
import { ApiError, errorMessage } from '../../api/errors';
import { useLesson } from '../../api/lessons';
import { useAccountIdentity } from '../../auth/AuthContext';
import { PSEUDO_FULLSCREEN_CLASS, useFullscreen } from '../../components/useFullscreen';
import {
  Badge,
  Button,
  EmptyState,
  IconButton,
  LoadError,
  PageSkeleton,
  cx,
  useMediaQuery,
} from '../../components/ui';
import { t } from '../../i18n/t';
import { headingId, HEADING_ID_PREFIX } from '../../lib/slug';
import { useLessonProgress } from '../progress/useLessonPositionSync';
import { useRecentScope } from '../space/recent';
import { LessonAnnotations, LessonNotesButton } from './annotations/LessonAnnotations';
import { LessonItemContext } from './annotations/lessonItemContext';
import { FindBar } from './FindBar';
import { LessonBookmarkControls } from './LessonBookmarks';
import { LessonView } from './LessonView';
import { SPREAD_QUERY } from './PagedLessonView';
import { splitPages } from './pages';
import {
  readingRatio,
  readLocalPosition,
  worthResuming,
  writeLocalPosition,
  type ReadingPosition,
} from './position';
import { useReaderPrefs } from './prefs';
import { ReadAloudBar } from './ReadAloud';
import { ReaderToolbar } from './ReaderToolbar';
import { TocSheet } from './TocSheet';
import { useActiveHeading } from './useActiveHeading';
import { useFindInLesson } from './useFindInLesson';
import { speechSupported } from './useSpeech';

/** Từ 1024px: mục lục ở thanh bên trái, công cụ ở cột phải (09-ui-ux §3.5). */
export const WIDE_QUERY = '(min-width: 64rem)';
/** Bài ngắn hơn khung nhìn: mở đủ chừng này thì tính là đã đọc xong. */
export const SHORT_LESSON_DONE_MS = 15_000;
/** Tham số URL chọn cách xem (P6-13): `?layout=paged|flow`; không có = theo bố cục của bài. */
export const LAYOUT_PARAM = 'layout';

/** Cách xem trên URL; giá trị lạ = không chọn (theo bài). */
export function layoutFromSearch(search: string): 'flow' | 'paged' | null {
  const v = new URLSearchParams(search).get(LAYOUT_PARAM);
  return v === 'paged' || v === 'flow' ? v : null;
}

export interface LessonReaderProps {
  itemId: string;
  title: string;
  summary?: string | null;
  isDraft?: boolean;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

/** Slug heading trong `#h-<slug>`; null nếu neo không phải heading (hoặc mã hoá hỏng). */
export function slugFromHash(hash: string): string | null {
  const prefix = `#${HEADING_ID_PREFIX}`;
  if (!hash.startsWith(prefix)) return null;
  try {
    return decodeURIComponent(hash.slice(prefix.length)) || null;
  } catch {
    return null;
  }
}

/** Chờ phần tử có id xuất hiện trong `root` (Markdown tải lười), tối đa `timeoutMs`. */
function whenElement(
  root: HTMLElement,
  id: string,
  cb: (el: HTMLElement) => void,
  timeoutMs = 5000,
): () => void {
  const find = () => {
    const el = root.ownerDocument.getElementById(id);
    return el && root.contains(el) ? el : null;
  };
  const now = find();
  if (now) {
    cb(now);
    return () => {};
  }
  if (typeof MutationObserver === 'undefined') return () => {};
  const observer = new MutationObserver(() => {
    const el = find();
    if (el) {
      stop();
      cb(el);
    }
  });
  const timer = setTimeout(() => stop(), timeoutMs);
  function stop() {
    observer.disconnect();
    clearTimeout(timer);
  }
  observer.observe(root, { childList: true, subtree: true });
  return stop;
}

/**
 * Trình đọc bài học (P4-08) cho /s/:spaceSlug/:itemSlug. Thân bài hiển thị đúng như đã lưu,
 * mục lục lấy từ `toc` đã lưu, ảnh `asset:` ký URL theo lô (useAssetUrls). Nhớ vị trí trên máy
 * (localStorage theo danh tính) và trên tài khoản (useLessonProgress).
 */
export default function LessonReader({ itemId, title, summary, isDraft }: LessonReaderProps) {
  const query = useLesson(itemId);
  const lesson = query.data;
  const assets = useAssetUrls(lesson?.assets);
  const account = useAccountIdentity();
  const scope = useRecentScope();
  const sync = useLessonProgress(itemId, { enabled: account !== null });
  const [prefs, setPrefs] = useReaderPrefs();
  const wide = useMediaQuery(WIDE_QUERY, true);
  const spreadAvailable = useMediaQuery(SPREAD_QUERY, false);
  const location = useLocation();
  const navigate = useNavigate();

  const rootRef = useRef<HTMLDivElement>(null);
  const fs = useFullscreen(rootRef);
  const [article, setArticle] = useState<HTMLDivElement | null>(null);
  const [tocOpen, setTocOpen] = useState(false);
  // Bảng Ghi chú (tô sáng / ghi chú, P6-14).
  const [notesOpen, setNotesOpen] = useState(false);
  // Chỗ mở rộng cho thành phần nhúng trong thân bài (W10): biết mục đang đọc.
  const lessonItem = useMemo(() => ({ itemId }), [itemId]);
  const find = useFindInLesson(article);
  const findInputRef = useRef<HTMLInputElement>(null);
  const body = lesson?.body_md ?? '';
  // Đọc to: slug heading lúc bấm (đọc từ mục đang xem); null = đang tắt. Ghi kèm mục và thân bài
  // đang đọc: ItemPage giữ nguyên LessonReader khi chuyển sang bài khác (không có key), nên đổi
  // bài / nội dung thì tắt đọc (không đọc tiếp bài cũ trên trang bài mới).
  const [speaking, setSpeaking] = useState<{
    itemId: string;
    body: string;
    heading: string | null;
  } | null>(null);
  if (speaking && (speaking.itemId !== itemId || speaking.body !== body)) setSpeaking(null);
  const speakFrom =
    speaking && speaking.itemId === itemId && speaking.body === body ? speaking : null;
  const canSpeak = speechSupported();

  const toc = useMemo(() => lesson?.toc ?? [], [lesson?.toc]);
  const slugs = useMemo(() => toc.map((e) => e.slug), [toc]);
  const active = useActiveHeading(article, slugs);

  // ---- Tỉ lệ đã đọc ---------------------------------------------------------------------------
  const [ratio, setRatio] = useState(0);
  // Người đọc đã cuộn (hoặc đã nhảy tới chỗ đọc tiếp): từ đó mới ghi vị trí, kẻo lần mở bài ở
  // đầu trang ghi đè vị trí đã lưu trước khi người đọc kịp chọn "Đọc tiếp".
  const [interacted, setInteracted] = useState(false);
  const interactedRef = useRef(false);
  const markInteracted = useCallback(() => {
    if (interactedRef.current) return;
    interactedRef.current = true;
    setInteracted(true);
  }, []);
  useEffect(() => {
    if (!article) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const rect = article.getBoundingClientRect();
      const next = readingRatio(rect.top, rect.height, window.innerHeight);
      setRatio((prev) => (Math.abs(prev - next) < 0.002 ? prev : next));
    };
    const onScroll = () => {
      markInteracted();
      if (!frame) frame = requestAnimationFrame(measure);
    };
    const onResize = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    // Nội dung đổi cỡ (Markdown tải lười xong, ảnh tải xong, đổi cỡ chữ): đo lại.
    const resize =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => onResize());
    resize?.observe(article);
    // Bắt cả cuộn của cửa sổ lẫn của khung toàn màn hình (scroll không nổi bọt: dùng capture).
    document.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', onResize);
    return () => {
      if (frame) cancelAnimationFrame(frame);
      resize?.disconnect();
      document.removeEventListener('scroll', onScroll, { capture: true });
      window.removeEventListener('resize', onResize);
    };
  }, [article, markInteracted]);

  // ---- Vị trí đã lưu, hỏi "Đọc tiếp?" ----------------------------------------------------------
  const hashSlug = slugFromHash(location.hash);
  // Neo lúc mở trang (link chia sẻ). Neo do bấm mục lục đổi sau đó thì trình đọc đã tự cuộn.
  const [openingHash] = useState(hashSlug);
  const [saved, setSaved] = useState<{ itemId: string; position: ReadingPosition | null } | null>(
    null,
  );
  if (lesson && sync.ready && scope !== undefined && saved?.itemId !== itemId) {
    setSaved({ itemId, position: sync.initial ?? readLocalPosition(scope, itemId) });
  }
  const [resumeDismissed, setResumeDismissed] = useState(false);
  const resumeAt = saved?.itemId === itemId ? saved.position : null;
  const showResume =
    !resumeDismissed && hashSlug === null && body.trim() !== '' && worthResuming(resumeAt);

  const scrollToSlug = useCallback(
    (slug: string, smooth: boolean) => {
      if (!article) return () => {};
      return whenElement(article, headingId(slug), (el) => {
        el.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });
      });
    },
    [article],
  );

  const resume = () => {
    setResumeDismissed(true);
    markInteracted();
    const pos = resumeAt;
    if (!pos || !article) return;
    if (pos.heading && toc.some((e) => e.slug === pos.heading)) {
      scrollToSlug(pos.heading, false);
      return;
    }
    if (pos.ratio !== undefined) {
      const rect = article.getBoundingClientRect();
      const target = pos.ratio * Math.max(0, rect.height - window.innerHeight);
      const delta = rect.top + target;
      const scroller = fs.active ? rootRef.current : null;
      if (scroller) scroller.scrollBy({ top: delta });
      else window.scrollBy({ top: delta });
    }
  };

  // Mở bằng link có #h-<slug>: nội dung render lười nên tự cuộn khi heading xuất hiện.
  useEffect(() => {
    if (!openingHash || !article) return;
    return scrollToSlug(openingHash, false);
  }, [openingHash, article, scrollToSlug]);

  // ---- Ghi vị trí ------------------------------------------------------------------------------
  const ratioStep = Math.round(ratio * 100);
  const report = sync.report;
  useEffect(() => {
    if (!interacted || scope === undefined || !lesson) return;
    const position: ReadingPosition = { ratio: ratioStep / 100 };
    if (active) position.heading = active;
    writeLocalPosition(scope, itemId, position);
    report(position);
  }, [interacted, active, ratioStep, scope, itemId, lesson, report]);

  // Đọc tới cuối bài = đã đọc xong (một lần mỗi lượt mở). Bài ngắn (không cuộn được) thì tính sau
  // SHORT_LESSON_DONE_MS.
  const completedRef = useRef(false);
  const complete = sync.complete;
  const alreadyDone = sync.completedAt !== null;
  useEffect(() => {
    if (completedRef.current || alreadyDone || !lesson || body.trim() === '') return;
    if (ratio < 0.98) return;
    if (interacted) {
      completedRef.current = true;
      complete();
      return;
    }
    const timer = setTimeout(() => {
      completedRef.current = true;
      complete();
    }, SHORT_LESSON_DONE_MS);
    return () => clearTimeout(timer);
  }, [interacted, ratio, alreadyDone, lesson, body, complete]);

  // ---- Mục lục ---------------------------------------------------------------------------------
  const onNavigate = useCallback(
    (slug: string) => {
      setTocOpen(false);
      markInteracted();
      const el = document.getElementById(headingId(slug));
      if (!el) return;
      el.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
      // Trả focus cho heading để Tab tiếp tục từ mục vừa nhảy tới (heading không tự nhận focus).
      if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
      el.focus({ preventScroll: true });
      // Cập nhật #neo để copy link được, không thêm lịch sử.
      void navigate(
        { pathname: location.pathname, search: location.search, hash: headingId(slug) },
        { replace: true, preventScrollReset: true },
      );
    },
    [navigate, location.pathname, location.search, markInteracted],
  );

  // ---- Chế độ trang A4 (?layout=) -------------------------------------------------------------
  const layoutChoice = layoutFromSearch(location.search);
  // Dưới 640px nút sách trên thanh công cụ bị ẩn (hết chỗ): bài có ngắt trang thì có nút ở header.
  const multiPage = useMemo(() => splitPages(body).length > 1, [body]);
  const sheets = (layoutChoice ?? lesson?.layout ?? 'flow') === 'paged';
  const toggleSheets = () => {
    const next = sheets ? 'flow' : 'paged';
    const params = new URLSearchParams(location.search);
    // Trùng bố cục của bài thì bỏ tham số (URL gọn, đổi bố cục bài sau này vẫn theo).
    if (next === (lesson?.layout ?? 'flow')) params.delete(LAYOUT_PARAM);
    else params.set(LAYOUT_PARAM, next);
    const search = params.toString();
    // Thân bài dựng lại (DOM mới): dừng đọc to.
    setSpeaking(null);
    void navigate(
      { pathname: location.pathname, search: search ? `?${search}` : '', hash: location.hash },
      { replace: true, preventScrollReset: true },
    );
  };

  // ---- Dấu trang: nhảy tới heading hoặc đầu bài ------------------------------------------------
  const jumpTo = (slug: string | null) => {
    if (slug) {
      onNavigate(slug);
      return;
    }
    markInteracted();
    const scroller = fs.active ? rootRef.current : null;
    if (scroller) scroller.scrollTo({ top: 0 });
    else window.scrollTo({ top: 0 });
  };

  // ---- Ctrl F: mở ô tìm khi focus đang trong trình đọc (hoặc không ở đâu cả) -------------------
  const showFind = find.show;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.key.toLowerCase() !== 'f') return;
      const focus = document.activeElement;
      const root = rootRef.current;
      const inside = !focus || focus === document.body || (root !== null && root.contains(focus));
      if (!inside) return;
      e.preventDefault();
      showFind();
      requestAnimationFrame(() => {
        findInputRef.current?.focus();
        findInputRef.current?.select();
      });
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [showFind]);

  const openFind = () => {
    find.show();
    requestAnimationFrame(() => findInputRef.current?.focus());
  };

  // ---- Hiển thị --------------------------------------------------------------------------------
  if (query.isPending) return <PageSkeleton variant="detail" />;
  // Đọc lại nền lỗi mà đã có bài trong cache: giữ bài đang đọc, không thay bằng màn lỗi.
  if (query.isError && !query.data) {
    if (query.error instanceof ApiError && query.error.code === 'not_found') {
      return (
        <EmptyState
          icon={<BookX className="size-6" aria-hidden="true" />}
          title={t('lessonReader.notFound')}
          body={t('lessonReader.notFoundBody')}
        />
      );
    }
    return (
      <LoadError
        message={errorMessage(query.error)}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  }

  const data = query.data;
  const empty = data.body_md.trim() === '';
  const lessonTitle = data.title || title;
  const lessonSummary = data.summary ?? summary;
  const resumeHeading = resumeAt?.heading
    ? toc.find((e) => e.slug === resumeAt.heading)?.text
    : undefined;

  // Nút nổi (mục lục bên phải, Ghi chú bên trái dưới 640px): thanh đọc to nằm ở đáy thì đứng trên nó.
  const fabBottom = speakFrom
    ? fs.active
      ? 'bottom-[calc(6rem+env(safe-area-inset-bottom))]'
      : 'bottom-[calc(10rem+env(safe-area-inset-bottom))] sm:bottom-28'
    : fs.active
      ? 'bottom-[calc(1rem+env(safe-area-inset-bottom))]'
      : 'bottom-[calc(5rem+env(safe-area-inset-bottom))] sm:bottom-6';

  const toolbar = (
    <ReaderToolbar
      orientation={wide ? 'vertical' : 'horizontal'}
      prefs={prefs}
      onPrefs={setPrefs}
      fullscreen={fs.active}
      onFullscreen={() => void fs.toggle()}
      onFind={openFind}
      findOpen={find.open}
      bookmarks={
        empty ? undefined : (
          <>
            <LessonBookmarkControls itemId={itemId} activeSlug={active} toc={toc} onJump={jumpTo} />
            {/* Dưới 640px thanh công cụ hết chỗ: bảng Ghi chú mở bằng nút nổi. */}
            <LessonNotesButton
              itemId={itemId}
              onClick={() => setNotesOpen(true)}
              className="max-sm:hidden"
            />
          </>
        )
      }
      readAloud={
        canSpeak && !empty
          ? {
              active: speakFrom !== null,
              onToggle: () =>
                setSpeaking((v) => (v ? null : { itemId, body: data.body_md, heading: active })),
            }
          : undefined
      }
      sheets={empty ? undefined : { active: sheets, onToggle: toggleSheets }}
    />
  );

  const header = (
    <header className="mb-6 flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="text-2xl font-semibold sm:text-3xl">{lessonTitle}</h1>
        {isDraft && <Badge tone="warning">{t('space.draft')}</Badge>}
      </div>
      {lessonSummary && <p className="text-muted">{lessonSummary}</p>}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted">
        {data.reading_minutes > 0 && (
          <span className="inline-flex items-center gap-1">
            <Clock className="size-4" aria-hidden="true" />
            {t('lessonReader.minutes', { n: data.reading_minutes })}
          </span>
        )}
        {sync.completedAt && (
          <span className="inline-flex items-center gap-1 text-success">
            <CircleCheck className="size-4" aria-hidden="true" />
            {t('lessonReader.done')}
          </span>
        )}
        {data.tags.length > 0 && (
          <span className="flex flex-wrap items-center gap-1.5">
            <span className="sr-only">{t('lessonReader.tags')}: </span>
            {data.tags.map((tag) => (
              <Badge key={tag}>{tag}</Badge>
            ))}
          </span>
        )}
      </div>
      {!sheets && !empty && multiPage && (
        <Button
          size="sm"
          variant="ghost"
          icon={<BookOpen className="size-4" aria-hidden="true" />}
          onClick={toggleSheets}
          className="mt-1 self-start max-sm:h-11 sm:hidden print:hidden"
          data-paged-toggle-mobile=""
        >
          {t('paged.toPagedShort')}
        </Button>
      )}
      {sheets && !empty && (
        <div
          data-paged-bar=""
          className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted print:hidden"
        >
          <span className="me-auto">{t('paged.mode')}</span>
          {spreadAvailable && (
            <Button
              size="sm"
              variant="ghost"
              aria-pressed={prefs.spread}
              onClick={() => setPrefs({ spread: !prefs.spread })}
            >
              {t(prefs.spread ? 'paged.single' : 'paged.spread')}
            </Button>
          )}
          <Button size="sm" variant="ghost" onClick={toggleSheets} className="max-sm:h-11">
            {t('paged.toFlow')}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            icon={<Printer className="size-4" aria-hidden="true" />}
            onClick={() => window.print()}
            className="max-sm:h-11"
          >
            {t('paged.print')}
          </Button>
        </div>
      )}
      {showResume && (
        <div
          role="status"
          className="mt-2 flex flex-col gap-2 rounded-xl border border-accent/40 bg-accent-soft p-3 text-sm sm:flex-row sm:items-center print:hidden"
        >
          <p className="min-w-0 flex-1 text-text">
            {resumeHeading
              ? t('lessonReader.resume', { heading: resumeHeading })
              : t('lessonReader.resumeRatio', {
                  pct: Math.round((resumeAt?.ratio ?? 0) * 100),
                })}
          </p>
          <div className="flex gap-2">
            <Button size="sm" onClick={resume}>
              {t('lessonReader.resumeGo')}
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setResumeDismissed(true)}>
              {t('lessonReader.resumeDismiss')}
            </Button>
          </div>
        </div>
      )}
    </header>
  );

  return (
    <div
      ref={rootRef}
      role="region"
      aria-label={t('lessonReader.region', { title: lessonTitle })}
      className={cx(
        'relative',
        fs.pseudo
          ? cx(PSEUDO_FULLSCREEN_CLASS, 'overflow-y-auto bg-bg')
          : fs.native
            ? 'overflow-y-auto bg-bg'
            : null,
      )}
    >
      {/* Thanh tiến độ đọc mảnh trên cùng khung nhìn (09-ui-ux §3.5). */}
      <div
        role="progressbar"
        aria-label={t('lessonReader.progress')}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(ratio * 100)}
        className="pointer-events-none fixed inset-x-0 top-0 z-50 h-1 print:hidden"
      >
        <div
          className="h-full origin-left bg-accent transition-transform duration-150"
          style={{ transform: `scaleX(${empty ? 0 : ratio})` }}
        />
      </div>

      {/* Toàn màn hình: khung tự cuộn, nội dung căn giữa như trong trang. */}
      <div className={fs.active ? cx('mx-auto max-w-6xl px-4 pb-6', wide && 'pt-6') : undefined}>
        {!wide && (
          <div
            data-toast-avoid=""
            className={cx(
              'sticky z-30 -mx-4 mb-4 border-b border-border bg-bg/95 px-2 backdrop-blur print:hidden',
              fs.active ? 'top-0' : 'top-[calc(3.5rem+env(safe-area-inset-top))]',
            )}
          >
            {toolbar}
          </div>
        )}

        {find.open && (
          <FindBar
            ref={findInputRef}
            find={find}
            className={
              fs.active
                ? wide
                  ? 'top-[calc(0.5rem+env(safe-area-inset-top))]'
                  : 'top-[calc(3.75rem+env(safe-area-inset-top))]'
                : wide
                  ? 'top-[calc(4.5rem+env(safe-area-inset-top))]'
                  : 'top-[calc(7rem+env(safe-area-inset-top))]'
            }
          />
        )}

        <div className={cx(wide && 'grid grid-cols-[minmax(0,1fr)_auto] gap-6 print:block')}>
          {empty ? (
            <div>
              {header}
              <EmptyState
                icon={<FileText className="size-6" aria-hidden="true" />}
                title={t('lessonReader.empty')}
                body={t('lessonReader.emptyBody')}
              />
            </div>
          ) : (
            <LessonItemContext.Provider value={lessonItem}>
              <LessonView
                body_md={data.body_md}
                toc={toc}
                resolveAsset={assets.resolve}
                assetsPending={assets.pending}
                layout={data.layout}
                sheets={sheets}
                spread={prefs.spread}
                fontSize={prefs.fontSize}
                lineWidth={prefs.lineWidth}
                activeSlug={active}
                onNavigate={onNavigate}
                showToc={wide}
                tocClassName={fs.active ? 'top-6 max-h-[calc(100dvh-3rem)]' : undefined}
                articleRef={setArticle}
                header={header}
              />
            </LessonItemContext.Provider>
          )}
          {wide && (
            <div className={cx('sticky self-start print:hidden', fs.active ? 'top-6' : 'top-20')}>
              {toolbar}
            </div>
          )}
        </div>

        {/* Dưới 1024px: mục lục trong bottom sheet, mở bằng nút nổi (09-ui-ux §3.5). */}
        {!wide && !empty && toc.length > 0 && (
          <>
            <IconButton
              variant="primary"
              label={t('lessonReader.toc.open')}
              icon={<TableOfContents className="size-5" aria-hidden="true" />}
              onClick={() => setTocOpen(true)}
              className={cx('fixed right-4 z-30 shadow-lg print:hidden', fabBottom)}
            />
            <TocSheet
              open={tocOpen}
              onClose={() => setTocOpen(false)}
              toc={toc}
              active={active}
              onNavigate={onNavigate}
            />
          </>
        )}

        {!empty && (
          <LessonAnnotations
            itemId={itemId}
            article={article}
            toc={toc}
            panelOpen={notesOpen}
            onPanelOpenChange={setNotesOpen}
            fabClassName={fabBottom}
          />
        )}

        {speakFrom && article && !empty && (
          <ReadAloudBar
            key={`${itemId}:${sheets ? 'paged' : 'flow'}`}
            article={article}
            startHeading={speakFrom.heading}
            rate={prefs.speechRate}
            onRate={(speechRate) => setPrefs({ speechRate })}
            onClose={() => setSpeaking(null)}
            className={
              fs.active
                ? 'bottom-[calc(1rem+env(safe-area-inset-bottom))]'
                : 'bottom-[calc(5rem+env(safe-area-inset-bottom))] sm:bottom-6'
            }
          />
        )}
      </div>
    </div>
  );
}
