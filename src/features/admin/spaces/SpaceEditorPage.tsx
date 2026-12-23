import { ArrowLeft, ExternalLink, FolderX } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { ApiError, errorMessage } from '../../../api/errors';
import {
  useAdminSpace,
  useSpaceMutations,
  useSpaceRights,
  type Space,
  type SpaceRights,
} from '../../../api/spaces';
import {
  Badge,
  Button,
  ButtonLink,
  EmptyState,
  LoadError,
  PageSkeleton,
  ScrollArea,
  cx,
  useNotify,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import { statusLabelKey, statusTone, toStatus } from './spaceMeta';
import { SPACE_TABS, resolveTab, visibleTabs } from './tabs';

export default function SpaceEditorPage() {
  const { spaceId = '' } = useParams();
  const space = useAdminSpace(spaceId);
  // Đọc được dòng spaces chưa chắc sửa được (biên tập viên đọc được không gian công khai của
  // người khác): hỏi thẳng can_edit_space / can_manage_space.
  const rights = useSpaceRights(spaceId);

  const back = (
    <Link
      to="/admin/spaces"
      className="inline-flex h-11 w-fit items-center gap-1 text-sm text-muted hover:text-text sm:h-auto"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      {t('admin.spaces.back')}
    </Link>
  );

  if (space.isPending || rights.isPending) return <PageSkeleton variant="detail" />;
  if (space.isError || rights.isError || !rights.data.canEdit) {
    const error = space.error ?? rights.error;
    // Không lỗi mà không sửa được = như không tồn tại (không lộ không gian của người khác).
    const notFound = !error || (error instanceof ApiError && error.code === 'not_found');
    return (
      <div className="flex flex-col gap-4">
        {back}
        {notFound ? (
          <EmptyState
            icon={<FolderX className="size-6" aria-hidden="true" />}
            title={t('admin.editor.notFound')}
            body={t('admin.editor.notFoundBody')}
            action={
              <ButtonLink to="/admin/spaces" variant="secondary">
                {t('admin.spaces.back')}
              </ButtonLink>
            }
          />
        ) : (
          <LoadError
            message={errorMessage(error)}
            onRetry={() => {
              void space.refetch();
              void rights.refetch();
            }}
            retrying={space.isFetching || rights.isFetching}
          />
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {back}
      <Editor space={space.data} rights={rights.data} />
    </div>
  );
}

function Editor({ space, rights }: { space: Space; rights: SpaceRights }) {
  const notify = useNotify();
  const { publish } = useSpaceMutations();
  const [params, setParams] = useSearchParams();
  const tabs = visibleTabs(SPACE_TABS, rights);
  const defaultTab = tabs[0]?.id;
  const tab = resolveTab(tabs, params.get('tab'))?.id ?? '';
  const tabRefs = useRef<Partial<Record<string, HTMLButtonElement | null>>>({});
  const status = toStatus(space.status);
  const published = status === 'published';
  // Tab đã mở thì giữ nguyên (chỉ ẩn): chuyển tab không làm mất thay đổi chưa lưu ở Thông tin /
  // Truy cập. Tab chưa mở thì chưa gắn để khỏi tải dữ liệu thừa (danh sách mục).
  const [visited, setVisited] = useState<ReadonlySet<string>>(() => new Set([tab]));
  if (!visited.has(tab)) setVisited(new Set([...visited, tab]));

  // Tab trên URL: tải lại trang hay gửi link vẫn mở đúng tab. Đổi tab thì bỏ các tham số riêng
  // của tab cũ (ví dụ ?preview của tab Thông tin).
  const setTab = (next: string) => {
    setParams(next === defaultTab ? {} : { tab: next }, { replace: true });
  };

  // Phím mũi tên chuyển tab theo mẫu APG (tab tự kích hoạt khi focus).
  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const idx = tabs.findIndex((x) => x.id === tab);
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % tabs.length;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + tabs.length) % tabs.length;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = tabs.length - 1;
    if (nextIdx === null) return;
    e.preventDefault();
    const next = tabs[nextIdx];
    if (!next) return;
    setTab(next.id);
    tabRefs.current[next.id]?.focus();
  };

  const togglePublish = () => {
    publish.mutate(
      { id: space.id, publish: !published },
      {
        onSuccess: () =>
          notify.success(t(published ? 'admin.editor.unpublished' : 'admin.editor.published')),
        onError: (err) => {
          notify.error(errorMessage(err));
          // Không gian mật khẩu chưa có mật khẩu: đưa thẳng tới chỗ đặt mật khẩu.
          if (err instanceof ApiError && err.code === 'password_required') setTab('access');
        },
      },
    );
  };

  return (
    <>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="min-w-0 break-words text-lg font-semibold text-text sm:text-xl">
              {space.title}
            </h2>
            <Badge tone={statusTone(status)}>{t(statusLabelKey(status))}</Badge>
          </div>
          <p className="truncate font-mono text-xs text-muted">/s/{space.slug}</p>
        </div>
        <div className="flex shrink-0 gap-2">
          <ButtonLink
            to={`/s/${space.slug}`}
            target="_blank"
            rel="noopener"
            variant="secondary"
            className="flex-1 sm:flex-none"
            icon={<ExternalLink className="size-4" aria-hidden="true" />}
          >
            {t('admin.editor.view')}
            <span className="sr-only">{t('content.opensInNewTab')}</span>
          </ButtonLink>
          {/* Biên tập viên cùng sửa không xuất bản được (D-36): nút khoá kèm tooltip giải thích. */}
          <span
            className="flex flex-1 sm:flex-none"
            data-tooltip={rights.canManage ? undefined : t('members.editor.manageOnly')}
          >
            <Button
              variant={published ? 'secondary' : 'primary'}
              className="flex-1 sm:flex-none"
              loading={publish.isPending}
              disabled={!rights.canManage}
              onClick={togglePublish}
            >
              {t(published ? 'admin.editor.unpublish' : 'admin.editor.publish')}
            </Button>
          </span>
        </div>
      </header>

      <ScrollArea axis="x" rootClassName="-mx-4" className="overflow-x-auto px-4">
        <div
          role="tablist"
          aria-label={t('admin.editor.tabs')}
          className="flex min-w-max gap-1 border-b border-border"
        >
          {tabs.map((x) => {
            const selected = x.id === tab;
            return (
              <button
                key={x.id}
                ref={(el) => {
                  tabRefs.current[x.id] = el;
                }}
                type="button"
                role="tab"
                id={`space-tab-${x.id}`}
                aria-selected={selected}
                aria-controls={visited.has(x.id) ? `space-panel-${x.id}` : undefined}
                tabIndex={selected ? 0 : -1}
                onClick={() => setTab(x.id)}
                onKeyDown={onTabKey}
                className={cx(
                  '-mb-px inline-flex h-11 items-center whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors sm:h-10',
                  selected
                    ? 'border-accent text-text'
                    : x.tone === 'danger'
                      ? 'border-transparent text-muted hover:text-danger'
                      : 'border-transparent text-muted hover:text-text',
                )}
              >
                {t(x.labelKey)}
              </button>
            );
          })}
        </div>
      </ScrollArea>

      {tabs.map((x) =>
        visited.has(x.id) ? (
          <div
            key={x.id}
            role="tabpanel"
            id={`space-panel-${x.id}`}
            aria-labelledby={`space-tab-${x.id}`}
            hidden={x.id !== tab}
            className="pt-2"
          >
            <x.Component space={space} />
          </div>
        ) : null,
      )}
    </>
  );
}
