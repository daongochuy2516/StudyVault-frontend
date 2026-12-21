import { Suspense, use, useLayoutEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Markdown } from '../../components/Markdown';
import { lazyChunk } from '../../components/markdown/lazyChunk';
import { cx, useMediaQuery } from '../../components/ui';
import { t } from '../../i18n/t';
import { headingId } from '../../lib/slug';
import {
  A4,
  headingRenames,
  namespaceId,
  sheetIdPrefix,
  sheetScale,
  splitPages,
  withDefinitions,
  type LessonPage,
} from './pages';

/*
  Chế độ trang A4 (P6-13): mỗi đoạn giữa hai `<!-- pagebreak -->` là một tờ 794 × 1123 px (A4 ở
  96 dpi, lề 15 mm), thu nhỏ cho vừa bề rộng; ≥ 1280px có thể xem hai trang cạnh nhau. Dưới 640px
  tờ co giãn theo màn hình (thu nhỏ A4 xuống 375px thì chữ còn ~8px, không đọc nổi). Khi in: mỗi tờ
  một trang giấy A4, lề 15 mm. Tờ cao hơn A4 thì dài ra, không tự chia (ghi trong 09-ui-ux).
*/

/** Từ 1280px: cho phép hai trang cạnh nhau. */
export const SPREAD_QUERY = '(min-width: 80rem)';
/** Dưới 640px: tờ co giãn theo bề rộng thay vì thu nhỏ. */
export const FLUID_QUERY = '(max-width: 39.99rem)';
const GAP = 24;

// In: khổ A4 lề 15 mm (thắng @page của index.css vì đứng sau trong tài liệu). CSP cho phép style
// nội tuyến (style-src 'unsafe-inline').
const PRINT_CSS = '@media print { @page { size: A4; margin: 15mm; } }';

// Cỡ heading / code theo em để nút cỡ chữ phóng cả tờ (giống LessonView).
const SCALE_WITH_FONT =
  '[&_h1]:text-[1.6em]! [&_h2]:text-[1.35em]! [&_h3]:text-[1.15em]! [&_pre]:text-[0.85em]! [&_table]:text-[0.9em]!';

// Cùng chunk với Markdown (svlf): slug heading của cả bài.
const loadSvlf = lazyChunk(() => import('../../formats/svlf'));

export interface PagedLessonBodyProps {
  body_md: string;
  /** Người đọc chọn hai trang cạnh nhau (chỉ có tác dụng từ 1280px). */
  spread: boolean;
  /** Class cỡ chữ (FONT_SIZE_CLASS). */
  fontClassName?: string;
}

/** Thân bài dạng các tờ A4. Phải nằm trong <Suspense> (đọc chunk svlf bằng use()). */
export function PagedLessonBody({ body_md, spread, fontClassName }: PagedLessonBodyProps) {
  const svlf = use(loadSvlf());
  // Mỗi tờ kèm định nghĩa link tham chiếu / chú thích của cả bài (pages.ts).
  const pages = useMemo(() => withDefinitions(body_md, splitPages(body_md)), [body_md]);
  const renames = useMemo(() => {
    if (!svlf) return pages.map(() => new Map<string, string>());
    const global = svlf.listHeadings(body_md);
    return pages.map((p) => headingRenames(global, p, svlf.listHeadings(p.source)));
  }, [svlf, body_md, pages]);

  const fluid = useMediaQuery(FLUID_QUERY, false);
  const wide = useMediaQuery(SPREAD_QUERY, false);
  const columns: 1 | 2 = spread && wide && !fluid && pages.length > 1 ? 2 : 1;

  const containerRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const scale = fluid ? 1 : sheetScale(width, columns, GAP);

  return (
    <div ref={containerRef} data-paged="" className="w-full min-w-0">
      <style>{PRINT_CSS}</style>
      <div
        className={cx(
          'grid justify-center print:block',
          columns === 2 ? 'grid-cols-[repeat(2,auto)] items-start gap-6' : 'grid-cols-1 gap-6',
          // Bỏ hệ số thu nhỏ khi in (style nội tuyến thua !important).
          'print:[zoom:1]!',
        )}
        style={scale !== 1 ? { zoom: scale } : undefined}
      >
        {pages.map((page, i) => (
          <Sheet
            key={`${page.startLine}`}
            page={page}
            renames={renames[i] ?? EMPTY}
            number={i + 1}
            total={pages.length}
            fluid={fluid}
            fontClassName={fontClassName}
          />
        ))}
      </div>
    </div>
  );
}

const EMPTY = new Map<string, string>();

interface SheetProps {
  page: LessonPage;
  renames: ReadonlyMap<string, string>;
  number: number;
  total: number;
  fluid: boolean;
  fontClassName?: string;
}

function Sheet({ page, renames, number, total, fluid, fontClassName }: SheetProps) {
  const ref = useRef<HTMLElement>(null);
  return (
    <section
      ref={ref}
      aria-label={t('paged.sheet', { n: number, total })}
      data-sheet={number}
      className={cx(
        'relative flex flex-col rounded-sm border border-border bg-surface shadow-sm',
        fluid ? 'w-full px-4 py-6' : null,
        // In: tờ là trang giấy (lề do @page lo), không viền / bóng / cỡ cố định.
        'print:w-auto! print:min-h-0! print:break-after-page print:border-0 print:p-0! print:shadow-none print:last:break-after-auto',
        fontClassName,
      )}
      style={fluid ? undefined : { width: A4.width, minHeight: A4.height, padding: A4.margin }}
    >
      <Suspense fallback={<SheetSkeleton />}>
        <Markdown headingIds className={SCALE_WITH_FONT}>
          {page.source}
        </Markdown>
        <FixSheetIds sheetRef={ref} renames={renames} number={number} />
      </Suspense>
      <p
        aria-hidden="true"
        className="mt-auto pt-6 text-center text-xs text-muted tabular-nums print:hidden"
      >
        {number} / {total}
      </p>
    </section>
  );
}

/**
 * Sửa id trong DOM của tờ sau khi render (React chỉ đặt lại thuộc tính khi prop đổi giữa hai lần
 * render, mà nguồn tờ không đổi thì prop không đổi: id đã sửa được giữ). Chạy lại sau mỗi lần
 * commit cho chắc (rẻ: vài phần tử).
 * - Heading: id tờ tự đánh số → id của cả bài (xem pages.ts).
 * - Chú thích (từ tờ 2): id `user-content-…` (fn-1, fnref-1, footnote-label) trùng giữa các tờ
 *   dùng cùng chú thích → thêm tiền tố theo tờ, sửa cả href và aria-describedby trỏ tới chúng.
 */
function FixSheetIds({
  sheetRef,
  renames,
  number,
}: {
  sheetRef: RefObject<HTMLElement | null>;
  renames: ReadonlyMap<string, string>;
  number: number;
}) {
  useLayoutEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    if (renames.size > 0) {
      // Gom trước rồi mới đổi: chuỗi đổi a → a-1, a-1 → a-2 không được bắt nhầm phần tử vừa đổi.
      const found: Array<[HTMLElement, string, string]> = [];
      for (const el of Array.from(sheet.querySelectorAll<HTMLElement>('[id]'))) {
        if (!el.id.startsWith('h-')) continue;
        // Đã đổi ở lần trước: tra theo slug gốc của tờ (đã ghi lại), không theo id hiện tại.
        const local = el.dataset.localSlug ?? el.id.slice(2);
        const to = renames.get(local);
        if (to !== undefined) found.push([el, local, to]);
      }
      for (const [el, local, to] of found) {
        const id = headingId(to);
        el.dataset.localSlug = local;
        el.id = id;
        const anchor = el.querySelector<HTMLAnchorElement>('a[data-heading-anchor]');
        if (anchor) anchor.setAttribute('href', `#${id}`);
      }
    }
    const prefix = sheetIdPrefix(number);
    if (!prefix) return;
    for (const el of Array.from(sheet.querySelectorAll<HTMLElement>('[id^="user-content-"]'))) {
      el.id = namespaceId(el.id, prefix);
    }
    for (const a of Array.from(sheet.querySelectorAll<HTMLElement>('a[href^="#user-content-"]'))) {
      const href = a.getAttribute('href') ?? '';
      a.setAttribute('href', `#${namespaceId(href.slice(1), prefix)}`);
    }
    for (const attr of ['aria-describedby', 'aria-labelledby']) {
      for (const el of Array.from(sheet.querySelectorAll<HTMLElement>(`[${attr}]`))) {
        const value = el.getAttribute(attr) ?? '';
        const next = value
          .split(/\s+/)
          .map((id) => namespaceId(id, prefix))
          .join(' ');
        if (next !== value) el.setAttribute(attr, next);
      }
    }
  });
  return null;
}

function SheetSkeleton() {
  return (
    <div className="flex flex-col gap-3" role="status" aria-label={t('lessonReader.loading')}>
      {['w-3/4', 'w-full', 'w-11/12', 'w-full', 'w-2/3'].map((w, i) => (
        <div key={i} className={cx('h-4 animate-pulse rounded bg-surface-2', w)} />
      ))}
    </div>
  );
}
