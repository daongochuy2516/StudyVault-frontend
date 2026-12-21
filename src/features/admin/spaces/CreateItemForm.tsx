import { useId, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router';
import { ApiError, errorMessage } from '../../../api/errors';
import type { DraftItemInput } from '../../../api/items';
import { Button, Modal, TextField, useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { slugify } from '../../../lib/text';
import {
  ITEM_GROUP_MAX,
  ITEM_SLUG_MAX,
  ITEM_TITLE_MAX,
  slugErrorKey,
  validateItemSlug,
} from './spaceMeta';

export interface CreateItemFormProps {
  open: boolean;
  onClose: () => void;
  groupLabels: readonly string[];
  /** Mutation tạo mục (trả id mục mới). */
  create: { mutateAsync: (input: DraftItemInput) => Promise<string>; isPending: boolean };
  title: string;
  hint: string;
  submitLabel: string;
  doneMessage: string;
  /** Trang soạn của mục vừa tạo. */
  editorHref: (itemId: string) => string;
}

/**
 * Form tạo mục nháp (quiz, bài học) rồi mở thẳng trang soạn. Cha đổi `key` mỗi lần mở để form sạch.
 */
export function CreateItemForm({
  open,
  onClose,
  groupLabels,
  create,
  title: dialogTitle,
  hint,
  submitLabel,
  doneMessage,
  editorHref,
}: CreateItemFormProps) {
  const notify = useNotify();
  const navigate = useNavigate();
  const formId = useId();
  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  const [slugEdited, setSlugEdited] = useState(false);
  const [group, setGroup] = useState('');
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
  const suggestions = groupLabels.filter((g) => g !== group.trim());

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (!trimmedTitle || slugIssue) return;
    try {
      const id = await create.mutateAsync({
        title: trimmedTitle,
        slug,
        group_label: group.trim() || null,
      });
      notify.success(doneMessage);
      onClose();
      void navigate(editorHref(id));
    } catch (err) {
      if (err instanceof ApiError && err.code === 'slug_taken') setSlugTaken(slug);
      else notify.error(errorMessage(err));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!create.isPending}
      title={dialogTitle}
      description={hint}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={create.isPending}>
            {t('admin.action.cancel')}
          </Button>
          <Button type="submit" form={formId} loading={create.isPending}>
            {submitLabel}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <TextField
          label={t('admin.form.title')}
          value={title}
          onChange={(e) => {
            setTitle(e.target.value);
            if (!slugEdited) setSlug(slugify(e.target.value, ITEM_SLUG_MAX));
          }}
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
