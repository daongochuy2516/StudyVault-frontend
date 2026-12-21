import { ChevronLeft, Hammer } from 'lucide-react';
import { lazy, Suspense, useEffect } from 'react';
import { Link, useParams } from 'react-router';
import { useSpaceItems } from '../../api/items';
import { Badge, EmptyState, LoadError, PageSkeleton, cx } from '../../components/ui';
import { t } from '../../i18n/t';
import { NotFoundPage } from '../errors/NotFoundPage';
import { LinkCard } from './LinkCard';
import { recordRecent, useRecentScope } from './recent';
import { ItemTypeIcon, itemTypeLabel } from './spaceArt';
import type { GateAccess } from './types';

// Trình làm quiz là chunk riêng: trang không gian / mục link không phải tải engine + các màn quiz.
const QuizPage = lazy(() => import('../quiz/QuizPage'));
// Bài học / PDF / HTML cũng là chunk riêng (Markdown đầy đủ, pdf.js, khung sandbox).
const LessonReader = lazy(() => import('../lesson/LessonReader'));
const PdfItemView = lazy(() => import('../files/PdfItemView'));
const HtmlItemView = lazy(() => import('../files/HtmlItemView'));

/** Trình xem mục (/s/:spaceSlug/:itemSlug): link, quiz, bài học, PDF, HTML. */
export function ItemPage({ access }: { access: GateAccess }) {
  const { space } = access;
  const { itemSlug = '' } = useParams();
  const query = useSpaceItems(space.id);
  const recentScope = useRecentScope();
  const item = query.data?.find((i) => i.slug === itemSlug);

  // Ghi "gần đây" sau khi chắc chắn xem được mục (đã qua SpaceGate và tìm thấy).
  // Phụ thuộc vào giá trị nguyên thuỷ: refetch tạo object mới nhưng không phải lượt mở mới.
  const foundSlug = item?.slug;
  const foundTitle = item?.title;
  const foundType = item?.type;
  useEffect(() => {
    if (recentScope === undefined) return;
    if (!foundSlug || foundTitle === undefined || !foundType) return;
    recordRecent(recentScope, {
      spaceSlug: space.slug,
      spaceTitle: space.title,
      itemSlug: foundSlug,
      itemTitle: foundTitle,
      itemType: foundType,
    });
  }, [recentScope, foundSlug, foundTitle, foundType, space.slug, space.title]);

  if (query.isPending) return <PageSkeleton variant="detail" />;
  if (query.isError) {
    return <LoadError onRetry={() => void query.refetch()} retrying={query.isFetching} />;
  }
  if (!item) return <NotFoundPage />;

  return (
    // Quiz / bài học / PDF / HTML rộng hơn: cột lưới câu, mục lục + công cụ đọc, khung tài liệu.
    <div className={cx('mx-auto space-y-4', item.type === 'link' ? 'max-w-3xl' : 'max-w-6xl')}>
      <nav aria-label={t('item.breadcrumb')} className="print:hidden">
        <Link
          to={`/s/${space.slug}`}
          className="-ml-2 inline-flex h-11 max-w-full items-center gap-1 rounded-lg px-2 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-text sm:h-9"
        >
          <ChevronLeft className="size-4 shrink-0" aria-hidden="true" />
          <span className="truncate">{space.title}</span>
        </Link>
      </nav>

      {item.type === 'link' ? (
        <LinkCard item={item} />
      ) : item.type === 'quiz' ? (
        <Suspense fallback={<PageSkeleton variant="detail" />}>
          <QuizPage
            itemId={item.id}
            title={item.title}
            summary={item.summary}
            isDraft={item.status === 'draft'}
            backHref={`/s/${space.slug}`}
          />
        </Suspense>
      ) : item.type === 'lesson' ? (
        <Suspense fallback={<PageSkeleton variant="detail" />}>
          <LessonReader
            itemId={item.id}
            title={item.title}
            summary={item.summary}
            isDraft={item.status === 'draft'}
          />
        </Suspense>
      ) : item.type === 'pdf' || item.type === 'html' ? (
        <article className="space-y-4">
          <header className="flex flex-wrap items-center gap-2">
            <ItemTypeIcon type={item.type} className="text-accent" />
            <span className="sr-only">{itemTypeLabel(item.type)}: </span>
            <h1 className="text-2xl font-bold">{item.title}</h1>
            {item.status === 'draft' && <Badge tone="warning">{t('space.draft')}</Badge>}
          </header>
          {item.summary && <p className="text-muted">{item.summary}</p>}
          <Suspense fallback={<PageSkeleton variant="detail" />}>
            {item.type === 'pdf' ? (
              <PdfItemView itemId={item.id} title={item.title} />
            ) : (
              <HtmlItemView itemId={item.id} title={item.title} />
            )}
          </Suspense>
        </article>
      ) : (
        <article className="space-y-4">
          <header className="flex flex-wrap items-center gap-2">
            <ItemTypeIcon type={item.type} className="text-accent" />
            <span className="sr-only">{itemTypeLabel(item.type)}: </span>
            <h1 className="text-2xl font-bold">{item.title}</h1>
            {item.status === 'draft' && <Badge tone="warning">{t('space.draft')}</Badge>}
          </header>
          {item.summary && <p className="text-muted">{item.summary}</p>}
          <EmptyState
            icon={<Hammer className="size-6" aria-hidden="true" />}
            title={t('item.comingSoon')}
            body={t('item.comingSoonBody')}
          />
        </article>
      )}
    </div>
  );
}
