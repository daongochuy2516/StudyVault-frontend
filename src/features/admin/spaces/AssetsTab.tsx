import { Copy, FileText, ImageOff, Images, Pencil, Trash2, Upload } from 'lucide-react';
import { useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import {
  isValidAssetName,
  useAssetMutations,
  useAssetUrls,
  useSpaceAssets,
  type Asset,
} from '../../../api/assets';
import { sha256Hex } from '../../../api/content';
import { ApiError, errorMessage } from '../../../api/errors';
import { useSpaceItems } from '../../../api/items';
import { useSpaceLessonBodies } from '../../../api/lessons';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  IconButton,
  LoadError,
  Modal,
  PageSkeleton,
  Spinner,
  TextField,
  useNotify,
} from '../../../components/ui';
import { SVLF_LIMITS } from '../../../formats/svlf';
import { t } from '../../../i18n/t';
import { copyText } from '../../../lib/clipboard';
import { formatBytes, formatCount } from '../../../lib/format';
import { assetUsageMap, usersLabel, type AssetUser } from '../lesson/assetUsage';
import { prepareAsset } from '../lesson/imageUpload';

/** Câu cảnh báo "đang dùng trong …" (null khi không bài nào dùng / chưa đọc xong). */
function usageText(users: readonly AssetUser[] | undefined): string | null {
  if (!users || users.length === 0) return null;
  const { shown, more } = usersLabel(users);
  const list = shown.map((s) => `“${s}”`).join(', ');
  return more > 0
    ? t('lessonAdmin.assets.usedInMore', { list, count: more })
    : t('lessonAdmin.assets.usedIn', { list });
}

/** Tab "Ảnh" của trang sửa không gian (P4-06): danh sách asset, upload, đổi tên, xoá. */
export function AssetsTab({ spaceId }: { spaceId: string }) {
  const notify = useNotify();
  const assets = useSpaceAssets(spaceId);
  const items = useSpaceItems(spaceId);
  const { upload, rename, remove } = useAssetMutations(spaceId);
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState<readonly string[]>([]);
  const [renaming, setRenaming] = useState<{ asset: Asset; session: number } | null>(null);
  const [renameOpen, setRenameOpen] = useState(false);
  const [toDelete, setToDelete] = useState<Asset | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const list = useMemo(() => assets.data ?? [], [assets.data]);
  const images = useMemo(() => list.filter((a) => a.mime.startsWith('image/')), [list]);
  const urls = useAssetUrls(images);
  const itemTitles = useMemo(
    () => new Map((items.data ?? []).map((i) => [i.id, i.title])),
    [items.data],
  );
  // Thân bài các bài học: chỉ đọc khi mở hộp đổi tên / xoá (cảnh báo nơi đang dùng).
  const lessons = useSpaceLessonBodies(spaceId, { enabled: renameOpen || deleteOpen });
  const usage = useMemo(
    () => (lessons.data ? assetUsageMap(lessons.data) : undefined),
    [lessons.data],
  );

  const onFiles = async (files: readonly File[]) => {
    const pending = new Set<string>();
    for (const file of files) {
      try {
        const prepared = await prepareAsset(file, {
          taken: [...list.map((a) => a.name), ...pending],
          allowPdf: true,
        });
        const sha = await sha256Hex(prepared.blob);
        const same = sha ? list.find((a) => a.sha256 === sha) : undefined;
        if (same) {
          notify.success(t('lessonAdmin.assets.duplicate', { name: same.name }));
          continue;
        }
        pending.add(prepared.name);
        setUploading([...pending]);
        await upload.mutateAsync({ file: prepared.blob, name: prepared.name, sha256: sha });
        notify.success(t('lessonAdmin.image.uploaded', { name: prepared.name }));
      } catch (err) {
        notify.error(
          t('lessonAdmin.image.failed', {
            name: file.name || t('lessonAdmin.image.pasted'),
            reason: errorMessage(err),
          }),
        );
      }
    }
    setUploading([]);
  };

  const copySnippet = async (asset: Asset) => {
    const snippet = asset.mime.startsWith('image/')
      ? `![](asset:${asset.name})`
      : `[${asset.name}](asset:${asset.name})`;
    if (await copyText(snippet)) notify.success(t('lessonAdmin.assets.copied', { snippet }));
    else notify.error(t('lessonAdmin.assets.copyFailed'));
  };

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      const res = await remove.mutateAsync([toDelete.id]);
      if (res.cleaned) notify.success(t('lessonAdmin.assets.deleted', { name: toDelete.name }));
      else notify.success(t('lessonAdmin.assets.deletedNotCleaned', { name: toDelete.name }));
    } catch (err) {
      notify.error(errorMessage(err));
      throw err;
    }
  };

  const uploadButton = (
    <Button
      icon={<Upload className="size-4" aria-hidden="true" />}
      loading={uploading.length > 0}
      onClick={() => fileRef.current?.click()}
    >
      {t('lessonAdmin.assets.upload')}
    </Button>
  );

  let body;
  if (assets.isPending) body = <PageSkeleton variant="list" />;
  else if (assets.isError)
    body = (
      <LoadError
        message={errorMessage(assets.error)}
        onRetry={() => void assets.refetch()}
        retrying={assets.isFetching}
      />
    );
  else if (list.length === 0)
    body = (
      <EmptyState
        icon={<Images className="size-6" aria-hidden="true" />}
        title={t('lessonAdmin.assets.empty')}
        body={t('lessonAdmin.assets.emptyBody')}
        action={uploadButton}
      />
    );
  else
    body = (
      <ul
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
        aria-label={t('lessonAdmin.assets.list')}
      >
        {list.map((asset) => {
          const isImage = asset.mime.startsWith('image/');
          const url = isImage ? urls.resolve(asset.name) : undefined;
          const owner = asset.item_id ? itemTitles.get(asset.item_id) : null;
          return (
            <li
              key={asset.id}
              className="flex min-w-0 flex-col overflow-hidden rounded-xl border border-border bg-surface"
            >
              <div className="flex aspect-video items-center justify-center bg-surface-2">
                {url ? (
                  <img
                    src={url}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="size-full object-contain"
                  />
                ) : isImage ? (
                  urls.pending ? (
                    <Spinner size="sm" />
                  ) : (
                    <ImageOff className="size-6 text-muted" aria-hidden="true" />
                  )
                ) : (
                  <FileText className="size-8 text-muted" aria-hidden="true" />
                )}
              </div>
              <div className="flex min-w-0 flex-col gap-2 p-3">
                <p className="truncate font-mono text-sm text-text" data-tooltip={asset.name}>
                  {asset.name}
                </p>
                <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted">
                  <span>{formatBytes(asset.size_bytes)}</span>
                  {asset.width && asset.height && <span>{`${asset.width}×${asset.height}`}</span>}
                  {asset.item_id ? (
                    <Badge>{owner ?? t('lessonAdmin.assets.ofItem')}</Badge>
                  ) : (
                    <Badge tone="accent">{t('lessonAdmin.assets.shared')}</Badge>
                  )}
                </div>
                <div className="flex items-center justify-end gap-1">
                  <IconButton
                    size="sm"
                    label={t('lessonAdmin.assets.copy', { name: asset.name })}
                    icon={<Copy className="size-4" aria-hidden="true" />}
                    onClick={() => void copySnippet(asset)}
                  />
                  <IconButton
                    size="sm"
                    label={t('lessonAdmin.assets.rename', { name: asset.name })}
                    icon={<Pencil className="size-4" aria-hidden="true" />}
                    onClick={() => {
                      setRenaming((prev) => ({ asset, session: (prev?.session ?? 0) + 1 }));
                      setRenameOpen(true);
                    }}
                  />
                  <IconButton
                    size="sm"
                    variant="danger"
                    label={t('lessonAdmin.assets.delete', { name: asset.name })}
                    icon={<Trash2 className="size-4" aria-hidden="true" />}
                    onClick={() => {
                      setToDelete(asset);
                      setDeleteOpen(true);
                    }}
                  />
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    );

  const deleteUsage = toDelete ? usageText(usage?.get(toDelete.name)) : null;
  // Đọc danh sách bài lỗi: không được nói "chưa bài nào dùng ảnh".
  const usageFailed = lessons.isError && !lessons.data;
  const retryUsage = () => void lessons.refetch();
  const usageFailedNote = <UsageFailed retrying={lessons.isFetching} onRetry={retryUsage} />;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {list.length > 0
            ? t('lessonAdmin.assets.hint', { count: formatCount(list.length) })
            : t('lessonAdmin.assets.hintEmpty')}
        </p>
        {list.length > 0 && uploadButton}
      </div>
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/avif,application/pdf"
        multiple
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const files = Array.from(e.target.files ?? []);
          e.target.value = '';
          if (files.length > 0) void onFiles(files);
        }}
      />
      {uploading.length > 0 && (
        <p className="flex items-center gap-2 text-sm text-muted" role="status">
          <Spinner size="sm" />
          {t('lessonAdmin.uploading', { count: uploading.length })}
        </p>
      )}

      {body}

      {renaming && (
        <RenameAssetDialog
          key={renaming.session}
          open={renameOpen}
          onClose={() => setRenameOpen(false)}
          asset={renaming.asset}
          taken={list.map((a) => a.name)}
          users={usage?.get(renaming.asset.name)}
          usersLoading={lessons.isPending && !usageFailed}
          usersFailed={usageFailed ? usageFailedNote : null}
          onRename={async (name) => {
            const res = await rename.mutateAsync({ id: renaming.asset.id, name });
            notify.success(t('lessonAdmin.assets.renamed', { from: res.old_name, to: res.name }));
          }}
        />
      )}

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={t('lessonAdmin.assets.deleteTitle')}
        message={
          <div className="flex flex-col gap-2">
            <p>{t('lessonAdmin.assets.deleteBody', { name: toDelete?.name ?? '' })}</p>
            {usageFailed ? (
              usageFailedNote
            ) : lessons.isPending ? (
              <p className="flex items-center gap-2">
                <Spinner size="sm" />
                {t('lessonAdmin.assets.checkingUsage')}
              </p>
            ) : (
              deleteUsage && <p className="text-warning">{deleteUsage}</p>
            )}
          </div>
        }
        confirmLabel={t('lessonAdmin.assets.deleteConfirm')}
        danger
        onConfirm={confirmDelete}
      />
    </div>
  );
}

interface RenameAssetDialogProps {
  open: boolean;
  onClose: () => void;
  asset: Asset;
  taken: readonly string[];
  users: readonly AssetUser[] | undefined;
  usersLoading: boolean;
  /** Không đọc được bài nào dùng ảnh: ghi chú + nút thử lại (thay cho "chưa bài nào dùng"). */
  usersFailed: ReactNode;
  onRename: (name: string) => Promise<void>;
}

function UsageFailed({ retrying, onRetry }: { retrying: boolean; onRetry: () => void }) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm text-warning" role="status">
      <span className="min-w-0 flex-1">{t('lessonAdmin.assets.usageFailed')}</span>
      <Button variant="secondary" size="sm" loading={retrying} onClick={onRetry}>
        {t('ui.loadError.retry')}
      </Button>
    </div>
  );
}

function RenameAssetDialog({
  open,
  onClose,
  asset,
  taken,
  users,
  usersLoading,
  usersFailed,
  onRename,
}: RenameAssetDialogProps) {
  const notify = useNotify();
  const formId = useId();
  const [name, setName] = useState(asset.name);
  const [pending, setPending] = useState(false);
  const [serverTaken, setServerTaken] = useState<string | null>(null);

  const value = name.trim();
  let error: string | null = null;
  if (value !== asset.name) {
    if (!isValidAssetName(value)) error = t('lessonAdmin.assets.nameInvalid');
    else if (taken.includes(value) || serverTaken === value) error = t('error.assetNameTaken');
  }
  const usage = usageText(users);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (error || value === asset.name) return;
    setPending(true);
    try {
      await onRename(value);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'asset_name_taken') setServerTaken(value);
      else notify.error(errorMessage(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!pending}
      title={t('lessonAdmin.assets.renameTitle')}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {t('admin.action.cancel')}
          </Button>
          <Button
            type="submit"
            form={formId}
            loading={pending}
            disabled={Boolean(error) || value === asset.name}
          >
            {t('lessonAdmin.assets.renameSubmit')}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <TextField
          label={t('lessonAdmin.assets.name')}
          hint={t('lessonAdmin.assets.nameHint')}
          value={name}
          maxLength={SVLF_LIMITS.assetName}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="font-mono"
          error={error}
          onChange={(e) => setName(e.target.value.toLowerCase())}
        />
        {usersFailed ? (
          usersFailed
        ) : usersLoading ? (
          <p className="flex items-center gap-2 text-sm text-muted">
            <Spinner size="sm" />
            {t('lessonAdmin.assets.checkingUsage')}
          </p>
        ) : usage ? (
          <p className="text-sm text-warning" role="status">
            {usage} {t('lessonAdmin.assets.renameWarn')}
          </p>
        ) : (
          <p className="text-sm text-muted">{t('lessonAdmin.assets.notUsed')}</p>
        )}
      </form>
    </Modal>
  );
}
