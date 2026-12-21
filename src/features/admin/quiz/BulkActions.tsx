import { FolderInput, Tags, Trash2, X, FlagOff } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { errorMessage } from '../../../api/errors';
import { useQuizMutations } from '../../../api/quizzes';
import {
  Button,
  ConfirmDialog,
  Field,
  Modal,
  Radio,
  RadioGroup,
  Select,
  useNotify,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';
import type { QuizSection } from '../../quiz/types';
import { TagInput } from './TagInput';

export interface BulkActionsProps {
  itemId: string;
  selected: readonly string[];
  sections: readonly QuizSection[];
  tagSuggestions: readonly string[];
  /** Có câu nào trong lựa chọn mang cờ không (bật nút Xoá cờ). */
  anyFlagged: boolean;
  onClear: () => void;
}

type Dialog = 'move' | 'tags' | 'delete' | null;

/** Thanh thao tác hàng loạt (P2-52): chuyển phần, gắn / gỡ thẻ, xoá cờ, xoá. */
export function BulkActions({
  itemId,
  selected,
  sections,
  tagSuggestions,
  anyFlagged,
  onClear,
}: BulkActionsProps) {
  const notify = useNotify();
  const { deleteQuestions, clearFlags } = useQuizMutations(itemId);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [session, setSession] = useState(0);
  // Giữ số câu lúc mở hộp thoại để chữ không đổi giữa hiệu ứng đóng.
  const [count, setCount] = useState(0);
  const n = selected.length;

  const open = (d: Dialog) => {
    setCount(n);
    setSession((s) => s + 1);
    setDialog(d);
  };

  const confirmDelete = async () => {
    try {
      const deleted = await deleteQuestions.mutateAsync([...selected]);
      notify.success(t('quizAdmin.bulk.deleted', { count: formatCount(deleted) }));
      onClear();
    } catch (err) {
      notify.error(errorMessage(err));
      throw err;
    }
  };

  const onClearFlags = async () => {
    try {
      const done = await clearFlags.mutateAsync([...selected]);
      notify.success(t('quizAdmin.bulk.flagsCleared', { count: formatCount(done) }));
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };

  return (
    <div
      role="region"
      aria-label={t('quizAdmin.bulk.label')}
      className="flex flex-col gap-2 rounded-xl border border-accent bg-accent-soft p-2 sm:flex-row sm:flex-wrap sm:items-center"
    >
      <p className="px-1 text-sm font-medium text-text" aria-live="polite">
        {t('quizAdmin.bulk.selected', { count: formatCount(n) })}
      </p>
      <div className="flex flex-wrap gap-1 sm:ml-auto">
        <Button
          variant="secondary"
          size="sm"
          icon={<FolderInput className="size-4" aria-hidden="true" />}
          onClick={() => open('move')}
          disabled={sections.length < 2}
        >
          {t('quizAdmin.bulk.move')}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          icon={<Tags className="size-4" aria-hidden="true" />}
          onClick={() => open('tags')}
        >
          {t('quizAdmin.bulk.tags')}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          icon={<FlagOff className="size-4" aria-hidden="true" />}
          onClick={() => void onClearFlags()}
          loading={clearFlags.isPending}
          disabled={!anyFlagged}
        >
          {t('quizAdmin.bulk.clearFlags')}
        </Button>
        <Button
          variant="danger"
          size="sm"
          icon={<Trash2 className="size-4" aria-hidden="true" />}
          onClick={() => open('delete')}
        >
          {t('quizAdmin.bulk.delete')}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          icon={<X className="size-4" aria-hidden="true" />}
          onClick={onClear}
        >
          {t('quizAdmin.bulk.clear')}
        </Button>
      </div>

      <MoveDialog
        key={`move-${session}`}
        open={dialog === 'move'}
        onClose={() => setDialog(null)}
        itemId={itemId}
        ids={selected}
        count={count}
        sections={sections}
        onDone={onClear}
      />
      <TagsDialog
        key={`tags-${session}`}
        open={dialog === 'tags'}
        onClose={() => setDialog(null)}
        itemId={itemId}
        ids={selected}
        count={count}
        suggestions={tagSuggestions}
      />
      <ConfirmDialog
        open={dialog === 'delete'}
        onClose={() => setDialog(null)}
        title={t('quizAdmin.bulk.deleteTitle', { count: formatCount(count) })}
        message={t('quizAdmin.bulk.deleteMessage', { count: formatCount(count) })}
        confirmLabel={t('quizAdmin.bulk.deleteConfirm', { count: formatCount(count) })}
        danger
        onConfirm={confirmDelete}
      />
    </div>
  );
}

function MoveDialog({
  open,
  onClose,
  itemId,
  ids,
  count,
  sections,
  onDone,
}: {
  open: boolean;
  onClose: () => void;
  itemId: string;
  ids: readonly string[];
  count: number;
  sections: readonly QuizSection[];
  onDone: () => void;
}) {
  const notify = useNotify();
  const { moveQuestions } = useQuizMutations(itemId);
  const formId = useId();
  const [target, setTarget] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!target) return;
    try {
      const moved = await moveQuestions.mutateAsync({ ids: [...ids], sectionId: target });
      const title = sections.find((s) => s.id === target)?.title ?? '';
      notify.success(t('quizAdmin.bulk.moved', { count: formatCount(moved), title }));
      onDone();
      onClose();
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!moveQuestions.isPending}
      title={t('quizAdmin.bulk.moveTitle', { count: formatCount(count) })}
      description={t('quizAdmin.bulk.moveHint')}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={moveQuestions.isPending}>
            {t('admin.action.cancel')}
          </Button>
          <Button type="submit" form={formId} loading={moveQuestions.isPending} disabled={!target}>
            {t('quizAdmin.bulk.move')}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={onSubmit} className="flex flex-col gap-4">
        <Field label={t('quizAdmin.bulk.targetSection')}>
          {(c) => (
            <Select<string>
              {...c}
              options={sections.map((s) => ({ value: s.id, label: s.title }))}
              value={target}
              onChange={setTarget}
              placeholder={t('quizAdmin.bulk.pickSection')}
            />
          )}
        </Field>
      </form>
    </Modal>
  );
}

function TagsDialog({
  open,
  onClose,
  itemId,
  ids,
  count,
  suggestions,
}: {
  open: boolean;
  onClose: () => void;
  itemId: string;
  ids: readonly string[];
  count: number;
  suggestions: readonly string[];
}) {
  const notify = useNotify();
  const { setTags } = useQuizMutations(itemId);
  const formId = useId();
  const [mode, setMode] = useState<'add' | 'remove'>('add');
  const [tags, setTagList] = useState<string[]>([]);
  const [submitted, setSubmitted] = useState(false);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (tags.length === 0) return;
    try {
      const changed = await setTags.mutateAsync({
        ids: [...ids],
        add: mode === 'add' ? tags : [],
        remove: mode === 'remove' ? tags : [],
      });
      notify.success(t('quizAdmin.bulk.tagsDone', { count: formatCount(changed) }));
      onClose();
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      dismissible={!setTags.isPending}
      title={t('quizAdmin.bulk.tagsTitle', { count: formatCount(count) })}
      footer={
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={onClose} disabled={setTags.isPending}>
            {t('admin.action.cancel')}
          </Button>
          {/* Không khoá khi chưa có thẻ: chữ đang gõ chỉ thành thẻ khi rời ô (lúc bấm nút này). */}
          <Button type="submit" form={formId} loading={setTags.isPending}>
            {t(mode === 'add' ? 'quizAdmin.bulk.tagsAdd' : 'quizAdmin.bulk.tagsRemove')}
          </Button>
        </div>
      }
    >
      <form id={formId} onSubmit={onSubmit} className="flex flex-col gap-4">
        <RadioGroup<'add' | 'remove'>
          label={t('quizAdmin.bulk.tagsMode')}
          value={mode}
          onChange={setMode}
          orientation="horizontal"
          className="gap-4"
        >
          <Radio value="add" label={t('quizAdmin.bulk.tagsAdd')} className="w-auto" />
          <Radio value="remove" label={t('quizAdmin.bulk.tagsRemove')} className="w-auto" />
        </RadioGroup>
        <TagInput
          label={t('quizAdmin.editor.tags')}
          hint={t('quizAdmin.tags.hint')}
          value={tags}
          onChange={setTagList}
          suggestions={suggestions}
          error={submitted && tags.length === 0 ? t('quizAdmin.bulk.tagsRequired') : null}
        />
      </form>
    </Modal>
  );
}
