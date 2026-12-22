import { useId, useMemo, useState, type FormEvent } from 'react';
import { ApiError, errorMessage } from '../../../api/errors';
import { useItemMutations, useSpaceItems, type Item } from '../../../api/items';
import { Button, Modal, TextArea, TextField, useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';
import {
  ITEM_GROUP_MAX,
  ITEM_SLUG_MAX,
  ITEM_SUMMARY_MAX,
  ITEM_TITLE_MAX,
  slugErrorKey,
  validateItemSlug,
} from './spaceMeta';

export interface ItemInfoFormProps {
  open: boolean;
  onClose: () => void;
  spaceId: string;
  item: Item;
}

/**
 * Sửa tên, đường dẫn, nhóm, tóm tắt của một mục đã có (quiz chưa có chỗ nào khác để đổi tên).
 * Cha đổi `key` mỗi lần mở để form lấy lại giá trị đang lưu.
 */
export function ItemInfoForm({ open, onClose, spaceId, item }: ItemInfoFormProps) {
  const notify = useNotify();
  const formId = useId();
  const { update } = useItemMutations(spaceId);
  const items = useSpaceItems(spaceId);
  const [title, setTitle] = useState(item.title);
  const [slug, setSlug] = useState(item.slug);
  const [summary, setSummary] = useState(item.summary ?? '');
  const [group, setGroup] = useState(item.group_label ?? '');
  const [submitted, setSubmitted] = useState(false);
  const [slugTaken, setSlugTaken] = useState<string | null>(null);

  const trimmedTitle = title.trim();
  const slugIssue = validateItemSlug(slug);
  const titleError = submitted && !trimmedTitle ? t('admin.form.titleRequired') : null;
  const slugError =
    slugTaken !== null && slugTaken === slug
      ? t('error.slugTaken')
      : submitted && slugIssue
        ? t(slugErrorKey(slugIssue))
        : null;
  const groupLabels = useMemo(() => {
    const set = new Set<string>();
    for (const i of items.data ?? []) if (i.group_label) set.add(i.group_label);
    return [...set];
  }, [items.data]);
  const suggestions = groupLabels.filter((g) => g !== group.trim());
  // Mục đã xuất bản đổi đường dẫn thì link người khác đã lưu sẽ hỏng: báo trước khi lưu.
  const slugChanged = slug !== item.slug && item.status === 'published';

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (!trimmedTitle || slugIssue) return;
    const patch = {
      title: trimmedTitle,
      slug,
      summary: summary.trim() || null,
      group_label: group.trim() || null,
    };
    if (
      patch.title === item.title &&
      patch.slug === item.slug &&
      patch.summary === (item.summary ?? null) &&
      patch.group_label === (item.group_label ?? null)
    ) {
      onClose();
      return;
    }
    try {
      await update.mutateAsync({ id: item.id, patch });
      notify.success(t('admin.itemInfo.saved', { title: patch.title }));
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
      dismissible={!update.isPending}
      title={t('admin.itemInfo.title')}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={update.isPending}>
            {t('admin.action.cancel')}
          </Button>
          <Button type="submit" form={formId} loading={update.isPending}>
            {t('admin.action.save')}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <TextField
          label={t('admin.form.title')}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={ITEM_TITLE_MAX}
          required
          error={titleError}
        />
        <TextField
          label={t('admin.form.slug')}
          hint={slugChanged ? t('admin.itemInfo.slugChanged') : t('admin.link.slugHint')}
          value={slug}
          onChange={(e) => setSlug(e.target.value.toLowerCase())}
          maxLength={ITEM_SLUG_MAX}
          required
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="font-mono"
          error={slugError}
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
      </form>
    </Modal>
  );
}
