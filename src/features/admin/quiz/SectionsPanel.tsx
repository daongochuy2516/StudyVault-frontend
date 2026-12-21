import { ArrowDown, ArrowUp, Pencil, Plus, Trash2 } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { ApiError, errorMessage } from '../../../api/errors';
import { useQuizMutations } from '../../../api/quizzes';
import {
  Button,
  ConfirmDialog,
  IconButton,
  Modal,
  TextArea,
  TextField,
  cx,
  useNotify,
} from '../../../components/ui';
import { SECTION_KEY_RE, SVQF_LIMITS } from '../../../formats/svqf';
import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';
import type { QuizSection } from '../../quiz/types';

/** Giá trị đặc biệt của ?section: xem câu của mọi phần. */
export const ALL_SECTIONS = 'all';

export interface SectionsPanelProps {
  itemId: string;
  sections: readonly QuizSection[];
  counts: ReadonlyMap<string, number>;
  /** id phần đang chọn hoặc ALL_SECTIONS. */
  selected: string;
  onSelect: (id: string) => void;
  totalCount: number;
}

/** Cột trái của tab Câu hỏi: chọn phần, thêm / đổi tên / xoá / đổi thứ tự phần. */
export function SectionsPanel({
  itemId,
  sections,
  counts,
  selected,
  onSelect,
  totalCount,
}: SectionsPanelProps) {
  const notify = useNotify();
  const { reorderSections, deleteSection } = useQuizMutations(itemId);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<QuizSection | null>(null);
  const [formSession, setFormSession] = useState(0);
  const [toDelete, setToDelete] = useState<QuizSection | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const openForm = (section: QuizSection | null) => {
    setEditing(section);
    setFormSession((n) => n + 1);
    setFormOpen(true);
  };

  const move = (index: number, dir: -1 | 1) => {
    if (reorderSections.isPending) return;
    const ids = sections.map((s) => s.id);
    const to = index + dir;
    const moved = ids[index];
    if (moved === undefined || to < 0 || to >= ids.length) return;
    ids.splice(index, 1);
    ids.splice(to, 0, moved);
    reorderSections.mutate(ids, { onError: (err) => notify.error(errorMessage(err)) });
  };

  const deleteCount = toDelete ? (counts.get(toDelete.id) ?? 0) : 0;

  const confirmDelete = async () => {
    if (!toDelete) return;
    try {
      await deleteSection.mutateAsync(toDelete.id);
    } catch (err) {
      notify.error(errorMessage(err));
      throw err;
    }
    notify.success(t('quizAdmin.section.deleted', { title: toDelete.title }));
    if (selected === toDelete.id) onSelect(sections.find((s) => s.id !== toDelete.id)?.id ?? '');
  };

  const rowClass = (active: boolean) =>
    cx(
      'flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-sm transition-colors sm:min-h-9',
      active ? 'bg-accent-soft font-medium text-accent' : 'text-text hover:bg-surface-2',
    );

  return (
    <nav aria-label={t('quizAdmin.section.listLabel')} className="flex flex-col gap-2">
      <ul className="flex flex-col gap-1">
        <li>
          <button
            type="button"
            aria-current={selected === ALL_SECTIONS || undefined}
            onClick={() => onSelect(ALL_SECTIONS)}
            className={rowClass(selected === ALL_SECTIONS)}
          >
            <span className="truncate">{t('quizAdmin.section.all')}</span>
            <span className="shrink-0 text-xs text-muted">{formatCount(totalCount)}</span>
          </button>
        </li>
        {sections.map((s, index) => {
          const active = selected === s.id;
          return (
            <li key={s.id} className="group flex flex-col gap-0.5">
              <button
                type="button"
                aria-current={active || undefined}
                onClick={() => onSelect(s.id)}
                className={rowClass(active)}
              >
                <span className="min-w-0 break-words">{s.title}</span>
                <span className="shrink-0 text-xs text-muted">
                  {formatCount(counts.get(s.id) ?? 0)}
                </span>
              </button>
              {active && (
                <div className="flex items-center justify-end gap-0.5">
                  <IconButton
                    size="sm"
                    label={t('quizAdmin.section.moveUp')}
                    icon={<ArrowUp className="size-4" aria-hidden="true" />}
                    disabled={index === 0}
                    aria-disabled={reorderSections.isPending || undefined}
                    onClick={() => move(index, -1)}
                  />
                  <IconButton
                    size="sm"
                    label={t('quizAdmin.section.moveDown')}
                    icon={<ArrowDown className="size-4" aria-hidden="true" />}
                    disabled={index === sections.length - 1}
                    aria-disabled={reorderSections.isPending || undefined}
                    onClick={() => move(index, 1)}
                  />
                  <IconButton
                    size="sm"
                    label={t('quizAdmin.section.rename')}
                    icon={<Pencil className="size-4" aria-hidden="true" />}
                    onClick={() => openForm(s)}
                  />
                  <IconButton
                    size="sm"
                    variant="danger"
                    label={t('quizAdmin.section.delete')}
                    icon={<Trash2 className="size-4" aria-hidden="true" />}
                    onClick={() => {
                      setToDelete(s);
                      setDeleteOpen(true);
                    }}
                  />
                </div>
              )}
            </li>
          );
        })}
      </ul>
      <Button
        variant="secondary"
        size="sm"
        icon={<Plus className="size-4" aria-hidden="true" />}
        onClick={() => openForm(null)}
      >
        {t('quizAdmin.section.add')}
      </Button>

      <SectionForm
        key={formSession}
        open={formOpen}
        onClose={() => setFormOpen(false)}
        itemId={itemId}
        section={editing}
        onCreated={onSelect}
      />

      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={t('quizAdmin.section.deleteTitle', { title: toDelete?.title ?? '' })}
        message={
          deleteCount > 0
            ? t('quizAdmin.section.deleteMessage', {
                count: formatCount(deleteCount),
                key: toDelete?.key ?? '',
              })
            : t('quizAdmin.section.deleteEmpty')
        }
        confirmLabel={t('quizAdmin.section.delete')}
        danger
        requireText={deleteCount > 0 ? toDelete?.key : undefined}
        onConfirm={confirmDelete}
      />
    </nav>
  );
}

function SectionForm({
  open,
  onClose,
  itemId,
  section,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  itemId: string;
  section: QuizSection | null;
  onCreated: (id: string) => void;
}) {
  const notify = useNotify();
  const { saveSection } = useQuizMutations(itemId);
  const formId = useId();
  const [title, setTitle] = useState(section?.title ?? '');
  const [key, setKey] = useState(section?.key ?? '');
  const [description, setDescription] = useState(section?.description ?? '');
  const [submitted, setSubmitted] = useState(false);
  const [keyTaken, setKeyTaken] = useState<string | null>(null);

  const trimmedTitle = title.trim();
  const trimmedKey = key.trim();
  const titleError = submitted && !trimmedTitle ? t('admin.form.titleRequired') : null;
  const keyInvalid = trimmedKey !== '' && !SECTION_KEY_RE.test(trimmedKey);
  const keyError =
    keyTaken !== null && keyTaken === trimmedKey
      ? t('error.sectionKeyTaken')
      : submitted && keyInvalid
        ? t('quizAdmin.section.keyInvalid')
        : null;

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (!trimmedTitle || keyInvalid) return;
    try {
      const id = await saveSection.mutateAsync({
        ...(section ? { id: section.id } : {}),
        ...(trimmedKey ? { key: trimmedKey } : {}),
        title: trimmedTitle,
        description: description.trim() || null,
      });
      notify.success(t(section ? 'admin.saved' : 'quizAdmin.section.created'));
      if (!section) onCreated(id);
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'section_key_taken') setKeyTaken(trimmedKey);
      else notify.error(errorMessage(err));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!saveSection.isPending}
      title={t(section ? 'quizAdmin.section.editTitle' : 'quizAdmin.section.addTitle')}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={saveSection.isPending}>
            {t('admin.action.cancel')}
          </Button>
          <Button type="submit" form={formId} loading={saveSection.isPending}>
            {t(section ? 'admin.action.save' : 'quizAdmin.section.add')}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <TextField
          label={t('admin.form.title')}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          maxLength={SVQF_LIMITS.sectionTitle}
          required
          error={titleError}
        />
        <TextField
          label={t('quizAdmin.section.key')}
          hint={t('quizAdmin.section.keyHint')}
          value={key}
          onChange={(e) => setKey(e.target.value.toLowerCase())}
          maxLength={SVQF_LIMITS.sectionKey}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="font-mono"
          error={keyError}
        />
        <TextArea
          label={t('quizAdmin.section.description')}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          maxLength={SVQF_LIMITS.sectionDescription}
          rows={2}
        />
      </form>
    </Modal>
  );
}
