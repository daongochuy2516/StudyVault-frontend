import { useMemo, type ReactNode, type RefObject } from 'react';
import { useAssetUrls, type Asset } from '../../../api/assets';
import { ScrollArea, cx } from '../../../components/ui';
import { computeToc, extractAssetRefs, type SvlfLayout } from '../../../formats/svlf';
import { t } from '../../../i18n/t';
import { LessonView } from '../../lesson/LessonView';

export interface LessonPreviewProps {
  title: string;
  summary?: string | null;
  body: string;
  layout?: SvlfLayout;
  /** Hiện mục lục cạnh bài (từ 1024px); khung xem trước hẹp của trình soạn thì tắt. */
  showToc?: boolean;
  /** Asset của không gian (để ký URL cho các `asset:` thân bài gọi tới). */
  assets: readonly Asset[] | undefined;
  /** Đang tải danh sách asset / đang upload: khung ảnh hiện "đang tải" thay vì "thiếu". */
  loading?: boolean;
  scrollRef?: RefObject<HTMLDivElement | null>;
  className?: string;
  /** Phần đặt trên tiêu đề (vd. nhãn "Xem trước"). */
  header?: ReactNode;
}

/**
 * Xem trước bài học bằng chính phần trình bày của trình đọc (LessonView): Markdown đầy đủ có id
 * heading (`h-<slug>`, để mục lục và cuộn đồng bộ tìm được), ảnh `asset:` ký URL theo lô chỉ cho
 * các tên thân bài gọi tới.
 */
export function LessonPreview({
  title,
  summary,
  body,
  layout = 'flow',
  showToc = false,
  assets,
  loading = false,
  scrollRef,
  className,
  header,
}: LessonPreviewProps) {
  const names = useMemo(() => extractAssetRefs(body), [body]);
  const urls = useAssetUrls(assets, names);
  const toc = useMemo(() => (showToc ? computeToc(body) : []), [showToc, body]);
  return (
    <ScrollArea
      viewportRef={scrollRef}
      rootClassName={cx('flex min-h-0 flex-col', className)}
      className="min-h-0 flex-1 overflow-y-auto rounded-lg border border-border bg-surface p-4 sm:p-6"
    >
      {header}
      <LessonView
        body_md={body}
        toc={toc}
        showToc={showToc}
        layout={layout}
        resolveAsset={urls.resolve}
        assetsPending={urls.pending || loading}
        header={
          <header className="mb-6 flex flex-col gap-2">
            <h1 className="break-words text-2xl font-semibold text-text">
              {title.trim() || t('lessonAdmin.untitled')}
            </h1>
            {summary?.trim() && <p className="text-muted">{summary.trim()}</p>}
            {body.trim() === '' && (
              <p className="text-sm text-muted">{t('lessonAdmin.previewEmpty')}</p>
            )}
          </header>
        }
      />
    </ScrollArea>
  );
}
