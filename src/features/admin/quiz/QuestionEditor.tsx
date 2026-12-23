import { ArrowDown, ArrowUp, Plus, Trash2, TriangleExclamationPoint, X } from 'lucide-react';
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { ApiError, errorMessage } from '../../../api/errors';
import { useQuizMutations, type QuestionInput } from '../../../api/quizzes';
import {
  Badge,
  Button,
  Checkbox,
  ConfirmDialog,
  Field,
  IconButton,
  Modal,
  Radio,
  RadioGroup,
  Select,
  Switch,
  TextField,
  cx,
  useNotify,
} from '../../../components/ui';
import { inputClass } from '../../../components/ui/fieldStyles';
import { SVQF_LIMITS, TRUE_FALSE_LABELS } from '../../../formats/svqf';
import { t } from '../../../i18n/t';
import {
  QUESTION_TYPES,
  type QuestionType,
  type QuizQuestion,
  type QuizSection,
} from '../../quiz/types';
import { applyTextEdit } from '../lesson/BodyEditor';
import { insertImage } from '../lesson/editorTransforms';
import {
  InsertImageButton,
  sharedExplanationAssets,
  useEditorAssets,
  type EditorAssetContext,
} from './InsertImage';
import { MarkdownField } from './MarkdownField';
import {
  addOption,
  changeType,
  draftFromQuestion,
  draftToInput,
  emptyDraft,
  moveOption,
  optionLetter,
  removeOption,
  sameDraft,
  setOptionText,
  toggleCorrect,
  validateDraft,
  type DraftError,
  type QuestionDraft,
} from './questionDraft';
import { flagLabelKey, flagTone, questionTypeKey } from './quizEditorMeta';
import { TagInput } from './TagInput';

const L = SVQF_LIMITS;
type Difficulty = 'none' | '1' | '2' | '3';

export interface QuestionEditorProps {
  itemId: string;
  sections: readonly QuizSection[];
  /** null = câu mới trong `defaultSectionId`. */
  question: QuizQuestion | null;
  defaultSectionId: string;
  /** Thẻ đã dùng trong quiz (gợi ý). */
  tagSuggestions: readonly string[];
  /** 'panel' = cột phải trên màn rộng; 'modal' = hộp thoại (bottom sheet trên điện thoại). */
  variant: 'panel' | 'modal';
  /** Chỉ dùng cho 'modal': cha giữ component khi đóng để Modal chạy hiệu ứng ra. */
  open?: boolean;
  onClose: () => void;
  /** Báo cho cha biết bản nháp có thay đổi chưa lưu (false khi gỡ trình soạn). */
  onDirtyChange?: (dirty: boolean) => void;
  /**
   * Sửa dữ liệu chưa lưu (wizard nhập): thay cho save_question. Resolve → đóng; reject → giữ mở.
   * Không có thì lưu thẳng lên server như trang soạn quiz.
   */
  onSave?: (input: QuestionInput) => void | Promise<void>;
  /** Như `onSave`, thay cho delete_questions. */
  onDelete?: () => void | Promise<void>;
  /** Tiêu đề thay cho "Sửa câu N" (câu chưa có số). */
  title?: string;
}

const msg = (e: DraftError | undefined) => (e ? t(e.key, e.params) : null);

/**
 * Trình soạn một câu hỏi (P2-51). Cha đổi `key` theo câu đang mở để state khởi tạo lại.
 * Kiểm lỗi ở client giống trigger check_question_row; server vẫn là chốt chặn cuối.
 */
export function QuestionEditor({
  itemId,
  sections,
  question,
  defaultSectionId,
  tagSuggestions,
  variant,
  open = true,
  onClose,
  onDirtyChange,
  onSave,
  onDelete,
  title: titleProp,
}: QuestionEditorProps) {
  const notify = useNotify();
  const { saveQuestion, deleteQuestions } = useQuizMutations(itemId);
  // Trang soạn quiz bọc EditorAssetsProvider: đề / phương án / lời giải có nút "Chèn ảnh". Wizard
  // nhập (sửa câu chưa lưu) không bọc nên không có (ảnh của wizard chọn ở bước Kiểm tra).
  const assetContext = useEditorAssets();
  const formId = useId();
  const titleId = useId();
  const [initial] = useState(() =>
    question ? draftFromQuestion(question) : emptyDraft(defaultSectionId),
  );
  const [draft, setDraft] = useState<QuestionDraft>(initial);
  const [submitted, setSubmitted] = useState(false);
  const [numberTaken, setNumberTaken] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [discardOpen, setDiscardOpen] = useState(false);

  // Quiz kín: lời giải gọi ảnh dùng chung (gõ tay / có từ trước) thì ảnh đó lộ trước khi nộp bài.
  const sharedInExplanation = useMemo(
    () =>
      sharedExplanationAssets(assetContext, {
        stem: draft.stem,
        options:
          draft.type === 'single' || draft.type === 'multiple'
            ? draft.options.map((o) => o.md)
            : [],
        explanation: draft.explanation,
      }),
    [assetContext, draft.stem, draft.type, draft.options, draft.explanation],
  );
  const errors = validateDraft(draft);
  const shown = submitted ? errors : {};
  const dirty = !sameDraft(initial, draft);
  const busy = saveQuestion.isPending || deleteQuestions.isPending;

  useEffect(() => {
    if (!onDirtyChange) return;
    onDirtyChange(dirty);
    return () => onDirtyChange(false);
  }, [dirty, onDirtyChange]);

  const close = onClose;
  const requestClose = () => {
    if (dirty && !busy) setDiscardOpen(true);
    else close();
  };

  const update = (patch: Partial<QuestionDraft>) => setDraft((d) => ({ ...d, ...patch }));

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length > 0) {
      notify.error(t('quizAdmin.editor.hasErrors'));
      return;
    }
    if (onSave) {
      await onSave(draftToInput(draft));
      close();
      return;
    }
    try {
      await saveQuestion.mutateAsync(draftToInput(draft));
      notify.success(t(question ? 'quizAdmin.editor.saved' : 'quizAdmin.editor.created'));
      close();
    } catch (err) {
      if (err instanceof ApiError && err.code === 'number_conflict') setNumberTaken(draft.number);
      else notify.error(errorMessage(err));
    }
  };

  const confirmDelete = async () => {
    if (!question) return;
    if (onDelete) {
      await onDelete();
      close();
      return;
    }
    try {
      await deleteQuestions.mutateAsync([question.id]);
    } catch (err) {
      notify.error(errorMessage(err));
      throw err;
    }
    notify.success(t('quizAdmin.editor.deleted', { n: question.number }));
    close();
  };

  const numberError =
    numberTaken !== null && numberTaken === draft.number && draft.number !== ''
      ? t('quizAdmin.editor.numberTaken', { n: draft.number })
      : msg(shown.number);

  const typeOptions = QUESTION_TYPES.map((type) => ({
    value: type,
    label: t(questionTypeKey(type)),
  }));
  const sectionOptions = sections.map((s) => ({ value: s.id, label: s.title }));
  const difficultyOptions: { value: Difficulty; label: string }[] = [
    { value: 'none', label: t('quizAdmin.difficulty.none') },
    { value: '1', label: t('quizAdmin.difficulty.1') },
    { value: '2', label: t('quizAdmin.difficulty.2') },
    { value: '3', label: t('quizAdmin.difficulty.3') },
  ];

  const title =
    titleProp ??
    (question
      ? t('quizAdmin.editor.editTitle', { n: question.number })
      : t('quizAdmin.editor.newTitle'));

  const form = (
    <form id={formId} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('quizAdmin.editor.type')}>
          {(c) => (
            <Select<QuestionType>
              {...c}
              options={typeOptions}
              value={draft.type}
              onChange={(type) => setDraft((d) => changeType(d, type))}
            />
          )}
        </Field>
        <TextField
          label={t('quizAdmin.editor.number')}
          hint={t('quizAdmin.editor.numberHint')}
          inputMode="numeric"
          value={draft.number}
          onChange={(e) => update({ number: e.target.value.replace(/[^\d]/g, '') })}
          maxLength={5}
          error={numberError}
        />
      </div>
      {sections.length > 1 && (
        <Field label={t('quizAdmin.editor.section')}>
          {(c) => (
            <Select<string>
              {...c}
              options={sectionOptions}
              value={draft.sectionId}
              onChange={(sectionId) => update({ sectionId })}
            />
          )}
        </Field>
      )}

      <MarkdownField
        label={t('quizAdmin.editor.stem')}
        hint={t('quizAdmin.editor.markdownHint')}
        required
        value={draft.stem}
        onChange={(stem) => update({ stem })}
        maxLength={L.stem}
        error={msg(shown.stem)}
        assetContext={assetContext}
        assetPart="stem"
      />

      <AnswerEditor draft={draft} setDraft={setDraft} errors={shown} assetContext={assetContext} />

      {(draft.type === 'single' || draft.type === 'multiple') && (
        <Switch
          checked={draft.lock}
          onChange={(lock) => update({ lock })}
          label={t('quizAdmin.editor.lock')}
          description={t('quizAdmin.editor.lockHint')}
        />
      )}

      <MarkdownField
        label={t('quizAdmin.editor.explanation')}
        value={draft.explanation}
        onChange={(explanation) => update({ explanation })}
        maxLength={L.explanation}
        error={msg(shown.explanation)}
        rows={3}
        assetContext={assetContext}
        assetPart="explanation"
      />
      {sharedInExplanation.length > 0 && (
        <p className="-mt-2 flex items-start gap-2 text-sm text-warning" role="status">
          <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('quizMedia.editor.sharedExplanation', { list: sharedInExplanation.join(', ') })}
        </p>
      )}

      <TagInput
        label={t('quizAdmin.editor.tags')}
        hint={t('quizAdmin.tags.hint')}
        value={draft.tags}
        onChange={(tags) => update({ tags })}
        suggestions={tagSuggestions}
        error={msg(shown.tags)}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('quizAdmin.editor.difficulty')}>
          {(c) => (
            <Select<Difficulty>
              {...c}
              options={difficultyOptions}
              value={draft.difficulty === null ? 'none' : (String(draft.difficulty) as Difficulty)}
              onChange={(v) =>
                update({ difficulty: v === 'none' ? null : (Number(v) as 1 | 2 | 3) })
              }
            />
          )}
        </Field>
        <TextField
          label={t('quizAdmin.editor.source')}
          hint={t('quizAdmin.editor.sourceHint')}
          value={draft.source}
          onChange={(e) => update({ source: e.target.value })}
          maxLength={L.source}
          error={msg(shown.source)}
        />
      </div>

      {draft.flags.length > 0 && (
        <div className="flex flex-col gap-2 rounded-lg border border-border bg-surface-2 p-3">
          <p className="text-sm font-medium text-text">{t('quizAdmin.editor.flags')}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            {draft.flags.map((f) => (
              <Badge key={f} tone={flagTone(f)}>
                {flagLabelKey(f) ? t(flagLabelKey(f)!) : f}
              </Badge>
            ))}
          </div>
          <p className="text-sm text-muted">{t('quizAdmin.editor.flagsHint')}</p>
          <Button
            variant="secondary"
            size="sm"
            className="w-fit"
            onClick={() => update({ flags: [] })}
          >
            {t('quizAdmin.editor.clearFlags')}
          </Button>
        </div>
      )}
    </form>
  );

  const footer = (
    <div className="flex flex-col-reverse gap-2 sm:flex-row sm:items-center">
      {question && (
        <Button
          variant="ghost"
          className="text-danger sm:mr-auto"
          icon={<Trash2 className="size-4" aria-hidden="true" />}
          onClick={() => setDeleteOpen(true)}
          disabled={busy}
        >
          {t('quizAdmin.editor.delete')}
        </Button>
      )}
      <Button
        variant="secondary"
        onClick={requestClose}
        disabled={busy}
        className={question ? undefined : 'sm:ml-auto'}
      >
        {t('admin.action.cancel')}
      </Button>
      <Button type="submit" form={formId} loading={saveQuestion.isPending}>
        {t(question ? 'admin.action.save' : 'quizAdmin.editor.create')}
      </Button>
    </div>
  );

  const dialogs = (
    <>
      <ConfirmDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        title={t('quizAdmin.editor.deleteTitle', { n: question?.number ?? '' })}
        message={t('quizAdmin.editor.deleteMessage')}
        confirmLabel={t('quizAdmin.editor.delete')}
        danger
        onConfirm={confirmDelete}
      />
      <ConfirmDialog
        open={discardOpen}
        onClose={() => setDiscardOpen(false)}
        title={t('quizAdmin.editor.discardTitle')}
        message={t('quizAdmin.editor.discardMessage')}
        confirmLabel={t('admin.action.discard')}
        danger
        onConfirm={close}
      />
    </>
  );

  if (variant === 'modal') {
    return (
      <>
        <Modal
          open={open}
          onClose={requestClose}
          dismissible={!busy}
          size="lg"
          title={title}
          footer={footer}
        >
          {form}
        </Modal>
        {dialogs}
      </>
    );
  }

  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 id={titleId} className="text-base font-semibold text-text">
          {title}
        </h3>
        <IconButton
          size="sm"
          label={t('quizAdmin.editor.close')}
          icon={<X className="size-4" aria-hidden="true" />}
          onClick={requestClose}
          disabled={busy}
        />
      </div>
      {form}
      <div className="border-t border-border pt-4">{footer}</div>
      {dialogs}
    </section>
  );
}

// ---- Đáp án theo loại câu ---------------------------------------------------------------------

function AnswerEditor({
  draft,
  setDraft,
  errors,
  assetContext,
}: {
  draft: QuestionDraft;
  setDraft: (fn: (d: QuestionDraft) => QuestionDraft) => void;
  errors: Record<string, DraftError>;
  assetContext: EditorAssetContext | null;
}) {
  const groupId = useId();
  // Ô của từng phương án (theo key) để chèn ảnh đúng chỗ con trỏ; bản nháp mới nhất để chèn sau khi
  // tải ảnh xong.
  const optionRefs = useRef(new Map<number, HTMLTextAreaElement>());
  // Ô đã từng được đặt con trỏ; chưa thì chèn ảnh ở cuối (vùng chọn mặc định là đầu ô).
  const focusedOptions = useRef(new Set<number>());
  const draftRef = useRef(draft);
  useLayoutEffect(() => {
    draftRef.current = draft;
  }, [draft]);
  const answerError = msg(errors.answer);
  const optionsError = msg(errors.options);

  if (draft.type === 'true_false') {
    return (
      <Group
        id={groupId}
        label={t('quizAdmin.editor.correct')}
        hint={t('quizAdmin.editor.trueFalseHint')}
        error={answerError}
      >
        <RadioGroup<'a' | 'b'>
          aria-labelledby={groupId}
          value={draft.trueFalse}
          onChange={(v) => setDraft((d) => ({ ...d, trueFalse: v }))}
          orientation="horizontal"
          className="gap-4"
        >
          <Radio value="a" label={TRUE_FALSE_LABELS.true} className="w-auto" />
          <Radio value="b" label={TRUE_FALSE_LABELS.false} className="w-auto" />
        </RadioGroup>
      </Group>
    );
  }

  if (draft.type === 'short_text') {
    return (
      <Group
        id={groupId}
        label={t('quizAdmin.editor.accepted')}
        hint={t('quizAdmin.editor.acceptedHint')}
        error={answerError}
      >
        <ul className="flex flex-col gap-2">
          {draft.accepted.map((a, i) => (
            // Danh sách chuỗi đơn giản, thứ tự không quan trọng: chỉ số làm key là đủ.
            <li key={i} className="flex items-start gap-1">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <input
                  value={a}
                  aria-label={t('quizAdmin.editor.acceptedItem', { n: i + 1 })}
                  aria-invalid={errors[`accepted.${i}`] ? true : undefined}
                  aria-describedby={errors[`accepted.${i}`] ? `${groupId}-acc-${i}` : undefined}
                  maxLength={L.shortTextAnswer + 50}
                  onChange={(e) => {
                    const value = e.target.value;
                    setDraft((d) => ({
                      ...d,
                      accepted: d.accepted.map((x, j) => (j === i ? value : x)),
                    }));
                  }}
                  className={cx(inputClass, 'h-11 sm:h-(--control-h)')}
                />
                {errors[`accepted.${i}`] && (
                  <p id={`${groupId}-acc-${i}`} className="text-sm text-danger">
                    {msg(errors[`accepted.${i}`])}
                  </p>
                )}
              </div>
              <IconButton
                label={t('quizAdmin.editor.removeAccepted', { n: i + 1 })}
                icon={<X className="size-4" aria-hidden="true" />}
                disabled={draft.accepted.length <= 1}
                onClick={() =>
                  setDraft((d) => ({ ...d, accepted: d.accepted.filter((_, j) => j !== i) }))
                }
              />
            </li>
          ))}
        </ul>
        <Button
          variant="secondary"
          size="sm"
          className="w-fit"
          icon={<Plus className="size-4" aria-hidden="true" />}
          disabled={draft.accepted.length >= L.shortTextAnswers}
          onClick={() => setDraft((d) => ({ ...d, accepted: [...d.accepted, ''] }))}
        >
          {t('quizAdmin.editor.addAccepted')}
        </Button>
      </Group>
    );
  }

  const single = draft.type === 'single';
  const rows = draft.options.map((o, i) => {
    const letter = optionLetter(i);
    const err = errors[`option.${o.key}`];
    const errId = `${groupId}-opt-${o.key}`;
    const marker = single ? (
      <Radio
        value={String(o.key)}
        label={
          <>
            <span aria-hidden="true">{letter}</span>
            <span className="sr-only">{t('quizAdmin.editor.markCorrect', { letter })}</span>
          </>
        }
        className="w-auto shrink-0"
      />
    ) : (
      <Checkbox
        checked={draft.correct.includes(o.key)}
        onChange={() => setDraft((d) => toggleCorrect(d, o.key))}
        label={letter}
        aria-label={t('quizAdmin.editor.markCorrect', { letter })}
        className="shrink-0"
      />
    );
    return (
      <li key={o.key} className="flex flex-col gap-1 rounded-lg border border-border p-2">
        <div className="flex items-start gap-2">
          <div className="w-16 shrink-0">{marker}</div>
          <textarea
            ref={(el) => {
              if (el) optionRefs.current.set(o.key, el);
              else optionRefs.current.delete(o.key);
            }}
            value={o.md}
            onFocus={() => focusedOptions.current.add(o.key)}
            rows={2}
            aria-label={t('quizAdmin.editor.optionLabel', { letter })}
            aria-invalid={err ? true : undefined}
            aria-describedby={err ? errId : undefined}
            maxLength={L.option}
            onChange={(e) => {
              const value = e.target.value;
              setDraft((d) => setOptionText(d, o.key, value));
            }}
            className={cx(inputClass, 'min-h-11 min-w-0 flex-1 resize-y py-2')}
          />
        </div>
        <div className="flex items-center justify-between gap-1">
          {err ? (
            <p id={errId} className="text-sm text-danger">
              {msg(err)}
            </p>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-0.5">
            {assetContext && (
              <InsertImageButton
                variant="icon"
                context={assetContext}
                part="option"
                fieldLabel={t('quizAdmin.editor.optionLabel', { letter })}
                getSelection={() => {
                  const ta = optionRefs.current.get(o.key);
                  const end = o.md.length;
                  return ta && focusedOptions.current.has(o.key)
                    ? { start: ta.selectionStart, end: ta.selectionEnd }
                    : { start: end, end };
                }}
                onInsert={(name, sel) => {
                  const current = draftRef.current.options.find((x) => x.key === o.key)?.md ?? '';
                  applyTextEdit(
                    optionRefs.current.get(o.key) ?? null,
                    current,
                    insertImage(current, sel, name),
                    (value) => setDraft((d) => setOptionText(d, o.key, value)),
                  );
                }}
              />
            )}
            <IconButton
              size="sm"
              label={t('quizAdmin.editor.optionUp', { letter })}
              icon={<ArrowUp className="size-4" aria-hidden="true" />}
              disabled={i === 0}
              onClick={() => setDraft((d) => moveOption(d, o.key, -1))}
            />
            <IconButton
              size="sm"
              label={t('quizAdmin.editor.optionDown', { letter })}
              icon={<ArrowDown className="size-4" aria-hidden="true" />}
              disabled={i === draft.options.length - 1}
              onClick={() => setDraft((d) => moveOption(d, o.key, 1))}
            />
            <IconButton
              size="sm"
              variant="danger"
              label={t('quizAdmin.editor.optionRemove', { letter })}
              icon={<Trash2 className="size-4" aria-hidden="true" />}
              disabled={draft.options.length <= L.minOptions}
              onClick={() => setDraft((d) => removeOption(d, o.key))}
            />
          </div>
        </div>
      </li>
    );
  });

  return (
    <Group
      id={groupId}
      label={t('quizAdmin.editor.options')}
      hint={t(single ? 'quizAdmin.editor.singleHint' : 'quizAdmin.editor.multipleHint')}
      error={answerError ?? optionsError}
    >
      {single ? (
        <RadioGroup<string>
          aria-labelledby={groupId}
          value={draft.correct[0] !== undefined ? String(draft.correct[0]) : null}
          onChange={(v) => setDraft((d) => toggleCorrect(d, Number(v)))}
        >
          <ul className="flex flex-col gap-2">{rows}</ul>
        </RadioGroup>
      ) : (
        <ul className="flex flex-col gap-2" aria-labelledby={groupId}>
          {rows}
        </ul>
      )}
      <Button
        variant="secondary"
        size="sm"
        className="w-fit"
        icon={<Plus className="size-4" aria-hidden="true" />}
        disabled={draft.options.length >= L.maxOptions}
        onClick={() => setDraft((d) => addOption(d))}
      >
        {t('quizAdmin.editor.addOption')}
      </Button>
    </Group>
  );
}

function Group({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: string;
  hint?: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-2">
      <p id={id} className="text-sm font-medium text-text">
        {label}
      </p>
      {hint && <p className="text-sm text-muted">{hint}</p>}
      {children}
      {error && (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
