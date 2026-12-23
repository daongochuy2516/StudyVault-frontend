import { ArrowLeft, ExternalLink, FileX, Pencil, Sparkles } from 'lucide-react';
import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { assetsUsableBy, useAssetUrls, useSpaceAssets } from '../../../api/assets';
import { ApiError, errorMessage } from '../../../api/errors';
import { useItem, useItemMutations, type Item } from '../../../api/items';
import { useQuiz } from '../../../api/quizzes';
import { useAdminSpace, useSpaceRights } from '../../../api/spaces';
import { MarkdownAssetsProvider } from '../../../components/markdown/assets';
import {
  Badge,
  Button,
  ButtonLink,
  EmptyState,
  IconButton,
  LoadError,
  PageSkeleton,
  ScrollArea,
  cx,
  useNotify,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import { formatCount } from '../../../lib/format';
import type { QuizData } from '../../quiz/types';
import { ItemInfoForm } from '../spaces/ItemInfoForm';
import { statusLabelKey, statusTone, toStatus } from '../spaces/spaceMeta';
import { EditorAssetsProvider, explanationOnlyNames, type EditorAssetContext } from './InsertImage';
import { PaperTab } from '../paper/PaperTab';
import { IoTab } from './IoTab';
import { QuestionsTab } from './QuestionsTab';
import { SettingsTab } from './SettingsTab';
import { StatsTab } from './StatsTab';

interface EditorTabContext {
  item: Item;
  quiz: QuizData;
  spaceId: string;
  /** Tab đang hiện (tab đã mở thì vẫn gắn khi ẩn, để giữ bản nháp). */
  active: boolean;
}

interface EditorTabDef {
  /** Giá trị ?tab= (tab đầu tiên không ghi lên URL). */
  id: string;
  label: TranslationKey;
  /** Không có = luôn hiện. Tab ẩn thì ?tab= trỏ tới nó rơi về tab đầu. */
  visible?: (ctx: Omit<EditorTabContext, 'active'>) => boolean;
  render: (ctx: EditorTabContext) => ReactNode;
}

/*
  Các tab của trang soạn (điểm mở rộng, batch E): thêm tab = thêm một dòng vào mảng (vd. tab đề PDF
  của FD1). Tab đầu là mặc định.
*/
const EDITOR_TABS: readonly EditorTabDef[] = [
  {
    id: 'questions',
    label: 'quizAdmin.tab.questions',
    render: ({ quiz, active }) => <QuestionsTab quiz={quiz} active={active} />,
  },
  {
    id: 'settings',
    label: 'quizAdmin.tab.settings',
    render: ({ item, quiz }) => (
      <SettingsTab key={JSON.stringify(quiz.settings)} itemId={item.id} settings={quiz.settings} />
    ),
  },
  {
    id: 'io',
    label: 'quizAdmin.tab.io',
    render: ({ item, quiz }) => <IoTab quiz={quiz} slug={item.slug} />,
  },
  { id: 'stats', label: 'quizAdmin.tab.stats', render: ({ quiz }) => <StatsTab quiz={quiz} /> },
  {
    id: 'paper',
    label: 'paperImport.tab.label',
    visible: ({ quiz }) => Boolean(quiz.paper),
    render: (c) => <PaperTab {...c} />,
  },
];

const DEFAULT_TAB = EDITOR_TABS[0]!.id;

/** Trang soạn quiz: /admin/spaces/:spaceId/quiz/:itemId (09-ui-ux §3.7). */
export default function QuizEditorPage() {
  const { spaceId = '', itemId = '' } = useParams();
  const item = useItem(itemId);
  const quiz = useQuiz(itemId);
  // Từ 011 biên tập viên vào được /admin/spaces/…: đọc được mục (không gian công khai của người
  // khác) chưa chắc sửa được. Hỏi thẳng can_edit_space; không sửa được = như không tồn tại.
  const rights = useSpaceRights(spaceId);

  const back = (
    <Link
      to={`/admin/spaces/${spaceId}?tab=items`}
      className="inline-flex h-11 w-fit items-center gap-1 text-sm text-muted hover:text-text sm:h-auto"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      {t('quizAdmin.back')}
    </Link>
  );

  const notFound = (
    <EmptyState
      icon={<FileX className="size-6" aria-hidden="true" />}
      title={t('quizAdmin.notFound')}
      body={t('quizAdmin.notFoundBody')}
      action={
        <ButtonLink to={`/admin/spaces/${spaceId}?tab=items`} variant="secondary">
          {t('quizAdmin.back')}
        </ButtonLink>
      }
    />
  );

  let body;
  if (
    item.isPending ||
    (quiz.isPending && quiz.fetchStatus !== 'idle') ||
    (rights.isPending && rights.fetchStatus !== 'idle')
  ) {
    body = <PageSkeleton variant="detail" />;
  } else if (rights.isError && !rights.data) {
    body =
      rights.error instanceof ApiError && rights.error.code === 'not_found' ? (
        notFound
      ) : (
        <LoadError
          message={errorMessage(rights.error)}
          onRetry={() => void rights.refetch()}
          retrying={rights.isFetching}
        />
      );
  } else if (!rights.data?.canEdit) {
    body = notFound;
  } else if (item.isError || quiz.isError) {
    const err = item.error ?? quiz.error;
    body =
      err instanceof ApiError && err.code === 'not_found' ? (
        notFound
      ) : (
        <LoadError
          message={errorMessage(err)}
          onRetry={() => {
            void item.refetch();
            void quiz.refetch();
          }}
          retrying={item.isFetching || quiz.isFetching}
        />
      );
  } else if (item.data.type !== 'quiz' || item.data.space_id !== spaceId || !quiz.data) {
    body = notFound;
  } else {
    body = <Editor item={item.data} quiz={quiz.data} spaceId={spaceId} />;
  }

  return (
    <div className="flex flex-col gap-4">
      {back}
      {body}
    </div>
  );
}

function Editor({
  item,
  quiz,
  spaceId,
}: {
  item: Item;
  quiz: NonNullable<ReturnType<typeof useQuiz>['data']>;
  spaceId: string;
}) {
  const notify = useNotify();
  const space = useAdminSpace(spaceId);
  const { update } = useItemMutations(spaceId);
  // Hộp sửa tên / đường dẫn / nhóm; đổi key mỗi lần mở để form lấy giá trị đang lưu.
  const [infoOpen, setInfoOpen] = useState(false);
  const [infoSession, setInfoSession] = useState(0);
  const [params, setParams] = useSearchParams();
  const tabCtx = { item, quiz, spaceId };
  const tabs = EDITOR_TABS.filter((d) => d.visible?.(tabCtx) ?? true);
  const tabIds = tabs.map((d) => d.id);
  const rawTab = params.get('tab');
  const tab = rawTab && tabIds.includes(rawTab) ? rawTab : DEFAULT_TAB;
  const tabRefs = useRef<Partial<Record<string, HTMLButtonElement | null>>>({});
  const status = toStatus(item.status);
  const published = status === 'published';
  // Tab đã mở thì chỉ ẩn khi chuyển: giữ thay đổi chưa lưu ở Cài đặt / file đang nhập.
  const [visited, setVisited] = useState<ReadonlySet<string>>(() => new Set([tab]));
  if (!visited.has(tab)) setVisited(new Set([...visited, tab]));

  // Ảnh `asset:` (batch E, D-52): quiz dùng được ảnh dùng chung + ảnh riêng của quiz. Ký URL cho mọi
  // ảnh đó (xem trước trong trình soạn, ô chọn ảnh có sẵn) và cho ref server trả trong get_quiz_content
  // (phòng khi danh sách asset chưa tải / lỗi).
  const spaceAssets = useSpaceAssets(spaceId);
  const usableAssets = useMemo(
    () => assetsUsableBy(spaceAssets.data, item.id),
    [spaceAssets.data, item.id],
  );
  const signable = useMemo(() => {
    const byName = new Map<string, { name: string; storage_path: string }>();
    for (const ref of quiz.assets ?? []) byName.set(ref.name, ref);
    for (const a of usableAssets ?? []) if (a.mime.startsWith('image/')) byName.set(a.name, a);
    return [...byName.values()];
  }, [quiz.assets, usableAssets]);
  const assetUrls = useAssetUrls(signable);
  const explanationOnly = useMemo(() => explanationOnlyNames(quiz.questions), [quiz.questions]);
  const assetContext = useMemo<EditorAssetContext>(
    () => ({
      spaceId,
      itemId: item.id,
      assets: usableAssets,
      takenNames: spaceAssets.data?.map((a) => a.name) ?? [],
      secret: !quiz.settings.modes.includes('practice'),
      explanationOnly,
    }),
    [spaceId, item.id, usableAssets, spaceAssets.data, quiz.settings.modes, explanationOnly],
  );

  // Đổi tab chỉ đổi ?tab: giữ phần / bộ lọc / câu đang mở của tab Câu hỏi để quay lại không mất
  // bản nháp đang soạn (tab ẩn vẫn gắn, QuestionsTab không mở hộp thoại khi không active).
  const setTab = (next: string) => {
    setParams(
      (prev) => {
        const out = new URLSearchParams(prev);
        if (next === DEFAULT_TAB) out.delete('tab');
        else out.set('tab', next);
        return out;
      },
      { replace: true },
    );
  };

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const idx = tabIds.indexOf(tab);
    const n = tabIds.length;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % n;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + n) % n;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = n - 1;
    if (nextIdx === null) return;
    e.preventDefault();
    const next = tabIds[nextIdx];
    if (!next) return;
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  const togglePublish = () => {
    const next = published ? 'draft' : 'published';
    update.mutate(
      { id: item.id, patch: { status: next } },
      {
        onSuccess: () =>
          notify.success(
            t(next === 'published' ? 'admin.items.publishedToast' : 'admin.items.draftToast', {
              title: item.title,
            }),
          ),
        onError: (err) => notify.error(errorMessage(err)),
      },
    );
  };

  return (
    <>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="min-w-0 break-words text-lg font-semibold text-text sm:text-xl">
              {item.title}
            </h2>
            <IconButton
              size="sm"
              label={t('admin.itemInfo.open')}
              icon={<Pencil className="size-4" aria-hidden="true" />}
              onClick={() => {
                setInfoSession((n) => n + 1);
                setInfoOpen(true);
              }}
            />
            <Badge tone={statusTone(status)}>{t(statusLabelKey(status))}</Badge>
          </div>
          <p className="truncate text-xs text-muted">
            <span className="font-mono">
              {space.data ? `/s/${space.data.slug}/${item.slug}` : item.slug}
            </span>
            {' · '}
            {t('quizAdmin.questionCount', { count: formatCount(quiz.questions.length) })}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <ButtonLink
            to={`/admin/import?item=${item.id}`}
            className="flex-1 sm:flex-none"
            icon={<Sparkles className="size-4" aria-hidden="true" />}
          >
            {t('import.open')}
          </ButtonLink>
          {space.data && (
            <ButtonLink
              to={`/s/${space.data.slug}/${item.slug}`}
              target="_blank"
              rel="noopener"
              variant="secondary"
              className="flex-1 sm:flex-none"
              icon={<ExternalLink className="size-4" aria-hidden="true" />}
            >
              {t('admin.editor.view')}
              <span className="sr-only">{t('content.opensInNewTab')}</span>
            </ButtonLink>
          )}
          <Button
            variant={published ? 'secondary' : 'primary'}
            className="flex-1 sm:flex-none"
            loading={update.isPending}
            onClick={togglePublish}
          >
            {t(published ? 'admin.items.unpublish' : 'admin.items.publish')}
          </Button>
        </div>
      </header>
      <ItemInfoForm
        key={infoSession}
        open={infoOpen}
        onClose={() => setInfoOpen(false)}
        spaceId={spaceId}
        item={item}
      />

      <ScrollArea axis="x" rootClassName="-mx-4" className="overflow-x-auto px-4">
        <div
          role="tablist"
          aria-label={t('quizAdmin.tabs')}
          className="flex min-w-max gap-1 border-b border-border"
        >
          {tabs.map(({ id, label }) => {
            const selected = id === tab;
            return (
              <button
                key={id}
                ref={(el) => {
                  tabRefs.current[id] = el;
                }}
                type="button"
                role="tab"
                id={`quiz-tab-${id}`}
                aria-selected={selected}
                aria-controls={visited.has(id) ? `quiz-panel-${id}` : undefined}
                tabIndex={selected ? 0 : -1}
                onClick={() => setTab(id)}
                onKeyDown={onTabKey}
                className={cx(
                  '-mb-px inline-flex h-11 items-center whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors sm:h-10',
                  selected
                    ? 'border-accent text-text'
                    : 'border-transparent text-muted hover:text-text',
                )}
              >
                {t(label)}
              </button>
            );
          })}
        </div>
      </ScrollArea>

      <MarkdownAssetsProvider resolve={assetUrls.resolve} pending={assetUrls.pending}>
        <EditorAssetsProvider value={assetContext}>
          {tabs.map((def) =>
            visited.has(def.id) ? (
              <div
                key={def.id}
                role="tabpanel"
                id={`quiz-panel-${def.id}`}
                aria-labelledby={`quiz-tab-${def.id}`}
                hidden={def.id !== tab}
                className="pt-2"
              >
                {def.render({ ...tabCtx, active: def.id === tab })}
              </div>
            ) : null,
          )}
        </EditorAssetsProvider>
      </MarkdownAssetsProvider>
    </>
  );
}
