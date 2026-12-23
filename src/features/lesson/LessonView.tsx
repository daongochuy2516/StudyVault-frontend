import { Suspense, type ReactNode, type Ref } from 'react';
import { Markdown } from '../../components/Markdown';
import { MarkdownAssetsProvider, type AssetResolver } from '../../components/markdown/assets';
import { ScrollArea, cx } from '../../components/ui';
import { t } from '../../i18n/t';
import { LessonToc, type TocEntryLike } from './LessonToc';
import { PagedLessonBody } from './PagedLessonView';
import {
  DEFAULT_PREFS,
  FONT_SIZE_CLASS,
  LINE_WIDTH_CLASS,
  type FontSize,
  type LineWidth,
} from './prefs';

export type { TocEntryLike } from './LessonToc';

export interface LessonViewProps {
  /** Thân bài SVLF (không front matter), hiển thị đúng như đã lưu. */
  body_md: string;
  /** Mục lục đã lưu (`lessons.toc`) hoặc computeToc(body) khi xem trước. */
  toc: readonly TocEntryLike[];
  /** `asset:<tên>` → URL (signed URL, hoặc blob: khi xem trước). */
  resolveAsset?: AssetResolver;
  /** Đang ký URL ảnh: khung giữ chỗ hiện "đang tải" thay vì "thiếu ảnh". */
  assetsPending?: boolean;
  /** 'paged': ngắt trang `<!-- pagebreak -->` hiện thành vạch chia trang trên màn hình. */
  layout?: 'flow' | 'paged';
  /**
   * Hiện thân bài thành các tờ A4 (P6-13, trình đọc khi bố cục / người đọc chọn chế độ trang).
   * Bỏ qua `lineWidth` (tờ có bề rộng cố định). Xem trước của wizard không bật.
   */
  sheets?: boolean;
  /** Với `sheets`: hai trang cạnh nhau từ 1280px. */
  spread?: boolean;
  fontSize?: FontSize;
  lineWidth?: LineWidth;
  /** Slug heading đang đọc (tô trong mục lục). */
  activeSlug?: string | null;
  /** Bấm mục lục; không truyền = nhảy bằng neo `#h-<slug>` của trình duyệt. */
  onNavigate?: (slug: string) => void;
  /** Mục lục cạnh bài từ 1024px (mặc định: có khi toc không rỗng). Trình đọc tắt khi dùng bottom sheet riêng. */
  showToc?: boolean;
  /** Vị trí sticky của cột mục lục (`top-*` + `max-h-*`), thay mặc định (dưới header của app). */
  tocClassName?: string;
  /** Phần tử bọc thân bài: dùng cho tìm trong bài, theo dõi heading, tỉ lệ đã đọc. */
  articleRef?: Ref<HTMLDivElement>;
  /** Nội dung đặt trên thân bài, cùng cột (tiêu đề, banner "Đọc tiếp"…). */
  header?: ReactNode;
  className?: string;
}

// Ngắt trang khi bố cục 'paged': vạch đứt + khoảng trống trên màn hình; khi in vạch biến mất,
// chỉ còn break-after-page của chính nó (Markdown.tsx).
const PAGED =
  '[&_[data-pagebreak]]:my-10 [&_[data-pagebreak]]:border-t-2 [&_[data-pagebreak]]:border-dashed [&_[data-pagebreak]]:border-border print:[&_[data-pagebreak]]:my-0 print:[&_[data-pagebreak]]:border-0';

// Cỡ heading / code theo em để nút cỡ chữ phóng cả bài (Markdown đặt cỡ heading bằng rem).
const SCALE_WITH_FONT =
  '[&_h1]:text-[1.6em]! [&_h2]:text-[1.35em]! [&_h3]:text-[1.15em]! [&_pre]:text-[0.85em]! [&_table]:text-[0.9em]!';

/**
 * Phần trình bày của bài học: mục lục (thanh bên từ 1024px) + thân bài Markdown đầy đủ có id
 * heading. Không gọi API: trình đọc (LessonReader) và bước xem trước của wizard cùng dùng.
 */
export function LessonView({
  body_md,
  toc,
  resolveAsset,
  assetsPending,
  layout = 'flow',
  sheets = false,
  spread = false,
  fontSize = DEFAULT_PREFS.fontSize,
  lineWidth = DEFAULT_PREFS.lineWidth,
  activeSlug,
  onNavigate,
  showToc,
  tocClassName,
  articleRef,
  header,
  className,
}: LessonViewProps) {
  const withToc = (showToc ?? true) && toc.length > 0;
  return (
    <div
      className={cx(
        'grid gap-8 print:block',
        withToc ? 'lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]' : null,
        className,
      )}
    >
      {withToc && (
        <ScrollArea
          as="nav"
          aria-label={t('lessonReader.toc.title')}
          rootClassName={cx(
            'sticky hidden self-start lg:flex lg:flex-col print:hidden',
            tocClassName ?? 'top-20 max-h-[calc(100dvh-6rem)]',
          )}
          className="min-h-0 flex-1 overflow-y-auto pb-4"
        >
          <p className="mb-2 px-3 text-sm font-medium text-muted">{t('lessonReader.toc.title')}</p>
          <LessonToc toc={toc} active={activeSlug} onNavigate={onNavigate} />
        </ScrollArea>
      )}
      <div
        className={cx(
          'mx-auto w-full min-w-0',
          sheets ? null : LINE_WIDTH_CLASS[lineWidth],
          'print:max-w-none',
        )}
      >
        {sheets ? (
          <div className={cx('mx-auto', LINE_WIDTH_CLASS[lineWidth])}>{header}</div>
        ) : (
          header
        )}
        <div
          ref={articleRef}
          data-lesson-body=""
          data-view={sheets ? 'paged' : 'flow'}
          className={cx(
            'sv-lesson',
            sheets ? null : FONT_SIZE_CLASS[fontSize],
            !sheets && layout === 'paged' ? PAGED : null,
          )}
        >
          <MarkdownAssetsProvider resolve={resolveAsset} pending={assetsPending}>
            <Suspense fallback={<LessonBodySkeleton />}>
              {sheets ? (
                <PagedLessonBody
                  body_md={body_md}
                  spread={spread}
                  fontClassName={FONT_SIZE_CLASS[fontSize]}
                />
              ) : (
                <Markdown headingIds className={SCALE_WITH_FONT}>
                  {body_md}
                </Markdown>
              )}
            </Suspense>
          </MarkdownAssetsProvider>
        </div>
      </div>
    </div>
  );
}

function LessonBodySkeleton() {
  return (
    <div className="flex flex-col gap-3" role="status" aria-label={t('lessonReader.loading')}>
      {['w-3/4', 'w-full', 'w-11/12', 'w-full', 'w-2/3'].map((w, i) => (
        <div key={i} className={cx('h-4 animate-pulse rounded bg-surface-2', w)} />
      ))}
    </div>
  );
}
