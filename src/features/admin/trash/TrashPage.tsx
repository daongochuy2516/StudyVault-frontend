import {
  BookOpen,
  Code,
  FileText,
  FolderOpen,
  Link2,
  ListChecks,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router';
import { ApiError, errorMessage } from '../../../api/errors';
import {
  type DrainResult,
  useDrainStorageGc,
  useTrash,
  useTrashMutations,
  type TrashItem,
  type TrashSpace,
} from '../../../api/trash';
import { useAuth } from '../../../auth/AuthContext';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  IconButton,
  LoadError,
  Modal,
  PageSkeleton,
  TextField,
  useNotify,
  type Notify,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatDate, formatRelative } from '../../../lib/format';
import { PageHeader } from '../people/PageHeader';
import {
  itemTypeLabelKey,
  slugErrorKey,
  toItemType,
  validateItemSlug,
  validateSpaceSlug,
} from '../spaces/spaceMeta';
import { daysLeft, normalizeRestoreSlug, toTrashView, type TrashView } from './trashView';

type Target =
  | { kind: 'item'; id: string; title: string; slug: string }
  | { kind: 'space'; id: string; title: string; slug: string };

function TypeIcon({ type }: { type: string }) {
  const cls = 'size-4';
  switch (toItemType(type)) {
    case 'quiz':
      return <ListChecks className={cls} aria-hidden="true" />;
    case 'lesson':
      return <BookOpen className={cls} aria-hidden="true" />;
    case 'pdf':
      return <FileText className={cls} aria-hidden="true" />;
    case 'html':
      return <Code className={cls} aria-hidden="true" />;
    case 'link':
      return <Link2 className={cls} aria-hidden="true" />;
  }
}

function DeletedMeta({
  name,
  deletedAt,
  purgeAt,
}: {
  name: string | null;
  deletedAt: string;
  purgeAt: string;
}) {
  const overdue = daysLeft(purgeAt) === 0;
  return (
    <p className="text-xs text-muted">
      {t('trash.deletedBy', {
        name: name ?? t('trash.unknownActor'),
        time: formatRelative(deletedAt),
      })}
      {' · '}
      <span className={overdue ? 'text-warning' : undefined}>
        {overdue ? t('trash.purgeOverdue') : t('trash.purgeAt', { date: formatDate(purgeAt) })}
      </span>
    </p>
  );
}

function RowActions({
  target,
  onRestore,
  onPurge,
}: {
  target: Target;
  onRestore: (target: Target) => void;
  onPurge: (target: Target) => void;
}) {
  return (
    <div className="flex items-center justify-end gap-1">
      <Button
        size="sm"
        variant="secondary"
        icon={<RotateCcw className="size-4" aria-hidden="true" />}
        onClick={() => onRestore(target)}
      >
        {t('trash.restore')}
        <span className="sr-only">{` “${target.title}”`}</span>
      </Button>
      <IconButton
        size="sm"
        variant="danger"
        label={t('trash.purgeLabel', { title: target.title })}
        icon={<Trash2 className="size-4" aria-hidden="true" />}
        onClick={() => onPurge(target)}
      />
    </div>
  );
}

function ItemRow({
  item,
  ...actions
}: {
  item: TrashItem;
  onRestore: (target: Target) => void;
  onPurge: (target: Target) => void;
}) {
  const type = toItemType(item.type);
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-3 sm:flex-row sm:items-center sm:gap-3">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span
          className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-muted"
          data-tooltip={t(itemTypeLabelKey(type))}
        >
          <TypeIcon type={item.type} />
          <span className="sr-only">{t(itemTypeLabelKey(type))}</span>
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="truncate text-sm font-medium text-text">{item.title}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate font-mono text-xs text-muted">{item.slug}</span>
            {item.question_count !== null && (
              <Badge>{t('trash.questionCount', { count: item.question_count })}</Badge>
            )}
            <Link
              to={`/admin/spaces/${item.space_id}?tab=items`}
              className="max-w-full truncate text-xs leading-11 text-accent underline-offset-2 hover:underline sm:leading-normal"
            >
              {t('trash.inSpace', { space: item.space_title })}
            </Link>
          </div>
          <DeletedMeta
            name={item.deleted_by_name}
            deletedAt={item.deleted_at}
            purgeAt={item.purge_at}
          />
        </div>
      </div>
      <RowActions
        target={{ kind: 'item', id: item.id, title: item.title, slug: item.slug }}
        {...actions}
      />
    </li>
  );
}

function SpaceRow({
  space,
  ...actions
}: {
  space: TrashSpace;
  onRestore: (target: Target) => void;
  onPurge: (target: Target) => void;
}) {
  return (
    <li className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-3 sm:flex-row sm:items-center sm:gap-3">
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-surface-2 text-muted">
          <FolderOpen className="size-4" aria-hidden="true" />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="truncate text-sm font-medium text-text">{space.title}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="truncate font-mono text-xs text-muted">{space.slug}</span>
            <Badge>{t('trash.itemCount', { count: space.item_count })}</Badge>
          </div>
          <DeletedMeta
            name={space.deleted_by_name}
            deletedAt={space.deleted_at}
            purgeAt={space.purge_at}
          />
        </div>
      </div>
      <RowActions
        target={{ kind: 'space', id: space.id, title: space.title, slug: space.slug }}
        {...actions}
      />
    </li>
  );
}

/** Báo kết quả dọn hàng đợi R2. Lỗi (mạng, quyền) im lặng: hàng đợi giữ nguyên, lần sau thử lại. */
function reportDrain(notify: Notify, res: DrainResult) {
  if (res.deleted > 0) notify.info(t('trash.gc.cleaned', { count: res.deleted }));
  if (res.failed > 0) notify.error(t('trash.gc.failed', { count: res.failed }));
}

const VIEWS: { value: TrashView; label: 'trash.view.items' | 'trash.view.spaces' }[] = [
  { value: 'items', label: 'trash.view.items' },
  { value: 'spaces', label: 'trash.view.spaces' },
];

export default function TrashPage() {
  const { isAdmin } = useAuth();
  const notify = useNotify();
  const trash = useTrash();
  const m = useTrashMutations();
  const drain = useDrainStorageGc();
  const [params, setParams] = useSearchParams();
  const view = toTrashView(params.get('view'));

  const [restoreTarget, setRestoreTarget] = useState<Target | null>(null);
  const [restoreOpen, setRestoreOpen] = useState(false);
  const [slug, setSlug] = useState('');
  const [slugError, setSlugError] = useState<string | null>(null);
  const [purgeTarget, setPurgeTarget] = useState<Target | null>(null);
  const [purgeOpen, setPurgeOpen] = useState(false);

  // Admin: dọn file R2 của nội dung đã xoá vĩnh viễn (storage_gc_queue) mỗi lần mở trang và sau
  // mỗi lần xoá vĩnh viễn. Chỉ admin vì không gian đã xoá hẳn thì chỉ admin được xoá file của nó.
  const { mutate: drainMutate } = drain;
  useEffect(() => {
    if (!isAdmin) return;
    drainMutate(undefined, { onSuccess: (res) => reportDrain(notify, res) });
  }, [isAdmin, drainMutate, notify]);

  function setView(value: TrashView) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value === 'items') next.delete('view');
        else next.set('view', value);
        return next;
      },
      { replace: true },
    );
  }

  const openRestore = (target: Target) => {
    setRestoreTarget(target);
    setSlug(target.slug);
    setSlugError(null);
    setRestoreOpen(true);
  };

  const openPurge = (target: Target) => {
    setPurgeTarget(target);
    setPurgeOpen(true);
  };

  const restorePending = m.restoreItem.isPending || m.restoreSpace.isPending;

  async function submitRestore(event: FormEvent) {
    event.preventDefault();
    const target = restoreTarget;
    if (!target || restorePending) return;
    const value = normalizeRestoreSlug(slug);
    const invalid = target.kind === 'space' ? validateSpaceSlug(value) : validateItemSlug(value);
    if (invalid) {
      setSlugError(t(slugErrorKey(invalid)));
      return;
    }
    const newSlug = value === target.slug ? null : value;
    try {
      if (target.kind === 'space')
        await m.restoreSpace.mutateAsync({ id: target.id, slug: newSlug });
      else await m.restoreItem.mutateAsync({ id: target.id, slug: newSlug });
      notify.success(t('trash.restored', { title: target.title }));
      setRestoreOpen(false);
    } catch (err) {
      if (err instanceof ApiError && (err.code === 'slug_taken' || err.code === 'slug_invalid'))
        setSlugError(errorMessage(err));
      else notify.error(errorMessage(err));
    }
  }

  async function confirmPurge() {
    const target = purgeTarget;
    if (!target) return;
    try {
      if (target.kind === 'space') await m.purgeSpace.mutateAsync(target.id);
      else await m.purgeItem.mutateAsync(target.id);
    } catch (err) {
      notify.error(errorMessage(err));
      throw err;
    }
    notify.success(t('trash.purged', { title: target.title }));
    if (isAdmin) drainMutate(undefined, { onSuccess: (res) => reportDrain(notify, res) });
  }

  const items = trash.data?.items ?? [];
  const spaces = trash.data?.spaces ?? [];

  let body: ReactNode;
  if (trash.isPending) body = <PageSkeleton variant="list" />;
  else if (trash.isError)
    body = (
      <LoadError
        message={errorMessage(trash.error)}
        onRetry={() => void trash.refetch()}
        retrying={trash.isFetching}
      />
    );
  else if (view === 'items' && items.length === 0)
    body = (
      <EmptyState
        icon={<Trash2 className="size-6" aria-hidden="true" />}
        title={t('trash.empty.items')}
        body={t('trash.empty.itemsBody')}
      />
    );
  else if (view === 'spaces' && spaces.length === 0)
    body = (
      <EmptyState
        icon={<Trash2 className="size-6" aria-hidden="true" />}
        title={t('trash.empty.spaces')}
        body={t('trash.empty.spacesBody')}
      />
    );
  else if (view === 'items')
    body = (
      <ul className="flex flex-col gap-2" aria-label={t('trash.listItems')}>
        {items.map((item) => (
          <ItemRow key={item.id} item={item} onRestore={openRestore} onPurge={openPurge} />
        ))}
      </ul>
    );
  else
    body = (
      <ul className="flex flex-col gap-2" aria-label={t('trash.listSpaces')}>
        {spaces.map((space) => (
          <SpaceRow key={space.id} space={space} onRestore={openRestore} onPurge={openPurge} />
        ))}
      </ul>
    );

  const counts: Record<TrashView, number> = { items: items.length, spaces: spaces.length };

  return (
    <div className="space-y-5">
      <PageHeader title={t('trash.title')} subtitle={t('trash.intro')} />

      <div
        role="group"
        aria-label={t('trash.view.label')}
        className="inline-flex rounded-lg border border-border bg-surface p-1"
      >
        {VIEWS.map((v) => (
          <button
            key={v.value}
            type="button"
            aria-pressed={view === v.value}
            onClick={() => setView(v.value)}
            className={
              view === v.value
                ? 'h-11 rounded-md bg-accent-soft px-4 text-sm font-medium text-accent sm:h-8'
                : 'h-11 rounded-md px-4 text-sm text-muted transition-colors hover:text-text sm:h-8'
            }
          >
            {t(v.label, { count: counts[v.value] })}
          </button>
        ))}
      </div>

      {body}

      <Modal
        open={restoreOpen}
        onClose={() => setRestoreOpen(false)}
        title={t('trash.restoreTitle', { title: restoreTarget?.title ?? '' })}
        description={t(
          restoreTarget?.kind === 'space' ? 'trash.restoreSpaceBody' : 'trash.restoreItemBody',
        )}
      >
        <form className="flex flex-col gap-4" onSubmit={(e) => void submitRestore(e)} noValidate>
          <TextField
            label={t('trash.restoreSlug')}
            hint={t('trash.restoreSlugHint')}
            error={slugError}
            value={slug}
            onChange={(e) => {
              setSlug(e.target.value);
              setSlugError(null);
            }}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="font-mono"
          />
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="secondary" onClick={() => setRestoreOpen(false)}>
              {t('ui.cancel')}
            </Button>
            <Button
              type="submit"
              loading={restorePending}
              icon={<RotateCcw className="size-4" aria-hidden="true" />}
            >
              {t('trash.restoreSubmit')}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={purgeOpen}
        onClose={() => setPurgeOpen(false)}
        title={t('trash.purgeTitle', { title: purgeTarget?.title ?? '' })}
        message={t(
          purgeTarget?.kind === 'space' ? 'trash.purgeSpaceMessage' : 'trash.purgeItemMessage',
          { slug: purgeTarget?.slug ?? '' },
        )}
        confirmLabel={t('trash.purge')}
        danger
        requireText={purgeTarget?.slug ?? ''}
        onConfirm={confirmPurge}
      />
    </div>
  );
}
