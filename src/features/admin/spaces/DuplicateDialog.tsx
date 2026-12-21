import { Lock } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import {
  copySlug,
  isDuplicateDisabled,
  useDuplicateItem,
  useDuplicateSpace,
} from '../../../api/duplicate';
import { ApiError, errorMessage } from '../../../api/errors';
import { useCopyFiles, type FailedFileCopy, type FileCopyPair } from '../../../api/files';
import { useAdminSpaces, useSpaceRights } from '../../../api/spaces';
import {
  Button,
  Field,
  Modal,
  Select,
  TextField,
  useNotify,
  type SelectOption,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import {
  ITEM_SLUG_MAX,
  ITEM_TITLE_MAX,
  SPACE_SLUG_MAX,
  SPACE_TITLE_MAX,
  slugErrorKey,
  validateItemSlug,
  validateSpaceSlug,
} from './spaceMeta';

/** Nguồn cần nhân bản: một mục (trong không gian spaceId) hoặc cả không gian. */
export type DuplicateSource =
  | { kind: 'item'; spaceId: string; item: { id: string; title: string; slug: string } }
  | { kind: 'space'; space: { id: string; title: string; slug: string } };

/** Bản sao vừa tạo (đã chép file xong, hoặc người dùng đóng khi còn file lỗi). */
export interface DuplicateDone {
  kind: 'item' | 'space';
  /** Id mục / không gian mới. */
  id: string;
  /** Không gian chứa bản sao (mục) hoặc chính không gian mới. */
  spaceId: string;
}

export interface DuplicateDialogProps {
  open: boolean;
  onClose: () => void;
  source: DuplicateSource;
  /** Gọi sau khi tạo xong bản sao (vd. mở không gian mới). */
  onDone?: (done: DuplicateDone) => void;
}

type Phase = 'form' | 'copying' | 'failed';

/** Tiêu đề gợi ý `<tiêu đề> (bản sao)`, cắt cho vừa `max`. */
function copyTitle(title: string, max: number): string {
  const suffix = t('duplicate.titleSuffix');
  return `${title.slice(0, Math.max(1, max - suffix.length)).trimEnd()}${suffix}`;
}

/**
 * Hộp thoại nhân bản (P6-05, D-44): RPC tạo bản sao trong một transaction, rồi chép file R2 theo
 * lô với thanh tiến độ. Lỗi một phần thì giữ các cặp lỗi và cho "Chép lại file". Cha đổi `key` mỗi
 * lần mở để state khởi tạo lại; chỉ gắn sau lần mở đầu (cần QueryClient).
 */
export function DuplicateDialog({ open, onClose, source, onDone }: DuplicateDialogProps) {
  const notify = useNotify();
  const formId = useId();
  const isItem = source.kind === 'item';
  const orig = isItem ? source.item : source.space;
  const slugMax = isItem ? ITEM_SLUG_MAX : SPACE_SLUG_MAX;
  const titleMax = isItem ? ITEM_TITLE_MAX : SPACE_TITLE_MAX;

  const dupItem = useDuplicateItem();
  const dupSpace = useDuplicateSpace();
  const copy = useCopyFiles();
  // Không gian đích (chỉ khi nhân bản mục): những không gian người gọi sửa được. Nhân bản (tại chỗ
  // hay sang không gian khác) cần can_duplicate_space của nguồn (025_fork_toggle, D-55): người quản
  // lý, hoặc người cùng sửa khi không gian bật "Cho phép nhân bản". Postgres tự kiểm lại.
  const spaces = useAdminSpaces();
  const sourceSpaceId = isItem ? source.spaceId : source.space.id;
  const rights = useSpaceRights(sourceSpaceId);
  const copyOutAllowed = isItem && rights.data?.canDuplicate === true;
  // Biết chắc là không được (quyền đã tải, hoặc server vừa từ chối duplicate_disabled): báo ngay
  // trong hộp thoại thay vì để người dùng điền rồi mới bị từ chối.
  const [refused, setRefused] = useState(false);
  const disabled = refused || rights.data?.canDuplicate === false;

  const [title, setTitle] = useState(() => copyTitle(orig.title, titleMax));
  const [slug, setSlug] = useState(() => copySlug(orig.slug, slugMax));
  const [target, setTarget] = useState(isItem ? source.spaceId : '');
  const [submitted, setSubmitted] = useState(false);
  const [slugTaken, setSlugTaken] = useState<string | null>(null);
  const [conflict, setConflict] = useState<string | null>(null);
  const [phase, setPhase] = useState<Phase>('form');
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [failed, setFailed] = useState<FailedFileCopy[]>([]);
  const [done, setDone] = useState<DuplicateDone | null>(null);

  const pending = dupItem.isPending || dupSpace.isPending;
  const trimmedTitle = title.trim();
  const slugIssue = isItem ? validateItemSlug(slug) : validateSpaceSlug(slug);
  const titleError = submitted && !trimmedTitle ? t('admin.form.titleRequired') : null;
  const slugError =
    slugTaken !== null && slugTaken === `${target}/${slug}`
      ? t('error.slugTaken')
      : submitted && slugIssue
        ? t(slugErrorKey(slugIssue))
        : null;

  const spaceList = spaces.data ?? [];
  const targetTitle = (id: string) => spaceList.find((s) => s.id === id)?.title ?? '';
  const targetOptions: SelectOption<string>[] = copyOutAllowed
    ? spaceList.map((s) => ({
        value: s.id,
        label: s.id === source.spaceId ? t('duplicate.targetCurrent', { title: s.title }) : s.title,
        description: `/s/${s.slug}`,
      }))
    : [];
  // Danh sách chưa tải / tải lỗi / không gian hiện tại không có trong danh sách: vẫn chọn được
  // không gian này.
  if (isItem && !targetOptions.some((o) => o.value === source.spaceId))
    targetOptions.unshift({
      value: source.spaceId,
      label: spaces.isPending ? t('duplicate.targetLoading') : t('duplicate.targetThis'),
    });
  const targetHint = spaces.isError
    ? t('duplicate.targetLoadFailed', { message: errorMessage(spaces.error) })
    : spaces.isPending
      ? t('duplicate.targetLoading')
      : t('duplicate.targetHint');

  const finish = (d: DuplicateDone) => {
    if (d.kind === 'space') notify.success(t('duplicate.done.space', { title: trimmedTitle }));
    else if (isItem && d.spaceId !== source.spaceId)
      notify.success(
        t('duplicate.done.itemOther', { title: trimmedTitle, space: targetTitle(d.spaceId) }),
      );
    else notify.success(t('duplicate.done.item', { title: trimmedTitle }));
    onDone?.(d);
    onClose();
  };

  const runCopy = async (pairs: readonly FileCopyPair[], d: DuplicateDone) => {
    setPhase('copying');
    setProgress({ done: 0, total: pairs.length });
    const rest = await copy.mutateAsync({
      pairs,
      onProgress: (n, total) => setProgress({ done: n, total }),
    });
    setFailed(rest);
    if (rest.length > 0) setPhase('failed');
    else finish(d);
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setConflict(null);
    if (!trimmedTitle || slugIssue || pending || disabled) return;
    try {
      let d: DuplicateDone;
      let pairs: FileCopyPair[];
      if (source.kind === 'item') {
        const r = await dupItem.mutateAsync({
          itemId: source.item.id,
          targetSpaceId: target,
          slug,
          title: trimmedTitle,
        });
        d = { kind: 'item', id: r.item_id, spaceId: r.space_id };
        pairs = r.file_copies;
      } else {
        const r = await dupSpace.mutateAsync({
          spaceId: source.space.id,
          slug,
          title: trimmedTitle,
        });
        d = { kind: 'space', id: r.space_id, spaceId: r.space_id };
        pairs = r.file_copies;
      }
      setDone(d);
      if (pairs.length === 0) finish(d);
      else await runCopy(pairs, d);
    } catch (err) {
      if (err instanceof ApiError && err.code === 'slug_taken' && !err.detail)
        setSlugTaken(`${target}/${slug}`);
      else if (err instanceof ApiError && err.code === 'asset_name_conflict' && err.detail)
        setConflict(
          t('duplicate.error.assetConflict', { names: err.detail.split(',').join(', ') }),
        );
      else if (err instanceof ApiError && err.code === 'too_large')
        notify.error(t('duplicate.error.tooLarge'));
      else if (isDuplicateDisabled(err))
        // Người quản lý vừa tắt công tắc (quyền đã cache): báo trong hộp thoại. Mutation tự hỏi lại
        // quyền để nút nhân bản ở danh sách ẩn đi.
        setRefused(true);
      else notify.error(errorMessage(err));
    }
  };

  const retry = () => {
    if (done) void runCopy(failed, done);
  };

  const closeWithFailures = () => {
    if (done) onDone?.(done);
    onClose();
  };

  const modalTitle = t(isItem ? 'duplicate.item.title' : 'duplicate.space.title');
  const pct = progress.total > 0 ? Math.round((progress.done / progress.total) * 100) : 0;

  if (phase !== 'form')
    return (
      <Modal
        open={open}
        onClose={closeWithFailures}
        dismissible={phase === 'failed'}
        title={modalTitle}
        footer={
          phase === 'failed' ? (
            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <Button variant="secondary" onClick={closeWithFailures}>
                {t('duplicate.closeAnyway')}
              </Button>
              <Button onClick={retry}>{t('duplicate.retry')}</Button>
            </div>
          ) : undefined
        }
      >
        <div className="flex flex-col gap-3">
          {phase === 'copying' ? (
            <>
              <p className="text-sm text-text" aria-live="polite">
                {t('duplicate.copying', { done: progress.done, total: progress.total })}
              </p>
              <div
                role="progressbar"
                aria-label={t('duplicate.copyingLabel')}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={pct}
                className="h-2 w-full overflow-hidden rounded-full bg-surface-2"
              >
                <div
                  className="h-full rounded-full bg-accent transition-[width]"
                  style={{ width: `${pct}%` }}
                />
              </div>
              <p className="text-xs text-muted">{t('duplicate.copyingHint')}</p>
            </>
          ) : (
            <>
              <p className="text-sm font-medium text-danger" role="alert">
                {t('duplicate.failed.title', { count: failed.length })}
              </p>
              <p className="text-sm text-text">{t('duplicate.failed.body')}</p>
              <ul
                aria-label={t('duplicate.failed.list')}
                className="flex max-h-40 flex-col gap-1 overflow-auto rounded-lg border border-border bg-surface-2 p-2"
              >
                {failed.map((f) => (
                  <li key={`${f.area}:${f.to}`} className="truncate font-mono text-xs text-muted">
                    {f.from.split('/').pop()}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </Modal>
    );

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!pending}
      size="md"
      title={modalTitle}
      description={t(isItem ? 'duplicate.item.description' : 'duplicate.space.description')}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={pending}>
            {t('admin.action.cancel')}
          </Button>
          <Button type="submit" form={formId} loading={pending} disabled={disabled}>
            {t('duplicate.submit')}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        {disabled && (
          <p
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-border bg-surface-2 p-3 text-sm text-text"
          >
            <Lock className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
            {t('duplicate.disabled')}
          </p>
        )}
        {isItem && (
          <Field label={t('duplicate.target')} hint={targetHint}>
            {(c) => (
              <Select
                {...c}
                label={t('duplicate.target')}
                options={targetOptions}
                value={target}
                onChange={(v) => {
                  setTarget(v);
                  setConflict(null);
                }}
              />
            )}
          </Field>
        )}
        <TextField
          label={t('duplicate.titleField')}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={titleMax}
          required
          error={titleError}
        />
        <TextField
          label={t('duplicate.slugField')}
          hint={t('duplicate.slugHint')}
          value={slug}
          onChange={(e) => setSlug(e.target.value.toLowerCase())}
          maxLength={slugMax}
          required
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="font-mono"
          error={slugError}
        />
        {conflict && (
          <p className="text-sm text-danger" role="alert">
            {conflict}
          </p>
        )}
      </form>
    </Modal>
  );
}
