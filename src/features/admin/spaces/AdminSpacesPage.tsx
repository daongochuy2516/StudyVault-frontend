import { Copy, EyeOff, FolderPlus, Plus, SearchX, UsersRound } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useNavigate, useNavigationType, useSearchParams } from 'react-router';
import { spaceAllowsDuplicate, useAdminSpaces, type Space } from '../../../api/spaces';
import { useAuth } from '../../../auth/AuthContext';
import {
  Badge,
  Button,
  ButtonLink,
  EmptyState,
  Field,
  IconButton,
  LoadError,
  PageSkeleton,
  Select,
  TextField,
  cx,
  type SelectOption,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import { accentClasses, toAccent } from '../../../lib/colors';
import { formatCount } from '../../../lib/format';
import { DuplicateDialog } from './DuplicateDialog';
import {
  filterSpaces,
  parseSpaceFilters,
  statusLabelKey,
  statusTone,
  toStatus,
  toVisibility,
  visibilityLabelKey,
  visibilityTone,
} from './spaceMeta';

type VisibilityFilter = 'all' | 'public' | 'password' | 'members' | 'restricted' | 'private';
type StatusFilter = 'all' | 'draft' | 'published';

// Nhãn dịch lúc render (không gọi t() khi module nạp: đổi ngôn ngữ sau đó sẽ không cập nhật).
function visibilityOptions(): SelectOption<VisibilityFilter>[] {
  return [
    { value: 'all', label: t('admin.filter.allVisibility') },
    { value: 'public', label: t('admin.visibility.public') },
    { value: 'password', label: t('admin.visibility.password') },
    { value: 'members', label: t('admin.visibility.members') },
    { value: 'restricted', label: t('admin.visibility.restricted') },
    { value: 'private', label: t('admin.visibility.private') },
  ];
}

/** Đánh dấu lần ghi URL do chính ô tìm kiếm (history state), để không ghi đè chữ đang gõ. */
const SEARCH_BOX_STATE = { svSearchBox: true } as const;

function isSearchBoxState(state: unknown): boolean {
  return typeof state === 'object' && state !== null && 'svSearchBox' in state;
}

function statusOptions(): SelectOption<StatusFilter>[] {
  return [
    { value: 'all', label: t('admin.filter.allStatus') },
    { value: 'published', label: t('admin.status.published') },
    { value: 'draft', label: t('admin.status.draft') },
  ];
}

export default function AdminSpacesPage() {
  const spaces = useAdminSpaces();
  // Biên tập viên chỉ thấy không gian mình sửa được (list_editable_spaces); đánh dấu cái được mời.
  const { isAdmin, user, canCreateSpace } = useAuth();
  const meId = isAdmin ? null : (user?.id ?? null);
  const navigate = useNavigate();
  // Nhân bản không gian (P6-05): hộp thoại gắn sau lần mở đầu, key đổi mỗi lần mở.
  const [dupSpace, setDupSpace] = useState<Space | null>(null);
  const [dupOpen, setDupOpen] = useState(false);
  const [dupSession, setDupSession] = useState(0);
  const openDuplicate = (space: Space) => {
    setDupSpace(space);
    setDupSession((n) => n + 1);
    setDupOpen(true);
  };
  const [params, setParams] = useSearchParams();
  const filters = parseSpaceFilters(params);
  const hasFilter = Boolean(filters.visibility || filters.status || filters.q.trim());
  const location = useLocation();
  const navigationType = useNavigationType();

  // Ô tìm kiếm giữ chữ trong state cục bộ: setSearchParams chạy trong transition, nếu value lấy
  // thẳng từ URL thì React đặt lại DOM mỗi phím (con trỏ nhảy về cuối, gõ nhanh rớt chữ).
  const [query, setQuery] = useState(filters.q);
  // q trên URL ở lần render trước: chỉ đồng bộ lại khi URL đổi từ nơi khác (nút Xoá bộ lọc,
  // Quay lại / Tiến tới, link) chứ không phải do chính ô này ghi (kể cả bản ghi trung gian khi gõ
  // nhanh). Mẫu "lưu thông tin từ lần render trước" thay cho setState trong effect.
  const [seenQ, setSeenQ] = useState(filters.q);
  if (filters.q !== seenQ) {
    setSeenQ(filters.q);
    const fromSearchBox = navigationType !== 'POP' && isSearchBoxState(location.state);
    if (!fromSearchBox) setQuery(filters.q);
  }

  // Bộ lọc nằm trên URL (luật 09-ui-ux) để chia sẻ link / bấm Quay lại giữ nguyên.
  // replace: gõ từng chữ không tạo hàng chục mục lịch sử.
  const setParam = (key: string, value: string | null, state?: unknown) => {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set(key, value);
        else next.delete(key);
        return next;
      },
      { replace: true, state },
    );
  };

  const onSearch = (value: string) => {
    setQuery(value);
    setParam('q', value, SEARCH_BOX_STATE);
  };

  const header = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-semibold text-text sm:text-xl">{t('admin.spaces.title')}</h2>
      <ButtonLink to="/admin/spaces/new" icon={<Plus className="size-4" aria-hidden="true" />}>
        {t('admin.spaces.create')}
      </ButtonLink>
    </div>
  );

  if (spaces.isPending)
    return (
      <div className="flex flex-col gap-4">
        {header}
        <PageSkeleton variant="list" />
      </div>
    );
  if (spaces.isError)
    return (
      <div className="flex flex-col gap-4">
        {header}
        <LoadError onRetry={() => void spaces.refetch()} retrying={spaces.isFetching} />
      </div>
    );

  const list = filterSpaces(spaces.data, filters);

  return (
    <div className="flex flex-col gap-4">
      {header}

      {spaces.data.length === 0 ? (
        <EmptyState
          icon={<FolderPlus className="size-6" aria-hidden="true" />}
          title={t('admin.spaces.empty')}
          body={t(isAdmin ? 'admin.spaces.emptyBody' : 'members.spaces.editorEmptyBody')}
          action={<ButtonLink to="/admin/spaces/new">{t('admin.spaces.create')}</ButtonLink>}
        />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem_12rem]">
            <TextField
              type="search"
              label={t('admin.spaces.search')}
              placeholder={t('admin.spaces.searchPlaceholder')}
              value={query}
              onChange={(e) => onSearch(e.target.value)}
              autoComplete="off"
            />
            <Field label={t('admin.filter.visibility')}>
              {(c) => (
                <Select
                  {...c}
                  label={t('admin.filter.visibility')}
                  options={visibilityOptions()}
                  value={filters.visibility ?? 'all'}
                  onChange={(v) => setParam('visibility', v === 'all' ? null : v)}
                />
              )}
            </Field>
            <Field label={t('admin.filter.status')}>
              {(c) => (
                <Select
                  {...c}
                  label={t('admin.filter.status')}
                  options={statusOptions()}
                  value={filters.status ?? 'all'}
                  onChange={(v) => setParam('status', v === 'all' ? null : v)}
                />
              )}
            </Field>
          </div>

          <p className="text-sm text-muted" aria-live="polite">
            {t('admin.spaces.count', {
              shown: formatCount(list.length),
              total: formatCount(spaces.data.length),
            })}
          </p>

          {list.length === 0 ? (
            <EmptyState
              icon={<SearchX className="size-6" aria-hidden="true" />}
              title={t('admin.spaces.noMatch')}
              action={
                hasFilter ? (
                  <Button variant="secondary" onClick={() => setParams({}, { replace: true })}>
                    {t('admin.filter.clear')}
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface">
              {list.map((s) => (
                <SpaceRow
                  key={s.id}
                  space={s}
                  coEdit={meId !== null && s.owner_id !== meId}
                  // Nhân bản cả không gian (025_fork_toggle, D-55): admin / chủ, hoặc người cùng sửa
                  // khi không gian bật "Cho phép nhân bản"; luôn cần quyền tạo không gian.
                  // Danh sách chỉ có không gian người gọi sửa được (list_editable_spaces).
                  onDuplicate={
                    canCreateSpace &&
                    (meId === null || s.owner_id === meId || spaceAllowsDuplicate(s))
                      ? openDuplicate
                      : undefined
                  }
                />
              ))}
            </ul>
          )}
        </>
      )}

      {dupSession > 0 && dupSpace && (
        <DuplicateDialog
          key={dupSession}
          open={dupOpen}
          onClose={() => setDupOpen(false)}
          source={{
            kind: 'space',
            space: { id: dupSpace.id, title: dupSpace.title, slug: dupSpace.slug },
          }}
          onDone={(d) => void navigate(`/admin/spaces/${d.id}`)}
        />
      )}
    </div>
  );
}

function SpaceRow({
  space,
  coEdit,
  onDuplicate,
}: {
  space: Space;
  coEdit: boolean;
  /** Có = hiện nút nhân bản (người gọi tạo được không gian). */
  onDuplicate?: (space: Space) => void;
}) {
  const status = toStatus(space.status);
  const visibility = toVisibility(space.visibility);
  const accent = accentClasses(toAccent(space.accent));
  return (
    <li className="flex items-stretch transition-colors hover:bg-surface-2">
      <Link
        to={`/admin/spaces/${space.id}`}
        className="flex min-w-0 flex-1 items-start gap-3 px-4 py-3 -outline-offset-2 sm:items-center sm:py-2"
      >
        <span
          aria-hidden="true"
          className={cx(
            'flex size-9 shrink-0 items-center justify-center rounded-lg text-base font-semibold',
            accent.soft,
            accent.text,
          )}
        >
          {space.icon || space.title.trim().charAt(0).toUpperCase() || '?'}
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-text">{space.title}</p>
            <p className="truncate font-mono text-xs text-muted">/s/{space.slug}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-1.5">
            <Badge tone={visibilityTone(visibility)}>{t(visibilityLabelKey(visibility))}</Badge>
            <Badge tone={statusTone(status)}>{t(statusLabelKey(status))}</Badge>
            {!space.listed && (
              <Badge icon={<EyeOff className="size-3" aria-hidden="true" />}>
                {t('admin.spaces.unlisted')}
              </Badge>
            )}
            {coEdit && (
              <Badge icon={<UsersRound className="size-3" aria-hidden="true" />}>
                {t('members.spaces.coEdit')}
              </Badge>
            )}
          </div>
        </div>
        <span className="hidden text-sm font-medium text-accent sm:inline">
          {t('admin.spaces.open')}
        </span>
      </Link>
      {onDuplicate && (
        <div className="flex items-center pr-3">
          <IconButton
            size="sm"
            label={t('duplicate.space.label', { title: space.title })}
            icon={<Copy className="size-4" aria-hidden="true" />}
            onClick={() => onDuplicate(space)}
          />
        </div>
      )}
    </li>
  );
}
