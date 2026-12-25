import { ArrowLeft, ChevronLeft, Hammer } from 'lucide-react';
import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { isUnreachable, useOfflineItem } from '../../api/offline';
import { useSpaceItems, type Item } from '../../api/items';
import { useRecordView } from '../../api/views';
import type { OfflineQuizContext } from '../../api/quizzes';
import type { CachedItemMeta } from '../../lib/offline/quizCache';
import { useBareShell } from '../../components/bareShell';
import { PdfFillFrame, type PdfFill } from '../../components/pdf/PdfFillFrame';
import { Badge, EmptyState, LoadError, PageSkeleton, Spinner, cx } from '../../components/ui';
import { t } from '../../i18n/t';
import { NotFoundPage } from '../errors/NotFoundPage';
import { LinkCard } from './LinkCard';
import { recordRecent, useRecentScope } from './recent';
import { ItemTypeIcon, itemTypeLabel } from './spaceArt';
import { openedFromMe } from '../quiz/history/links';
import type { QuizMode } from '../quiz/types';
import type { GateAccess } from './types';

// Trình làm quiz là chunk riêng: trang không gian / mục link không phải tải engine + các màn quiz.
const QuizPage = lazy(() => import('../quiz/QuizPage'));
// Bài học / PDF / HTML cũng là chunk riêng (Markdown đầy đủ, pdf.js, khung sandbox).
const LessonReader = lazy(() => import('../lesson/LessonReader'));
const PdfItemView = lazy(() => import('../files/PdfItemView'));
const HtmlItemView = lazy(() => import('../files/HtmlItemView'));

function BackLink({ space }: { space: GateAccess['space'] }) {
  const [params] = useSearchParams();
  const fromMe = openedFromMe(params);
  return (
    <nav aria-label={t('item.breadcrumb')} className="print:hidden">
      <Link
        to={fromMe ? '/me' : `/s/${space.slug}`}
        className="-ml-2 inline-flex h-11 max-w-full items-center gap-1 rounded-lg px-2 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-text sm:h-9"
      >
        <ChevronLeft className="size-4 shrink-0" aria-hidden="true" />
        <span className="truncate">{fromMe ? t('progress.me.title') : space.title}</span>
      </Link>
    </nav>
  );
}

/**
 * Mục PDF phủ cả cửa sổ như trình xem của trình duyệt (D-65): không header, không lề; quay lại
 * không gian bằng nút đầu thanh công cụ. Tóm tắt của mục đã có ở trang không gian.
 */
function PdfItem({ space, item }: { space: GateAccess['space']; item: Item }) {
  useBareShell();
  const fill: PdfFill = {
    back: (
      <nav aria-label={t('item.breadcrumb')} className="shrink-0">
        <Link
          to={`/s/${space.slug}`}
          aria-label={t('item.backTo', { space: space.title })}
          data-tooltip={t('item.backTo', { space: space.title })}
          className="inline-flex size-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-text sm:size-9"
        >
          <ArrowLeft className="size-5" aria-hidden="true" />
        </Link>
      </nav>
    ),
    badge: item.status === 'draft' && <Badge tone="warning">{t('space.draft')}</Badge>,
  };
  return (
    <Suspense
      fallback={
        <PdfFillFrame fill={fill} title={item.title}>
          <Spinner size="lg" label={t('reader.pdf.loading')} />
        </PdfFillFrame>
      }
    >
      <PdfItemView itemId={item.id} title={item.title} fill={fill} />
    </Suspense>
  );
}

/** Ngữ cảnh lưu quiz offline: slug không gian / mục và space_access lúc mở. */
function offlineContext(
  access: GateAccess,
  item: { itemSlug: string; title: string; summary: string | null; isDraft: boolean },
): OfflineQuizContext {
  return { ...item, spaceSlug: access.space.slug, access };
}

interface QuizItemView {
  id: string;
  slug: string;
  title: string;
  summary: string | null;
  isDraft: boolean;
  /** Chế độ theo danh sách mục; quiz lưu offline không có. */
  modes?: QuizMode[] | null;
}

/**
 * Trang quiz trong trang mục. Cùng một hàm cho mục online và quiz đã lưu offline: cây giống hệt
 * nhau, nên có mạng lại (danh sách mục tải xong) React giữ nguyên trình làm quiz đang mở.
 */
function QuizItem({ access, quiz }: { access: GateAccess; quiz: QuizItemView }) {
  const { space } = access;
  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <BackLink space={space} />
      <Suspense fallback={<PageSkeleton variant="detail" />}>
        <QuizPage
          itemId={quiz.id}
          title={quiz.title}
          summary={quiz.summary}
          isDraft={quiz.isDraft}
          backHref={`/s/${space.slug}`}
          modes={quiz.modes}
          offline={offlineContext(access, {
            itemSlug: quiz.slug,
            title: quiz.title,
            summary: quiz.summary,
            isDraft: quiz.isDraft,
          })}
        />
      </Suspense>
    </div>
  );
}

interface Loaded<T> {
  key: string;
  value: T | null;
}

/** Đọc slug mục → quiz đã lưu (IndexedDB) rồi báo lên ItemPage; chỉ gắn khi mất mạng. */
function OfflineItemLoader({
  spaceSlug,
  itemSlug,
  onLoad,
}: {
  spaceSlug: string;
  itemSlug: string;
  onLoad: (loaded: Loaded<CachedItemMeta>) => void;
}) {
  const cached = useOfflineItem(spaceSlug, itemSlug);
  const done = !cached.isPending;
  const value = cached.data ?? null;
  const key = `${spaceSlug}/${itemSlug}`;
  useEffect(() => {
    if (done) onLoad({ key, value });
  }, [done, value, key, onLoad]);
  return null;
}

/** Trình xem mục (/s/:spaceSlug/:itemSlug): link, quiz, bài học, PDF, HTML. */
export function ItemPage({ access }: { access: GateAccess }) {
  const { space } = access;
  const { itemSlug = '' } = useParams();
  const query = useSpaceItems(space.id);
  const recentScope = useRecentScope();
  const item = query.data?.find((i) => i.slug === itemSlug);
  // Lượt xem mục (P6-24): khi đã tìm thấy mục, một lần mỗi phiên, không tính người sửa được.
  useRecordView(space.id, item?.id ?? null, item !== undefined && access.can_edit !== true);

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

  // Mất mạng: slug mục → quiz đã lưu offline của cùng danh tính (P6-20). Chỉ quiz có bản lưu.
  // Bản lưu còn dùng trong lúc danh sách mục chạy lại sau khi có mạng (không nháy skeleton).
  const unreachable = isUnreachable(query);
  const [fallback, setFallback] = useState<Loaded<CachedItemMeta> | null>(null);
  const saved = fallback?.key === `${space.slug}/${itemSlug}` ? fallback.value : undefined;
  const savedQuiz =
    query.data === undefined && (unreachable || query.isPending) ? saved : undefined;

  let body: ReactNode;
  if (item) body = renderItem(access, item);
  else if (savedQuiz) {
    body = (
      <QuizItem
        access={access}
        quiz={{
          id: savedQuiz.itemId,
          slug: savedQuiz.itemSlug,
          title: savedQuiz.title,
          summary: savedQuiz.summary,
          isDraft: savedQuiz.isDraft,
        }}
      />
    );
  } else if (unreachable) {
    body =
      saved === undefined ? (
        <PageSkeleton variant="detail" />
      ) : (
        <LoadError
          message={t('error.network')}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      );
  } else if (query.isPending) body = <PageSkeleton variant="detail" />;
  else if (query.isError) {
    body = <LoadError onRetry={() => void query.refetch()} retrying={query.isFetching} />;
  } else body = <NotFoundPage />;

  return (
    <>
      {unreachable && (
        <OfflineItemLoader spaceSlug={space.slug} itemSlug={itemSlug} onLoad={setFallback} />
      )}
      {body}
    </>
  );
}

function renderItem(access: GateAccess, item: Item): ReactNode {
  const { space } = access;
  if (item.type === 'quiz') {
    return (
      <QuizItem
        access={access}
        quiz={{
          id: item.id,
          slug: item.slug,
          title: item.title,
          summary: item.summary,
          isDraft: item.status === 'draft',
          modes: item.quizzes?.modes,
        }}
      />
    );
  }
  // key: sang PDF khác là một lượt xem mới (trang, zoom, ô tìm đặt lại).
  if (item.type === 'pdf') return <PdfItem key={item.id} space={space} item={item} />;
  return (
    // Quiz / bài học / HTML rộng hơn: cột lưới câu, mục lục + công cụ đọc, khung tài liệu.
    <div className={cx('mx-auto space-y-4', item.type === 'link' ? 'max-w-3xl' : 'max-w-6xl')}>
      <BackLink space={space} />

      {item.type === 'link' ? (
        <LinkCard item={item} />
      ) : item.type === 'lesson' ? (
        <Suspense fallback={<PageSkeleton variant="detail" />}>
          <LessonReader
            itemId={item.id}
            title={item.title}
            summary={item.summary}
            isDraft={item.status === 'draft'}
          />
        </Suspense>
      ) : item.type === 'html' ? (
        <article className="space-y-4">
          <header className="flex flex-wrap items-center gap-2">
            <ItemTypeIcon type={item.type} className="text-accent" />
            <span className="sr-only">{itemTypeLabel(item.type)}: </span>
            <h1 className="text-2xl font-semibold">{item.title}</h1>
            {item.status === 'draft' && <Badge tone="warning">{t('space.draft')}</Badge>}
          </header>
          {item.summary && <p className="text-muted">{item.summary}</p>}
          <Suspense fallback={<PageSkeleton variant="detail" />}>
            <HtmlItemView itemId={item.id} title={item.title} />
          </Suspense>
        </article>
      ) : (
        <article className="space-y-4">
          <header className="flex flex-wrap items-center gap-2">
            <ItemTypeIcon type={item.type} className="text-accent" />
            <span className="sr-only">{itemTypeLabel(item.type)}: </span>
            <h1 className="text-2xl font-semibold">{item.title}</h1>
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
