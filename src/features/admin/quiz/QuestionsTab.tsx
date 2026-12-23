import { FileQuestionMark, Flag, FolderPlus, Plus, Search } from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router';
import {
  Badge,
  Button,
  Checkbox,
  ConfirmDialog,
  DESKTOP_QUERY,
  EmptyState,
  Modal,
  ScrollArea,
  Select,
  Switch,
  TextField,
  cx,
  useMediaQuery,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';
import {
  QUESTION_TYPES,
  type QuestionType,
  type QuizData,
  type QuizQuestion,
} from '../../quiz/types';
import { BulkActions } from './BulkActions';
import { QuestionEditor } from './QuestionEditor';
import {
  filterQuestions,
  flagLabelKey,
  flagTone,
  parseQuestionFilters,
  plainPreview,
  questionTypeKey,
  searchIndex,
} from './quizEditorMeta';
import { ALL_SECTIONS, SectionsPanel } from './SectionsPanel';

/** Màn rộng (≥ 1024px): trình soạn câu thành cột phải; hẹp hơn thì mở hộp thoại. */
const WIDE_QUERY = '(min-width: 64rem)';
/** Số dòng vẽ mỗi lần ("Xem thêm" để vẽ tiếp): phần 400+ câu không làm chậm trang. */
const PAGE_SIZE = 100;
const NEW = 'new';
/** Giá trị "mọi thẻ" của Select lọc thẻ (không đưa lên URL). */
const ALL_TAGS = '\u0000all';

export interface QuestionsTabProps {
  quiz: QuizData;
  /**
   * Tab đang hiện. Tab ẩn vẫn giữ trình soạn (không mất bản nháp) nhưng không mở hộp thoại của nó
   * đè lên tab khác.
   */
  active?: boolean;
}

export function QuestionsTab({ quiz, active = true }: QuestionsTabProps) {
  const itemId = quiz.item_id;
  const [params, setParams] = useSearchParams();
  const filters = parseQuestionFilters(params);
  const isDesktop = useMediaQuery(DESKTOP_QUERY, true);
  const isWide = useMediaQuery(WIDE_QUERY, true);

  const sections = quiz.sections;
  const firstSection = sections[0]?.id ?? '';
  const selected =
    filters.sectionId === ALL_SECTIONS || sections.some((s) => s.id === filters.sectionId)
      ? (filters.sectionId as string)
      : firstSection;

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const q of quiz.questions) m.set(q.section_id, (m.get(q.section_id) ?? 0) + 1);
    return m;
  }, [quiz.questions]);

  const tagSuggestions = useMemo(
    () => [...new Set(quiz.questions.flatMap((q) => q.tags))].sort((a, b) => a.localeCompare(b)),
    [quiz.questions],
  );
  const sectionTitle = useMemo(() => new Map(sections.map((s) => [s.id, s.title])), [sections]);

  const index = useMemo(() => searchIndex(quiz.questions), [quiz.questions]);
  const { flagged, q: query, type: typeFilter, tag: tagFilter } = filters;
  const visible = useMemo(
    () =>
      filterQuestions(
        quiz.questions,
        {
          sectionId: selected === ALL_SECTIONS ? null : selected,
          flagged,
          q: query,
          type: typeFilter,
          tag: tagFilter,
        },
        index,
      ),
    [quiz.questions, index, selected, flagged, query, typeFilter, tagFilter],
  );
  const flaggedTotal = useMemo(
    () => quiz.questions.filter((q) => q.flags.length > 0).length,
    [quiz.questions],
  );

  const [limit, setLimit] = useState(PAGE_SIZE);
  const [checked, setChecked] = useState<ReadonlySet<string>>(() => new Set());
  // Đổi phần / bộ lọc: bỏ chọn và vẽ lại từ đầu.
  const viewKey = `${selected}|${flagged}|${query}|${typeFilter ?? ''}|${tagFilter ?? ''}`;
  const [prevView, setPrevView] = useState(viewKey);
  if (viewKey !== prevView) {
    setPrevView(viewKey);
    setLimit(PAGE_SIZE);
    setChecked(new Set());
  }
  // Câu đã bị xoá (bởi thao tác khác) thì bỏ khỏi lựa chọn.
  const checkedIds = visible.filter((q) => checked.has(q.id)).map((q) => q.id);
  const allChecked = visible.length > 0 && checkedIds.length === visible.length;

  // ---- Câu đang mở trên URL (?question=<id>|new) ----
  const questionParam = params.get('question');
  const openQuestion =
    questionParam && questionParam !== NEW
      ? (quiz.questions.find((q) => q.id === questionParam) ?? null)
      : null;
  const editorOpen = questionParam === NEW || openQuestion !== null;
  // Giữ câu cuối cùng đã mở để hộp thoại còn nội dung trong lúc chạy hiệu ứng đóng; mỗi lần mở
  // một câu (kể cả mở lại "câu mới") là một phiên mới để form khởi tạo lại.
  const currentParam = editorOpen ? questionParam : null;
  const [prevParam, setPrevParam] = useState<string | null>(null);
  const [session, setSession] = useState(0);
  const [lastQuestion, setLastQuestion] = useState<QuizQuestion | null>(null);
  if (currentParam !== prevParam) {
    setPrevParam(currentParam);
    if (currentParam !== null) {
      setSession((s) => s + 1);
      setLastQuestion(openQuestion);
    }
  }

  const update = (patch: Record<string, string | null>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(patch)) {
          if (v === null || v === '') next.delete(k);
          else next.set(k, v);
        }
        return next;
      },
      { replace: true },
    );

  // Bản nháp trong cột phải có thay đổi chưa lưu: bấm câu khác / Thêm câu / đổi phần sẽ thay trình
  // soạn, nên hỏi trước (hộp thoại tự lo khi đóng bằng nút Huỷ / Esc).
  const [editorDirty, setEditorDirty] = useState(false);
  const [pendingPatch, setPendingPatch] = useState<Record<string, string | null> | null>(null);
  const guarded = (patch: Record<string, string | null>) => {
    const replacesEditor =
      editorOpen && 'question' in patch && (patch.question ?? null) !== questionParam;
    if (replacesEditor && editorDirty) setPendingPatch(patch);
    else update(patch);
  };

  const openEditor = (id: string) => guarded({ question: id });
  const closeEditor = () => {
    setEditorDirty(false);
    update({ question: null });
  };

  const defaultSection = selected === ALL_SECTIONS ? firstSection : selected;

  if (sections.length === 0) {
    return (
      <div className="flex flex-col gap-4">
        <EmptyState
          icon={<FolderPlus className="size-6" aria-hidden="true" />}
          title={t('quizAdmin.questions.noSections')}
          body={t('quizAdmin.questions.noSectionsBody')}
        />
        <div className="mx-auto w-full max-w-xs">
          <SectionsPanel
            itemId={itemId}
            sections={sections}
            counts={counts}
            selected={selected}
            onSelect={(id) => update({ section: id })}
            totalCount={0}
          />
        </div>
      </div>
    );
  }

  const sectionsPanel = (
    <SectionsPanel
      itemId={itemId}
      sections={sections}
      counts={counts}
      selected={selected}
      onSelect={(id) => guarded({ section: id || null, question: null })}
      totalCount={quiz.questions.length}
    />
  );

  const typeOptions = [
    { value: 'all', label: t('quizAdmin.questions.allTypes') },
    ...QUESTION_TYPES.map((type) => ({ value: type, label: t(questionTypeKey(type)) })),
  ];

  // Thẻ trên URL không còn câu nào dùng vẫn giữ trong danh sách để Select hiện đúng giá trị.
  const tagValues =
    tagFilter && !tagSuggestions.includes(tagFilter)
      ? [...tagSuggestions, tagFilter]
      : tagSuggestions;
  const tagOptions = [
    { value: ALL_TAGS, label: t('quizAdmin.questions.allTags') },
    ...tagValues.map((tag) => ({ value: tag, label: tag })),
  ];

  const list = (
    <div className="flex min-w-0 flex-1 flex-col gap-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <TextField
          type="search"
          label={t('quizAdmin.questions.search')}
          placeholder={t('quizAdmin.questions.searchPlaceholder')}
          value={query}
          onChange={(e) => update({ q: e.target.value })}
          fieldClassName="flex-1"
          trailing={<Search className="size-4 text-muted" aria-hidden="true" />}
        />
        <div className="sm:w-44">
          <Select<string>
            label={t('quizAdmin.questions.type')}
            options={typeOptions}
            value={typeFilter ?? 'all'}
            onChange={(v) => update({ type: v === 'all' ? null : (v as QuestionType) })}
          />
        </div>
        {tagOptions.length > 1 && (
          <div className="sm:w-44">
            <Select<string>
              label={t('quizAdmin.questions.tag')}
              options={tagOptions}
              value={tagFilter ?? ALL_TAGS}
              onChange={(v) => update({ tag: v === ALL_TAGS ? null : v })}
            />
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Switch
          checked={flagged}
          onChange={(on) => update({ flagged: on ? '1' : null })}
          label={t('quizAdmin.questions.flagged', { count: formatCount(flaggedTotal) })}
        />
        <Button
          size="sm"
          icon={<Plus className="size-4" aria-hidden="true" />}
          onClick={() => openEditor(NEW)}
        >
          {t('quizAdmin.questions.add')}
        </Button>
      </div>

      {checkedIds.length > 0 && (
        <BulkActions
          itemId={itemId}
          selected={checkedIds}
          sections={sections}
          tagSuggestions={tagSuggestions}
          anyFlagged={visible.some((q) => checked.has(q.id) && q.flags.length > 0)}
          onClear={() => setChecked(new Set())}
        />
      )}

      {visible.length === 0 ? (
        <EmptyState
          icon={<FileQuestionMark className="size-6" aria-hidden="true" />}
          title={t(
            quiz.questions.length === 0
              ? 'quizAdmin.questions.empty'
              : 'quizAdmin.questions.noMatch',
          )}
          body={quiz.questions.length === 0 ? t('quizAdmin.questions.emptyBody') : undefined}
        />
      ) : (
        <>
          <div className="flex items-center justify-between gap-2 px-1">
            <Checkbox
              checked={allChecked}
              indeterminate={checkedIds.length > 0 && !allChecked}
              onChange={(on) => setChecked(on ? new Set(visible.map((q) => q.id)) : new Set())}
              label={t('quizAdmin.questions.selectAll', { count: formatCount(visible.length) })}
            />
          </div>
          <ul className="flex flex-col gap-1.5" aria-label={t('quizAdmin.questions.listLabel')}>
            {visible.slice(0, limit).map((q) => {
              const current = editorOpen && questionParam === q.id;
              return (
                <li
                  key={q.id}
                  className={cx(
                    'flex items-start gap-1 rounded-xl border bg-surface pl-2 transition-colors',
                    current ? 'border-accent' : 'border-border',
                  )}
                >
                  <Checkbox
                    checked={checked.has(q.id)}
                    onChange={(on) =>
                      setChecked((prev) => {
                        const next = new Set(prev);
                        if (on) next.add(q.id);
                        else next.delete(q.id);
                        return next;
                      })
                    }
                    label={
                      <span className="sr-only">
                        {t('quizAdmin.questions.select', { n: q.number })}
                      </span>
                    }
                    className="shrink-0 px-1"
                  />
                  <button
                    type="button"
                    onClick={() => openEditor(q.id)}
                    aria-current={current || undefined}
                    className="flex min-h-11 min-w-0 flex-1 flex-col gap-1 rounded-r-xl py-2 pr-3 text-left hover:bg-surface-2"
                  >
                    <span className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-semibold text-text">
                        {t('quizAdmin.questions.number', { n: q.number })}
                      </span>
                      <Badge>{t(questionTypeKey(q.type))}</Badge>
                      {q.flags.map((f) => (
                        <Badge
                          key={f}
                          tone={flagTone(f)}
                          icon={<Flag className="size-3" aria-hidden="true" />}
                        >
                          {flagLabelKey(f) ? t(flagLabelKey(f)!) : f}
                        </Badge>
                      ))}
                      {selected === ALL_SECTIONS && (
                        <span className="truncate text-xs text-muted">
                          {sectionTitle.get(q.section_id)}
                        </span>
                      )}
                    </span>
                    <span className="line-clamp-2 text-sm text-muted">
                      {plainPreview(q.stem_md)}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {visible.length > limit && (
            <Button
              variant="secondary"
              className="self-center"
              onClick={() => setLimit((n) => n + PAGE_SIZE)}
            >
              {t('quizAdmin.showMore', { count: formatCount(visible.length - limit) })}
            </Button>
          )}
        </>
      )}
    </div>
  );

  const editorProps = {
    itemId,
    sections,
    defaultSectionId: defaultSection,
    tagSuggestions,
    onClose: closeEditor,
    onDirtyChange: setEditorDirty,
  };
  const showPanel = isWide && editorOpen;

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
      {isDesktop ? (
        <aside className="w-full shrink-0 sm:sticky sm:top-20 sm:w-52">{sectionsPanel}</aside>
      ) : (
        <MobileSections
          sections={sections}
          selected={selected}
          onSelect={(id) => guarded({ section: id, question: null })}
          panel={sectionsPanel}
          totalCount={quiz.questions.length}
        />
      )}
      {list}
      {showPanel && (
        <ScrollArea
          as="aside"
          rootClassName="w-full shrink-0 lg:sticky lg:top-20 lg:flex lg:max-h-[calc(100vh-6rem)] lg:w-[26rem] lg:flex-col"
          className="lg:min-h-0 lg:flex-1 lg:overflow-y-auto"
        >
          <QuestionEditor key={session} {...editorProps} question={openQuestion} variant="panel" />
        </ScrollArea>
      )}
      {!isWide && (
        <QuestionEditor
          key={session}
          {...editorProps}
          question={editorOpen ? openQuestion : lastQuestion}
          variant="modal"
          open={editorOpen && active}
        />
      )}
      <ConfirmDialog
        open={pendingPatch !== null}
        onClose={() => setPendingPatch(null)}
        title={t('quizAdmin.editor.discardTitle')}
        message={t('quizAdmin.editor.discardMessage')}
        confirmLabel={t('admin.action.discard')}
        danger
        onConfirm={() => {
          if (pendingPatch) {
            setEditorDirty(false);
            update(pendingPatch);
          }
        }}
      />
    </div>
  );
}

/** Dưới 640px: chọn phần bằng Select, quản lý phần trong hộp thoại. */
function MobileSections({
  sections,
  selected,
  onSelect,
  panel,
  totalCount,
}: {
  sections: QuizData['sections'];
  selected: string;
  onSelect: (id: string) => void;
  panel: ReactNode;
  totalCount: number;
}) {
  const [open, setOpen] = useState(false);
  const options = [
    {
      value: ALL_SECTIONS,
      label: `${t('quizAdmin.section.all')} (${formatCount(totalCount)})`,
    },
    ...sections.map((s) => ({ value: s.id, label: s.title })),
  ];
  return (
    <div className="flex items-end gap-2">
      <div className="min-w-0 flex-1">
        <Select<string>
          label={t('quizAdmin.section.pick')}
          options={options}
          value={selected}
          onChange={onSelect}
        />
      </div>
      <Button variant="secondary" onClick={() => setOpen(true)}>
        {t('quizAdmin.section.manage')}
      </Button>
      <Modal open={open} onClose={() => setOpen(false)} title={t('quizAdmin.section.manage')}>
        {panel}
      </Modal>
    </div>
  );
}
