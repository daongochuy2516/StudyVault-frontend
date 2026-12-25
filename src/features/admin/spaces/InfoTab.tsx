import { Eye, ImagePlus, PenLine, Trash2 } from 'lucide-react';
import { useRef, useState, type ChangeEvent, type FormEvent, type KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router';
import { ApiError, errorMessage } from '../../../api/errors';
import { publicFileUrl, useDeleteFiles, useUploadFile } from '../../../api/files';
import { useSpaceMutations, type Space } from '../../../api/spaces';
import { MarkdownView } from '../../../components/MarkdownView';
import { Button, ConfirmDialog, TextArea, TextField, cx, useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { accentClasses, accentLabelKey, PALETTE, toAccent, type Accent } from '../../../lib/colors';
import { COVER_GIF_MAX_MB, prepareCover, type PreparedCover } from './coverUpload';
import {
  slugErrorKey,
  SPACE_DESCRIPTION_MAX,
  SPACE_ICON_MAX,
  SPACE_SLUG_MAX,
  SPACE_TITLE_MAX,
  validateSpaceSlug,
} from './spaceMeta';

interface InfoForm {
  title: string;
  slug: string;
  description_md: string;
  accent: Accent;
  icon: string;
}

function toForm(space: Space): InfoForm {
  return {
    title: space.title,
    slug: space.slug,
    description_md: space.description_md ?? '',
    accent: toAccent(space.accent),
    icon: space.icon ?? '',
  };
}

function sameForm(a: InfoForm, b: InfoForm): boolean {
  return (
    a.title.trim() === b.title.trim() &&
    a.slug === b.slug &&
    a.description_md.trim() === b.description_md.trim() &&
    a.accent === b.accent &&
    a.icon.trim() === b.icon.trim()
  );
}

export function InfoTab({ space }: { space: Space }) {
  const notify = useNotify();
  const { update } = useSpaceMutations();
  const [params, setParams] = useSearchParams();
  const preview = params.get('preview') === '1';

  const [form, setForm] = useState<InfoForm>(() => toForm(space));
  // Bản vừa lưu: mutation chỉ invalidate, `space` còn cũ tới khi refetch xong. So với bản mới hơn
  // để nút Lưu không sáng lại chớp nhoáng sau khi lưu.
  const [saved, setSaved] = useState<Space | null>(null);
  const [slugTaken, setSlugTaken] = useState<string | null>(null);
  const base = saved && saved.updated_at > space.updated_at ? saved : space;
  const baseForm = toForm(base);
  const dirty = !sameForm(form, baseForm);

  const titleError = form.title.trim() ? null : t('admin.form.titleRequired');
  const slugIssue = validateSpaceSlug(form.slug);
  const slugError =
    slugTaken !== null && slugTaken === form.slug
      ? t('error.slugTaken')
      : slugIssue
        ? t(slugErrorKey(slugIssue))
        : null;
  const slugChanged = form.slug !== baseForm.slug;

  const set = <K extends keyof InfoForm>(key: K, value: InfoForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const togglePreview = () =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (preview) next.delete('preview');
        else next.set('preview', '1');
        return next;
      },
      { replace: true },
    );

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!dirty || titleError || slugIssue) return;
    try {
      const result = await update.mutateAsync({
        id: space.id,
        patch: {
          title: form.title.trim(),
          slug: form.slug,
          description_md: form.description_md.trim() || null,
          accent: form.accent,
          icon: form.icon.trim() || null,
        },
      });
      setSaved(result);
      setForm(toForm(result));
      notify.success(t('admin.saved'));
    } catch (err) {
      if (err instanceof ApiError && err.code === 'slug_taken') setSlugTaken(form.slug);
      else notify.error(errorMessage(err));
    }
  };

  return (
    <div className="flex flex-col gap-8">
      <form onSubmit={onSubmit} noValidate className="flex max-w-2xl flex-col gap-5">
        <TextField
          label={t('admin.form.title')}
          value={form.title}
          onChange={(e) => set('title', e.target.value)}
          maxLength={SPACE_TITLE_MAX}
          required
          error={titleError}
        />
        <TextField
          label={t('admin.form.slug')}
          hint={
            slugChanged ? (
              <span className="text-warning">{t('admin.info.slugWarning')}</span>
            ) : (
              t('admin.form.slugHint', { url: `/s/${form.slug}` })
            )
          }
          value={form.slug}
          onChange={(e) => set('slug', e.target.value.toLowerCase())}
          maxLength={SPACE_SLUG_MAX}
          required
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="font-mono"
          error={slugError}
        />

        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-text">{t('admin.info.description')}</span>
            <Button
              variant="ghost"
              size="sm"
              onClick={togglePreview}
              icon={
                preview ? (
                  <PenLine className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )
              }
            >
              {t(preview ? 'admin.info.edit' : 'admin.info.preview')}
            </Button>
          </div>
          {preview ? (
            <div className="min-h-32 rounded-lg border border-border bg-surface p-3">
              {form.description_md.trim() ? (
                <MarkdownView>{form.description_md}</MarkdownView>
              ) : (
                <p className="text-sm text-muted">{t('admin.info.previewEmpty')}</p>
              )}
            </div>
          ) : (
            <TextArea
              label={<span className="sr-only">{t('admin.info.description')}</span>}
              hint={t('admin.info.descriptionHint')}
              value={form.description_md}
              onChange={(e) => set('description_md', e.target.value)}
              maxLength={SPACE_DESCRIPTION_MAX}
              rows={6}
            />
          )}
        </div>

        <AccentPicker value={form.accent} onChange={(a) => set('accent', a)} />

        <TextField
          label={t('admin.info.icon')}
          hint={t('admin.info.iconHint')}
          value={form.icon}
          onChange={(e) => set('icon', e.target.value)}
          maxLength={SPACE_ICON_MAX}
          fieldClassName="max-w-xs"
        />

        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center sm:justify-end">
          {dirty && (
            <Button variant="ghost" onClick={() => setForm(baseForm)}>
              {t('admin.action.discard')}
            </Button>
          )}
          <Button
            type="submit"
            loading={update.isPending}
            disabled={!dirty || Boolean(titleError || slugIssue)}
          >
            {t('admin.action.save')}
          </Button>
        </div>
      </form>

      <CoverSection space={base} />
    </div>
  );
}

/**
 * Chọn màu nhấn: radiogroup tự dựng vì ô màu không có nhãn chữ (Radio của bộ UI luôn có vòng tròn
 * + chữ). Giữ roving tabindex + phím mũi tên như RadioGroup.
 */
function AccentPicker({ value, onChange }: { value: Accent; onChange: (a: Accent) => void }) {
  const refs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKey = (e: KeyboardEvent<HTMLButtonElement>, idx: number) => {
    const forward = e.key === 'ArrowRight' || e.key === 'ArrowDown';
    const backward = e.key === 'ArrowLeft' || e.key === 'ArrowUp';
    if (!forward && !backward) return;
    e.preventDefault();
    const nextIdx = (idx + (forward ? 1 : -1) + PALETTE.length) % PALETTE.length;
    const next = PALETTE[nextIdx];
    if (!next) return;
    onChange(next);
    refs.current[nextIdx]?.focus();
  };

  return (
    <div className="flex flex-col gap-2">
      <span id="accent-label" className="text-sm font-medium text-text">
        {t('admin.info.accent')}
      </span>
      <div role="radiogroup" aria-labelledby="accent-label" className="flex flex-wrap gap-2">
        {PALETTE.map((a, idx) => {
          const checked = a === value;
          const c = accentClasses(a);
          return (
            <button
              key={a}
              ref={(el) => {
                refs.current[idx] = el;
              }}
              type="button"
              role="radio"
              aria-checked={checked}
              aria-label={t(accentLabelKey(a))}
              data-tooltip={t(accentLabelKey(a))}
              tabIndex={checked ? 0 : -1}
              onClick={() => onChange(a)}
              onKeyDown={(e) => onKey(e, idx)}
              className={cx(
                'flex size-11 items-center justify-center rounded-full ring-offset-2 ring-offset-bg transition-shadow sm:size-9',
                c.solid,
                checked ? cx('ring-2', c.ring) : null,
              )}
            >
              {/* Chấm bg-bg: tương phản với ô màu ở cả hai theme mà không cần màu chữ riêng. */}
              {checked && <span className="size-3 rounded-full bg-bg" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Ảnh bìa (P1-19): resize ở trình duyệt (GIF giữ nguyên, P6-43) → R2 khu public, thư mục covers/<spaceId>/. */
function CoverSection({ space }: { space: Space }) {
  const notify = useNotify();
  const { update } = useSpaceMutations();
  const upload = useUploadFile();
  const removeFiles = useDeleteFiles();
  // Dọn file kiểu "cố gắng": hỏng cũng không sao (chỉ tốn chỗ), không làm phiền người dùng.
  const cleanup = (path: string) =>
    void removeFiles.mutateAsync({ area: 'public', paths: [path] }).catch(() => undefined);
  const inputRef = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const busy = progress !== null;
  const url = publicFileUrl(space.cover_path);

  const onPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    // Xoá giá trị để chọn lại đúng file đó vẫn kích hoạt onChange.
    e.target.value = '';
    if (!file) return;
    setProgress(0);
    let newPath: string | null = null;
    try {
      let cover: PreparedCover;
      try {
        cover = await prepareCover(file);
      } catch (err) {
        const tooLarge = err instanceof Error && err.message === 'gif_too_large';
        notify.error(
          tooLarge
            ? t('admin.cover.gifTooLarge', { max: COVER_GIF_MAX_MB })
            : t('admin.cover.notImage'),
        );
        return;
      }
      // Luôn nằm trong thư mục con covers/<spaceId>/ (không bao giờ ở gốc bucket); tên ngẫu nhiên
      // để CDN không trả ảnh cũ khi thay.
      newPath = `covers/${space.id}/${crypto.randomUUID()}.${cover.ext}`;
      await upload.mutateAsync({
        area: 'public',
        path: newPath,
        file: cover.blob,
        onProgress: setProgress,
      });
      const oldPath = space.cover_path;
      await update.mutateAsync({ id: space.id, patch: { cover_path: newPath } });
      newPath = null;
      notify.success(t('admin.cover.uploaded'));
      if (oldPath) cleanup(oldPath);
    } catch (err) {
      notify.error(errorMessage(err));
      // Đã upload nhưng không gắn được vào không gian: xoá file mồ côi.
      if (newPath) cleanup(newPath);
    } finally {
      setProgress(null);
    }
  };

  const removeCover = async () => {
    const oldPath = space.cover_path;
    try {
      await update.mutateAsync({ id: space.id, patch: { cover_path: null } });
    } catch (err) {
      notify.error(errorMessage(err));
      throw err;
    }
    notify.success(t('admin.cover.removed'));
    if (oldPath) cleanup(oldPath);
  };

  return (
    <section aria-labelledby="cover-title" className="flex max-w-2xl flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h3 id="cover-title" className="text-sm font-medium text-text">
          {t('admin.cover.title')}
        </h3>
        <p className="text-xs text-muted">{t('admin.cover.note')}</p>
        <p className="text-xs text-muted">{t('admin.cover.gifNote', { max: COVER_GIF_MAX_MB })}</p>
      </div>
      <div className="relative aspect-[16/7] w-full overflow-hidden rounded-xl border border-border bg-surface-2">
        {url ? (
          <img
            src={url}
            alt={t('admin.cover.alt', { title: space.title })}
            className="size-full object-cover"
          />
        ) : (
          <div
            className={cx(
              'flex size-full items-center justify-center text-sm',
              accentClasses(toAccent(space.accent)).soft,
            )}
          >
            <span className="rounded-lg bg-bg/80 px-3 py-1 text-muted">
              {t('admin.cover.empty')}
            </span>
          </div>
        )}
        {busy && (
          <div className="absolute inset-x-0 bottom-0 bg-bg/80 p-3">
            <div
              role="progressbar"
              aria-label={t('admin.cover.uploading')}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round((progress ?? 0) * 100)}
              className="h-2 overflow-hidden rounded-full bg-surface-2"
            >
              <div
                className="h-full bg-accent transition-[width]"
                style={{ width: `${Math.round((progress ?? 0) * 100)}%` }}
              />
            </div>
          </div>
        )}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => void onPick(e)}
      />
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          loading={busy}
          onClick={() => inputRef.current?.click()}
          icon={<ImagePlus className="size-4" aria-hidden="true" />}
        >
          {t(space.cover_path ? 'admin.cover.replace' : 'admin.cover.upload')}
        </Button>
        {space.cover_path && (
          <Button
            variant="ghost"
            disabled={busy}
            onClick={() => setConfirmRemove(true)}
            icon={<Trash2 className="size-4" aria-hidden="true" />}
          >
            {t('admin.cover.remove')}
          </Button>
        )}
      </div>
      <ConfirmDialog
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        title={t('admin.cover.removeTitle')}
        message={t('admin.cover.removeMessage')}
        confirmLabel={t('admin.cover.remove')}
        danger
        onConfirm={removeCover}
      />
    </section>
  );
}
