import { FileUp, TriangleAlert } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { sha256Hex } from '../../../api/content';
import { ApiError, errorMessage } from '../../../api/errors';
import {
  useCreateFileItem,
  useItemFile,
  useItemFileDuplicates,
  useItemFileMutations,
  useUploadItemFile,
  validateItemFile,
  type ItemFileKind,
} from '../../../api/itemFiles';
import { useItemMutations, type Item } from '../../../api/items';
import {
  Button,
  Modal,
  Spinner,
  Switch,
  TextArea,
  TextField,
  useNotify,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import { formatBytes } from '../../../lib/format';
import { slugify } from '../../../lib/text';
import {
  ITEM_GROUP_MAX,
  ITEM_SLUG_MAX,
  ITEM_SUMMARY_MAX,
  ITEM_TITLE_MAX,
  slugErrorKey,
  toStatus,
  validateItemSlug,
} from '../spaces/spaceMeta';
import {
  countPdfPages,
  declaredCharset,
  findRelativeRefs,
  isNonUtf8,
  MAX_RELATIVE_REFS,
  readFileText,
  sameSpaceDuplicates,
} from './fileChecks';

export interface FileItemFormProps {
  open: boolean;
  onClose: () => void;
  spaceId: string;
  kind: ItemFileKind;
  /** null = thêm mục mới. */
  item: Item | null;
  groupLabels: readonly string[];
}

interface FileCheck {
  status: 'checking' | 'ready' | 'invalid';
  error?: string;
  sha256?: string | null;
  pageCount?: number | null;
  relativeRefs?: string[];
  charset?: string | null;
}

const TEXT: Record<
  ItemFileKind,
  { add: TranslationKey; edit: TranslationKey; hint: TranslationKey }
> = {
  pdf: {
    add: 'fileItem.pdf.addTitle',
    edit: 'fileItem.pdf.editTitle',
    hint: 'fileItem.pdf.fileHint',
  },
  html: {
    add: 'fileItem.html.addTitle',
    edit: 'fileItem.html.editTitle',
    hint: 'fileItem.html.fileHint',
  },
};

const ACCEPT: Record<ItemFileKind, string> = {
  pdf: '.pdf,application/pdf',
  html: '.html,.htm,text/html',
};

/**
 * Form mục PDF / HTML (P4-11, P4-15): thông tin mục + chọn file (kiểm loại, cỡ, trùng nội dung,
 * số trang PDF, tham chiếu ngoài của HTML) + cho tải về (PDF). Thêm mới: tạo mục (nháp) rồi upload,
 * upload xong mới xuất bản nếu đã chọn; upload hỏng thì form giữ mục đã tạo, bấm Lưu lần nữa chỉ
 * upload lại. Cha đổi `key` mỗi lần mở.
 */
export function FileItemForm({
  open,
  onClose,
  spaceId,
  kind,
  item,
  groupLabels,
}: FileItemFormProps) {
  const notify = useNotify();
  const formId = useId();
  const fileInputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  // Mục vừa tạo trong lượt này (upload hỏng sau khi tạo): các lần Lưu sau coi như sửa mục đó.
  const [createdId, setCreatedId] = useState<string | null>(null);
  const itemId = item?.id ?? createdId;

  const { update } = useItemMutations(spaceId);
  const create = useCreateFileItem(spaceId);
  const upload = useUploadItemFile();
  const fileMutations = useItemFileMutations(itemId ?? '');
  const current = useItemFile(itemId ?? undefined);

  const [title, setTitle] = useState(item?.title ?? '');
  const [slug, setSlug] = useState(item?.slug ?? '');
  const [slugEdited, setSlugEdited] = useState(item !== null);
  const [summary, setSummary] = useState(item?.summary ?? '');
  const [group, setGroup] = useState(item?.group_label ?? '');
  const [published, setPublished] = useState(item ? toStatus(item.status) === 'published' : false);
  // undefined = chưa đổi (theo file hiện tại, mặc định bật).
  const [allowDownload, setAllowDownload] = useState<boolean | undefined>(undefined);
  const [file, setFile] = useState<File | null>(null);
  const [check, setCheck] = useState<FileCheck | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [slugTaken, setSlugTaken] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const checkToken = useRef(0);

  const duplicates = useItemFileDuplicates(check?.sha256 ?? null);
  const sameSpace = sameSpaceDuplicates(duplicates.data, spaceId, itemId);

  const allow = allowDownload ?? current.data?.allow_download ?? true;
  const busy =
    create.isPending ||
    update.isPending ||
    upload.isPending ||
    fileMutations.setAllowDownload.isPending;
  const trimmedTitle = title.trim();
  const slugIssue = validateItemSlug(slug);
  const titleError = submitted && !trimmedTitle ? t('admin.form.titleRequired') : null;
  const slugError =
    slugTaken !== null && slugTaken === slug
      ? t('error.slugTaken')
      : submitted && slugIssue
        ? t(slugErrorKey(slugIssue))
        : null;
  const needsFile = !current.data;
  const fileError =
    check?.status === 'invalid'
      ? (check.error ?? null)
      : submitted && needsFile && !file && !current.isPending
        ? t('fileItem.fileRequired')
        : null;
  const suggestions = groupLabels.filter((g) => g !== group.trim());

  // Đóng form giữa lúc kiểm file: bỏ kết quả về sau.
  useEffect(
    () => () => {
      checkToken.current++;
    },
    [],
  );

  const onTitleChange = (value: string) => {
    setTitle(value);
    if (!slugEdited) setSlug(slugify(value, ITEM_SLUG_MAX));
  };

  const onPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const picked = e.target.files?.[0] ?? null;
    e.target.value = '';
    if (!picked) return;
    const token = ++checkToken.current;
    setFile(picked);
    setUploadError(null);
    try {
      validateItemFile(kind, picked, picked.name);
    } catch (err) {
      setCheck({ status: 'invalid', error: errorMessage(err) });
      return;
    }
    setCheck({ status: 'checking' });
    const [sha256, pageCount, text] = await Promise.all([
      sha256Hex(picked).catch(() => null),
      kind === 'pdf' ? countPdfPages(picked) : Promise.resolve(null),
      kind === 'html' ? readFileText(picked).catch(() => null) : Promise.resolve(null),
    ]);
    if (token !== checkToken.current) return;
    setCheck({
      status: 'ready',
      sha256,
      pageCount,
      relativeRefs: text ? findRelativeRefs(text, MAX_RELATIVE_REFS + 1) : [],
      charset: text && isNonUtf8(text) ? declaredCharset(text) : null,
    });
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (busy || check?.status === 'checking') return;
    if (!trimmedTitle || slugIssue || check?.status === 'invalid') return;
    if (needsFile && !file) return;
    const fields = {
      title: trimmedTitle,
      slug,
      summary: summary.trim() || null,
      group_label: group.trim() || null,
      status: published ? ('published' as const) : ('draft' as const),
    };
    // Mục chưa có file: để nháp tới khi upload xong, tránh mục đã xuất bản mà "thiếu file".
    const deferPublish =
      fields.status === 'published' &&
      !current.data &&
      !(item && toStatus(item.status) === 'published');
    const writeFields = deferPublish ? { ...fields, status: 'draft' as const } : fields;

    let id = itemId;
    try {
      if (!id) {
        id = await create.mutateAsync({ kind, input: writeFields });
        setCreatedId(id);
      } else {
        const base = item ?? null;
        const changed =
          !base ||
          base.title !== writeFields.title ||
          base.slug !== writeFields.slug ||
          (base.summary ?? null) !== writeFields.summary ||
          (base.group_label ?? null) !== writeFields.group_label ||
          toStatus(base.status) !== writeFields.status;
        if (changed) await update.mutateAsync({ id, patch: writeFields });
      }
    } catch (err) {
      if (err instanceof ApiError && err.code === 'slug_taken') setSlugTaken(slug);
      else notify.error(errorMessage(err));
      return;
    }

    try {
      if (file) {
        setProgress(0);
        const result = await upload.mutateAsync({
          itemId: id,
          spaceId,
          kind,
          file,
          originalName: file.name,
          pageCount: check?.pageCount ?? null,
          sha256: check?.sha256,
          ...(kind === 'pdf' && { allowDownload: allow }),
          onProgress: (f) => setProgress(Math.round(f * 100)),
        });
        if (!result.previousCleaned) notify.info(t('fileItem.cleanupFailed'));
      } else if (
        kind === 'pdf' &&
        allowDownload !== undefined &&
        current.data &&
        allowDownload !== current.data.allow_download
      ) {
        await fileMutations.setAllowDownload.mutateAsync(allowDownload);
      }
    } catch (err) {
      setProgress(null);
      const message = errorMessage(err);
      if (!item) setUploadError(t('fileItem.uploadFailed', { message }));
      else notify.error(message);
      return;
    }
    setProgress(null);
    if (deferPublish) {
      try {
        await update.mutateAsync({ id, patch: { status: 'published' } });
      } catch (err) {
        // File đã lên, mục còn nháp: bấm Lưu lần nữa sẽ xuất bản (lúc đó mục đã có file).
        notify.error(errorMessage(err));
        return;
      }
    }
    notify.success(t(item ? 'fileItem.saved' : 'fileItem.added', { title: fields.title }));
    onClose();
  };

  const currentLabel = current.data
    ? current.data.page_count
      ? t('fileItem.currentPages', {
          name: current.data.original_name ?? '',
          size: formatBytes(current.data.size_bytes),
          pages: current.data.page_count,
        })
      : t('fileItem.current', {
          name: current.data.original_name ?? '',
          size: formatBytes(current.data.size_bytes),
        })
    : null;
  const refs = check?.relativeRefs ?? [];
  const refsText =
    refs.length > MAX_RELATIVE_REFS
      ? t('fileItem.relativeRefsMore', { refs: refs.slice(0, MAX_RELATIVE_REFS).join(', ') })
      : refs.join(', ');

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!busy}
      size="lg"
      title={t(item ? TEXT[kind].edit : TEXT[kind].add)}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {t('admin.action.cancel')}
          </Button>
          <Button
            type="submit"
            form={formId}
            loading={busy}
            disabled={check?.status === 'checking'}
          >
            {t(item || createdId ? 'admin.action.save' : 'fileItem.add')}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <TextField
          label={t('admin.form.title')}
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          maxLength={ITEM_TITLE_MAX}
          required
          error={titleError}
        />
        <TextField
          label={t('admin.form.slug')}
          hint={t('fileItem.slugHint')}
          value={slug}
          onChange={(e) => {
            setSlugEdited(true);
            setSlug(e.target.value.toLowerCase());
          }}
          maxLength={ITEM_SLUG_MAX}
          required
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="font-mono"
          error={slugError}
        />

        <fieldset className="flex flex-col gap-2" aria-describedby={`${fileInputId}-hint`}>
          <legend className="mb-1 text-sm font-medium text-text">{t('fileItem.file')}</legend>
          <p id={`${fileInputId}-hint`} className="text-xs text-muted">
            {t(TEXT[kind].hint)}
          </p>
          {currentLabel ? (
            <p className="text-sm break-all text-text">{currentLabel}</p>
          ) : itemId ? (
            <p className="text-sm text-muted">{t('fileItem.none')}</p>
          ) : null}
          <input
            ref={inputRef}
            id={fileInputId}
            type="file"
            accept={ACCEPT[kind]}
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => void onPick(e)}
          />
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={() => inputRef.current?.click()}
              disabled={busy}
              icon={<FileUp className="size-4" aria-hidden="true" />}
            >
              {t(current.data ? 'fileItem.replace' : 'fileItem.choose')}
            </Button>
            {file && (
              <span className="min-w-0 text-sm break-all text-muted">
                {t('fileItem.chosen', { name: file.name, size: formatBytes(file.size) })}
                {check?.status === 'ready' && check.pageCount
                  ? ` · ${t('fileItem.pages', { n: check.pageCount })}`
                  : null}
              </span>
            )}
          </div>
          {check?.status === 'checking' && (
            <p className="flex items-center gap-2 text-sm text-muted" role="status">
              <Spinner size="sm" />
              {t('fileItem.checking')}
            </p>
          )}
          {fileError && (
            <p className="text-sm text-danger" role="alert">
              {fileError}
            </p>
          )}
          {check?.status === 'ready' && (
            <FileWarnings
              messages={[
                kind === 'pdf' && check.pageCount === null ? t('fileItem.pagesUnknown') : null,
                sameSpace.length > 0
                  ? t('fileItem.duplicate', {
                      titles: sameSpace
                        .map((d) => `“${d.title ?? d.original_name ?? '?'}”`)
                        .join(', '),
                    })
                  : null,
                refs.length > 0 ? t('fileItem.relativeRefs', { refs: refsText }) : null,
                check.charset ? t('fileItem.charset', { charset: check.charset }) : null,
              ]}
            />
          )}
          {progress !== null && (
            <div role="status" className="flex flex-col gap-1">
              <div className="h-1.5 overflow-hidden rounded-full bg-border">
                <div
                  className="h-full bg-accent transition-[width]"
                  style={{ width: `${progress}%` }}
                />
              </div>
              <p className="text-xs text-muted">{t('fileItem.uploading', { pct: progress })}</p>
            </div>
          )}
          {uploadError && (
            <p className="text-sm text-danger" role="alert">
              {uploadError}
            </p>
          )}
        </fieldset>

        {kind === 'pdf' && (
          <Switch
            checked={allow}
            onChange={setAllowDownload}
            label={t('fileItem.allowDownload')}
            description={t('fileItem.allowDownloadHint')}
          />
        )}

        <TextArea
          label={t('admin.link.summary')}
          hint={t('admin.link.summaryHint')}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          maxLength={ITEM_SUMMARY_MAX}
          rows={2}
        />
        <div className="flex flex-col gap-2">
          <TextField
            label={t('admin.link.group')}
            hint={t('admin.link.groupHint')}
            value={group}
            onChange={(e) => setGroup(e.target.value)}
            maxLength={ITEM_GROUP_MAX}
          />
          {suggestions.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-muted">{t('admin.link.groupSuggest')}</span>
              {suggestions.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGroup(g)}
                  className="inline-flex h-11 items-center rounded-full border border-border bg-surface px-3 text-xs text-text transition-colors hover:bg-surface-2 sm:h-7"
                >
                  {g}
                </button>
              ))}
            </div>
          )}
        </div>
        <Switch
          checked={published}
          onChange={setPublished}
          label={t('admin.link.publish')}
          description={t('admin.link.publishHint')}
        />
      </form>
    </Modal>
  );
}

function FileWarnings({ messages }: { messages: (string | null)[] }) {
  const list = messages.filter((m): m is string => Boolean(m));
  if (list.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1.5">
      {list.map((m) => (
        <li
          key={m}
          className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-sm text-text"
        >
          <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
          <span className="min-w-0 break-words">{m}</span>
        </li>
      ))}
    </ul>
  );
}
