import { ArrowLeft, ExternalLink, FileX, Sparkles } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { ApiError, errorMessage } from '../../../api/errors';
import { useItem, useItemMutations, type Item } from '../../../api/items';
import { useQuiz } from '../../../api/quizzes';
import { useAdminSpace, useSpaceRights } from '../../../api/spaces';
import {
  Badge,
  Button,
  ButtonLink,
  EmptyState,
  LoadError,
  PageSkeleton,
  cx,
  useNotify,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import { formatCount } from '../../../lib/format';
import { statusLabelKey, statusTone, toStatus } from '../spaces/spaceMeta';
import { IoTab } from './IoTab';
import { QuestionsTab } from './QuestionsTab';
import { QUIZ_EDITOR_TABS, toQuizEditorTab, type QuizEditorTab } from './quizEditorMeta';
import { SettingsTab } from './SettingsTab';
import { StatsTab } from './StatsTab';

const TAB_LABELS: Record<QuizEditorTab, TranslationKey> = {
  questions: 'quizAdmin.tab.questions',
  settings: 'quizAdmin.tab.settings',
  io: 'quizAdmin.tab.io',
  stats: 'quizAdmin.tab.stats',
};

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
  const [params, setParams] = useSearchParams();
  const tab = toQuizEditorTab(params.get('tab'));
  const tabRefs = useRef<Partial<Record<QuizEditorTab, HTMLButtonElement | null>>>({});
  const status = toStatus(item.status);
  const published = status === 'published';
  // Tab đã mở thì chỉ ẩn khi chuyển: giữ thay đổi chưa lưu ở Cài đặt / file đang nhập.
  const [visited, setVisited] = useState<ReadonlySet<QuizEditorTab>>(() => new Set([tab]));
  if (!visited.has(tab)) setVisited(new Set([...visited, tab]));

  // Đổi tab chỉ đổi ?tab: giữ phần / bộ lọc / câu đang mở của tab Câu hỏi để quay lại không mất
  // bản nháp đang soạn (tab ẩn vẫn gắn, QuestionsTab không mở hộp thoại khi không active).
  const setTab = (next: QuizEditorTab) => {
    setParams(
      (prev) => {
        const out = new URLSearchParams(prev);
        if (next === 'questions') out.delete('tab');
        else out.set('tab', next);
        return out;
      },
      { replace: true },
    );
  };

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const idx = QUIZ_EDITOR_TABS.indexOf(tab);
    const n = QUIZ_EDITOR_TABS.length;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % n;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + n) % n;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = n - 1;
    if (nextIdx === null) return;
    e.preventDefault();
    const next = QUIZ_EDITOR_TABS[nextIdx];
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

      <div className="-mx-4 overflow-x-auto px-4">
        <div
          role="tablist"
          aria-label={t('quizAdmin.tabs')}
          className="flex min-w-max gap-1 border-b border-border"
        >
          {QUIZ_EDITOR_TABS.map((id) => {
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
                {t(TAB_LABELS[id])}
              </button>
            );
          })}
        </div>
      </div>

      {QUIZ_EDITOR_TABS.map((id) =>
        visited.has(id) ? (
          <div
            key={id}
            role="tabpanel"
            id={`quiz-panel-${id}`}
            aria-labelledby={`quiz-tab-${id}`}
            hidden={id !== tab}
            className="pt-2"
          >
            {id === 'questions' && <QuestionsTab quiz={quiz} active={tab === 'questions'} />}
            {id === 'settings' && (
              <SettingsTab
                key={JSON.stringify(quiz.settings)}
                itemId={item.id}
                settings={quiz.settings}
              />
            )}
            {id === 'io' && <IoTab quiz={quiz} slug={item.slug} />}
            {id === 'stats' && <StatsTab quiz={quiz} />}
          </div>
        ) : null,
      )}
    </>
  );
}
