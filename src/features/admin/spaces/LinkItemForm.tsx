import { useId, useState, type FormEvent } from 'react';
import { ApiError, errorMessage } from '../../../api/errors';
import { useItemMutations, type Item } from '../../../api/items';
import { Button, Modal, Switch, TextArea, TextField, useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { slugify } from '../../../lib/text';
import {
  isValidHttpUrl,
  ITEM_GROUP_MAX,
  ITEM_SLUG_MAX,
  ITEM_SUMMARY_MAX,
  ITEM_TITLE_MAX,
  LINK_URL_MAX,
  normalizeHttpUrl,
  slugErrorKey,
  SPACE_DESCRIPTION_MAX,
  toStatus,
  validateItemSlug,
} from './spaceMeta';

export interface LinkItemFormProps {
  open: boolean;
  onClose: () => void;
  spaceId: string;
  /** null = thêm mục mới. */
  item: Item | null;
  /** Nhãn nhóm đã có trong không gian, để bấm chọn nhanh thay vì gõ lại (tránh lệch chính tả). */
  groupLabels: readonly string[];
}

/**
 * Form mục link. Cha đổi `key` mỗi lần mở để state khởi tạo lại từ `item`, nhưng vẫn giữ component
 * khi đóng để Modal chạy hiệu ứng ra.
 */
export function LinkItemForm({ open, onClose, spaceId, item, groupLabels }: LinkItemFormProps) {
  const notify = useNotify();
  const { saveLink } = useItemMutations(spaceId);
  const formId = useId();

  const [title, setTitle] = useState(item?.title ?? '');
  const [slug, setSlug] = useState(item?.slug ?? '');
  // Mục đã có: slug giữ nguyên dù sửa tiêu đề (đổi slug làm hỏng link cũ).
  const [slugEdited, setSlugEdited] = useState(item !== null);
  const [url, setUrl] = useState(item?.links?.url ?? '');
  const [summary, setSummary] = useState(item?.summary ?? '');
  const [group, setGroup] = useState(item?.group_label ?? '');
  const [note, setNote] = useState(item?.links?.note_md ?? '');
  const [published, setPublished] = useState(item ? toStatus(item.status) === 'published' : false);
  const [submitted, setSubmitted] = useState(false);
  const [slugTaken, setSlugTaken] = useState<string | null>(null);

  const trimmedTitle = title.trim();
  const trimmedUrl = normalizeHttpUrl(url);
  const slugIssue = validateItemSlug(slug);
  const titleError = submitted && !trimmedTitle ? t('admin.form.titleRequired') : null;
  const slugError =
    slugTaken !== null && slugTaken === slug
      ? t('error.slugTaken')
      : submitted && slugIssue
        ? t(slugErrorKey(slugIssue))
        : null;
  const urlError =
    submitted && !isValidHttpUrl(trimmedUrl)
      ? t(trimmedUrl ? 'admin.link.urlInvalid' : 'admin.link.urlRequired')
      : null;

  const suggestions = groupLabels.filter((g) => g !== group.trim());

  const onTitleChange = (value: string) => {
    setTitle(value);
    if (!slugEdited) setSlug(slugify(value, ITEM_SLUG_MAX));
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (!trimmedTitle || slugIssue || !isValidHttpUrl(trimmedUrl)) return;
    try {
      await saveLink.mutateAsync({
        itemId: item?.id ?? null,
        input: {
          title: trimmedTitle,
          slug,
          url: trimmedUrl,
          summary: summary.trim() || null,
          group_label: group.trim() || null,
          note_md: note.trim() || null,
          status: published ? 'published' : 'draft',
        },
      });
      notify.success(t(item ? 'admin.saved' : 'admin.link.added'));
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'slug_taken') setSlugTaken(slug);
      else notify.error(errorMessage(err));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!saveLink.isPending}
      size="lg"
      title={t(item ? 'admin.link.editTitle' : 'admin.link.addTitle')}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={saveLink.isPending}>
            {t('admin.action.cancel')}
          </Button>
          <Button type="submit" form={formId} loading={saveLink.isPending}>
            {t(item ? 'admin.action.save' : 'admin.link.add')}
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
          hint={t('admin.link.slugHint')}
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
        <TextField
          type="url"
          inputMode="url"
          label={t('admin.link.url')}
          placeholder="https://"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          maxLength={LINK_URL_MAX}
          required
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          error={urlError}
        />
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
        <TextArea
          label={t('admin.link.note')}
          hint={t('admin.link.noteHint')}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          maxLength={SPACE_DESCRIPTION_MAX}
          rows={3}
        />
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
