import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Code,
  Copy,
  Eye,
  EyeOff,
  FileText,
  GripVertical,
  Link2,
  ListChecks,
  ListPlus,
  Pencil,
  PencilRuler,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useCallback, useRef, useState, type DragEvent, type ReactNode } from 'react';
import { errorMessage } from '../../../api/errors';
import {
  ITEM_TYPES,
  useItemMutations,
  useSpaceItems,
  type Item,
  type ItemType,
} from '../../../api/items';
import { useSpaceRights } from '../../../api/spaces';
import {
  Badge,
  Button,
  ButtonLink,
  DESKTOP_QUERY,
  EmptyState,
  IconButton,
  LoadError,
  Modal,
  PageSkeleton,
  cx,
  useMediaQuery,
  useNotify,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import { FileItemForm } from '../files/FileItemForm';
import { CreateLessonItemForm } from '../lesson/CreateLessonItemForm';
import { CreateQuizItemForm } from '../quiz/CreateQuizItemForm';
import { QuizQuestionCount } from '../quiz/QuizQuestionCount';
import { UndoBar } from '../trash/UndoBar';
import { DuplicateDialog } from './DuplicateDialog';
import { LinkItemForm } from './LinkItemForm';
import {
  existingGroupLabels,
  itemTypeLabelKey,
  moveId,
  statusLabelKey,
  statusTone,
  toItemType,
  toStatus,
} from './spaceMeta';

/** Loại mục đã soạn được (Phase 2: link, quiz; Phase 4: lesson, pdf, html); loại khác hiện "Sắp có". */
const ENABLED_TYPES: ReadonlySet<ItemType> = new Set(['link', 'quiz', 'lesson', 'pdf', 'html']);
/** Loại mục có trang soạn riêng (nút "Soạn" thay cho form sửa). */
const EDITOR_PATH: Partial<Record<ItemType, string>> = { quiz: 'quiz', lesson: 'lesson' };

function TypeIcon({ type, className }: { type: ItemType; className?: string }) {
  const cls = cx('size-4', className);
  switch (type) {
    case 'quiz':
      return <ListChecks className={cls} aria-hidden="true" />;
    case 'lesson':
      return <BookOpen className={cls} aria-hidden="true" />;
    case 'pdf':
      return <FileText className={cls} aria-hidden="true" />;
    case 'html':
      return <Code className={cls} aria-hidden="true" />;
    case 'link':
      return <Link2 className={cls} aria-hidden="true" />;
  }
}

export function ItemsTab({ spaceId }: { spaceId: string }) {
  const notify = useNotify();
  const items = useSpaceItems(spaceId);
  const { reorder, update, remove, restore } = useItemMutations(spaceId);
  // Nút nhân bản chỉ khi Postgres cho (can_duplicate_space, 025_fork_toggle, D-55): người quản lý,
  // hoặc người cùng sửa khi không gian bật "Cho phép nhân bản". Chưa biết quyền thì ẩn.
  const canDuplicate = useSpaceRights(spaceId).data?.canDuplicate === true;
  const isDesktop = useMediaQuery(DESKTOP_QUERY, true);
  const listRef = useRef<HTMLUListElement>(null);

  const [pickerOpen, setPickerOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [linkItem, setLinkItem] = useState<Item | null>(null);
  // Đổi key mỗi lần mở form để state khởi tạo lại từ mục đang sửa.
  const [linkSession, setLinkSession] = useState(0);
  const [quizOpen, setQuizOpen] = useState(false);
  const [quizSession, setQuizSession] = useState(0);
  const [lessonOpen, setLessonOpen] = useState(false);
  const [lessonSession, setLessonSession] = useState(0);
  // Form mục PDF / HTML (thêm + sửa + thay file).
  const [fileOpen, setFileOpen] = useState(false);
  const [fileSession, setFileSession] = useState(0);
  const [fileTarget, setFileTarget] = useState<{ kind: 'pdf' | 'html'; item: Item | null }>({
    kind: 'pdf',
    item: null,
  });
  // Xoá = chuyển vào thùng rác (015_trash), không hỏi lại: thanh "Hoàn tác" hiện ngay sau đó.
  const [trashing, setTrashing] = useState<ReadonlySet<string>>(() => new Set());
  const [undo, setUndo] = useState<{ key: number; id: string; title: string } | null>(null);
  // Nhân bản (P6-05): hộp thoại gắn sau lần mở đầu, key đổi mỗi lần mở.
  const [dupItem, setDupItem] = useState<Item | null>(null);
  const [dupOpen, setDupOpen] = useState(false);
  const [dupSession, setDupSession] = useState(0);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);
  const [announce, setAnnounce] = useState('');
  // Nhiều mục có thể đang đổi trạng thái cùng lúc: mỗi dòng tự quay spinner / báo kết quả.
  const [toggling, setToggling] = useState<ReadonlySet<string>>(() => new Set());

  const list = items.data ?? [];
  const groupLabels = existingGroupLabels(list);

  const openLinkForm = (item: Item | null) => {
    setLinkItem(item);
    setLinkSession((n) => n + 1);
    setLinkOpen(true);
  };

  const openFileForm = (kind: 'pdf' | 'html', item: Item | null) => {
    setFileTarget({ kind, item });
    setFileSession((n) => n + 1);
    setFileOpen(true);
  };

  /** Trả id của mục vừa chuyển, hoặc null nếu không có gì đổi. */
  const move = (from: number, to: number): string | null => {
    // Một lần đổi thứ tự tại một thời điểm: hai request gửi đủ danh sách có thể tới server sai thứ
    // tự và ghi đè nhau.
    if (reorder.isPending) return null;
    const ids = list.map((i) => i.id);
    const next = moveId(ids, from, to);
    const moved = list[from];
    if (!moved || next.join() === ids.join()) return null;
    // Gửi đủ danh sách id: reorder_items đánh lại sort_order cho cả không gian.
    reorder.mutate(next, { onError: (err) => notify.error(errorMessage(err)) });
    setAnnounce(t('admin.items.moved', { title: moved.title, pos: to + 1, total: list.length }));
    return moved.id;
  };

  // Nút lên/xuống bị khoá ở đầu/cuối danh sách: chuyển focus sang nút kia để bàn phím không lạc.
  const moveWithButton = (index: number, dir: -1 | 1) => {
    const id = move(index, index + dir);
    if (!id) return;
    requestAnimationFrame(() => {
      const root = listRef.current;
      const same = root?.querySelector<HTMLButtonElement>(`[data-move="${id}"][data-dir="${dir}"]`);
      const other = root?.querySelector<HTMLButtonElement>(
        `[data-move="${id}"][data-dir="${-dir}"]`,
      );
      if (same && !same.disabled) same.focus();
      else other?.focus();
    });
  };

  // mutateAsync thay vì mutate(..., { onSuccess }): callback theo lần gọi của TanStack v5 chỉ chạy
  // cho lần mutate() mới nhất, bấm nhanh hai mục sẽ mất toast / spinner của mục đầu.
  const togglePublish = async (item: Item) => {
    if (toggling.has(item.id)) return;
    const next = toStatus(item.status) === 'published' ? 'draft' : 'published';
    setToggling((prev) => new Set(prev).add(item.id));
    try {
      await update.mutateAsync({ id: item.id, patch: { status: next } });
      notify.success(
        t(next === 'published' ? 'admin.items.publishedToast' : 'admin.items.draftToast', {
          title: item.title,
        }),
      );
    } catch (err) {
      notify.error(errorMessage(err));
    } finally {
      setToggling((prev) => {
        const rest = new Set(prev);
        rest.delete(item.id);
        return rest;
      });
    }
  };

  // File trên R2 giữ nguyên tới khi xoá vĩnh viễn (purge đưa đường dẫn vào hàng đợi dọn).
  const moveToTrash = async (item: Item) => {
    if (trashing.has(item.id)) return;
    setTrashing((prev) => new Set(prev).add(item.id));
    try {
      await remove.mutateAsync(item.id);
      setUndo((prev) => ({ key: (prev?.key ?? 0) + 1, id: item.id, title: item.title }));
    } catch (err) {
      notify.error(errorMessage(err));
    } finally {
      setTrashing((prev) => {
        const rest = new Set(prev);
        rest.delete(item.id);
        return rest;
      });
    }
  };

  const dismissUndo = useCallback(() => setUndo(null), []);

  const openDuplicate = (item: Item) => {
    setDupItem(item);
    setDupSession((n) => n + 1);
    setDupOpen(true);
  };

  const undoTrash = async () => {
    if (!undo || restore.isPending) return;
    try {
      await restore.mutateAsync(undo.id);
      notify.success(t('trash.undo.restored', { title: undo.title }));
      setUndo(null);
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };

  // ---- Kéo thả (desktop): HTML5 DnD gốc, đủ cho danh sách ngắn, không cần thư viện. ----
  // Ủy quyền sự kiện lên khối bọc <ul> (tìm <li data-item-id> gần nhất): kéo thả chỉ là lối phụ, lối chính
  // cho bàn phím / trình đọc màn hình là nút lên/xuống trên từng dòng.
  const rowId = (e: DragEvent<HTMLElement>) =>
    (e.target as HTMLElement).closest<HTMLElement>('[data-item-id]')?.dataset.itemId ?? null;

  const onDragStart = (e: DragEvent<HTMLDivElement>) => {
    const id = rowId(e);
    if (!id) return;
    e.dataTransfer.effectAllowed = 'move';
    e.dataTransfer.setData('text/plain', id);
    setDragId(id);
  };
  const onDragOver = (e: DragEvent<HTMLDivElement>) => {
    const id = rowId(e);
    if (!dragId || !id) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    if (overId !== id) setOverId(id);
  };
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const id = rowId(e);
    const from = list.findIndex((i) => i.id === dragId);
    const to = list.findIndex((i) => i.id === id);
    setDragId(null);
    setOverId(null);
    if (from >= 0 && to >= 0) move(from, to);
  };
  const onDragEnd = () => {
    setDragId(null);
    setOverId(null);
  };

  const addButton = (
    <Button
      onClick={() => setPickerOpen(true)}
      icon={<Plus className="size-4" aria-hidden="true" />}
    >
      {t('admin.items.add')}
    </Button>
  );

  let body: ReactNode;
  if (items.isPending) body = <PageSkeleton variant="list" />;
  else if (items.isError)
    body = (
      <LoadError
        message={errorMessage(items.error)}
        onRetry={() => void items.refetch()}
        retrying={items.isFetching}
      />
    );
  else if (list.length === 0)
    body = (
      <EmptyState
        icon={<ListPlus className="size-6" aria-hidden="true" />}
        title={t('admin.items.empty')}
        body={t('admin.items.emptyBody')}
        action={addButton}
      />
    );
  else
    body = (
      <div onDragStart={onDragStart} onDragOver={onDragOver} onDrop={onDrop} onDragEnd={onDragEnd}>
        <ul ref={listRef} className="flex flex-col gap-2" aria-label={t('admin.items.listLabel')}>
          {list.map((item, index) => {
            const type = toItemType(item.type);
            const status = toStatus(item.status);
            const published = status === 'published';
            const editable = ENABLED_TYPES.has(type);
            return (
              <li
                key={item.id}
                data-item-id={item.id}
                draggable={isDesktop}
                className={cx(
                  'flex flex-col gap-2 rounded-xl border bg-surface p-3 transition-colors sm:flex-row sm:items-center sm:gap-3',
                  overId === item.id && dragId !== item.id ? 'border-accent' : 'border-border',
                  dragId === item.id ? 'opacity-50' : null,
                )}
              >
                <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
                  <GripVertical
                    className="hidden size-4 shrink-0 cursor-grab text-muted sm:block"
                    aria-hidden="true"
                  />
                  <span
                    className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent"
                    data-tooltip={t(itemTypeLabelKey(type))}
                  >
                    <TypeIcon type={type} />
                    <span className="sr-only">{t(itemTypeLabelKey(type))}</span>
                  </span>
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <p
                      className={cx(
                        'truncate text-sm font-medium',
                        published ? 'text-text' : 'text-muted',
                      )}
                    >
                      {item.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate font-mono text-xs text-muted">{item.slug}</span>
                      <Badge tone={statusTone(status)}>{t(statusLabelKey(status))}</Badge>
                      {item.group_label && <Badge>{item.group_label}</Badge>}
                      {type === 'quiz' && (
                        <QuizQuestionCount count={item.quizzes?.question_count} />
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex flex-wrap items-center justify-end gap-1">
                  <IconButton
                    size="sm"
                    label={t('admin.items.moveUp')}
                    icon={<ArrowUp className="size-4" aria-hidden="true" />}
                    // Đang lưu thứ tự: aria-disabled thay vì disabled để nút giữ được focus bàn phím.
                    disabled={index === 0}
                    aria-disabled={reorder.isPending || undefined}
                    data-move={item.id}
                    data-dir={-1}
                    onClick={() => moveWithButton(index, -1)}
                  />
                  <IconButton
                    size="sm"
                    label={t('admin.items.moveDown')}
                    icon={<ArrowDown className="size-4" aria-hidden="true" />}
                    disabled={index === list.length - 1}
                    aria-disabled={reorder.isPending || undefined}
                    data-move={item.id}
                    data-dir={1}
                    onClick={() => moveWithButton(index, 1)}
                  />
                  <IconButton
                    size="sm"
                    label={t(published ? 'admin.items.unpublish' : 'admin.items.publish')}
                    icon={
                      published ? (
                        <EyeOff className="size-4" aria-hidden="true" />
                      ) : (
                        <Eye className="size-4" aria-hidden="true" />
                      )
                    }
                    loading={toggling.has(item.id)}
                    onClick={() => void togglePublish(item)}
                  />
                  {EDITOR_PATH[type] ? (
                    <ButtonLink
                      to={`/admin/spaces/${spaceId}/${EDITOR_PATH[type]}/${item.id}`}
                      variant="secondary"
                      size="sm"
                      icon={<PencilRuler className="size-4" aria-hidden="true" />}
                    >
                      {t('admin.items.compose')}
                      <span className="sr-only">{` “${item.title}”`}</span>
                    </ButtonLink>
                  ) : (
                    <IconButton
                      size="sm"
                      label={editable ? t('admin.items.edit') : t('admin.items.comingSoon')}
                      icon={<Pencil className="size-4" aria-hidden="true" />}
                      disabled={!editable}
                      onClick={() =>
                        type === 'pdf' || type === 'html'
                          ? openFileForm(type, item)
                          : openLinkForm(item)
                      }
                    />
                  )}
                  {canDuplicate && (
                    <IconButton
                      size="sm"
                      label={t('duplicate.item.label', { title: item.title })}
                      icon={<Copy className="size-4" aria-hidden="true" />}
                      onClick={() => openDuplicate(item)}
                    />
                  )}
                  <IconButton
                    size="sm"
                    variant="danger"
                    label={t('trash.item.moveLabel', { title: item.title })}
                    icon={<Trash2 className="size-4" aria-hidden="true" />}
                    loading={trashing.has(item.id)}
                    onClick={() => void moveToTrash(item)}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </div>
    );

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted">
          {list.length > 0 ? t('admin.items.hint') : t('admin.items.hintEmpty')}
        </p>
        <div className="flex flex-wrap gap-2">
          <ButtonLink
            to={`/admin/import?space=${spaceId}`}
            variant="secondary"
            icon={<Sparkles className="size-4" aria-hidden="true" />}
          >
            {t('import.open')}
          </ButtonLink>
          {list.length > 0 && addButton}
        </div>
      </div>

      {body}

      <p className="sr-only" aria-live="polite">
        {announce}
      </p>

      <Modal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title={t('admin.items.pickType')}
        description={t('admin.items.pickTypeHint')}
      >
        <ul className="flex flex-col gap-2">
          {ITEM_TYPES.map((type) => {
            const enabled = ENABLED_TYPES.has(type);
            return (
              <li key={type}>
                <button
                  type="button"
                  disabled={!enabled}
                  onClick={() => {
                    setPickerOpen(false);
                    if (type === 'quiz') {
                      setQuizSession((n) => n + 1);
                      setQuizOpen(true);
                    } else if (type === 'lesson') {
                      setLessonSession((n) => n + 1);
                      setLessonOpen(true);
                    } else if (type === 'pdf' || type === 'html') {
                      openFileForm(type, null);
                    } else openLinkForm(null);
                  }}
                  className="flex min-h-14 w-full items-center gap-3 rounded-xl border border-border bg-surface px-3 py-2 text-left transition-colors hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:bg-surface"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-accent-soft text-accent">
                    <TypeIcon type={type} />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-sm font-medium text-text">
                      {t(itemTypeLabelKey(type))}
                    </span>
                    <span className="text-xs text-muted">{t(typeHintKey(type))}</span>
                  </span>
                  {!enabled && <Badge>{t('admin.items.comingSoon')}</Badge>}
                </button>
              </li>
            );
          })}
        </ul>
      </Modal>

      <LinkItemForm
        key={linkSession}
        open={linkOpen}
        onClose={() => setLinkOpen(false)}
        spaceId={spaceId}
        item={linkItem}
        groupLabels={groupLabels}
      />

      {/* Chỉ gắn sau lần mở đầu: tab Mục không phải tạo mutation khi không thêm quiz. */}
      {quizSession > 0 && (
        <CreateQuizItemForm
          key={quizSession}
          open={quizOpen}
          onClose={() => setQuizOpen(false)}
          spaceId={spaceId}
          groupLabels={groupLabels}
        />
      )}

      {lessonSession > 0 && (
        <CreateLessonItemForm
          key={lessonSession}
          open={lessonOpen}
          onClose={() => setLessonOpen(false)}
          spaceId={spaceId}
          groupLabels={groupLabels}
        />
      )}

      {fileSession > 0 && (
        <FileItemForm
          key={fileSession}
          open={fileOpen}
          onClose={() => setFileOpen(false)}
          spaceId={spaceId}
          kind={fileTarget.kind}
          item={fileTarget.item}
          groupLabels={groupLabels}
        />
      )}

      {dupSession > 0 && dupItem && (
        <DuplicateDialog
          key={dupSession}
          open={dupOpen}
          onClose={() => setDupOpen(false)}
          source={{
            kind: 'item',
            spaceId,
            item: { id: dupItem.id, title: dupItem.title, slug: dupItem.slug },
          }}
        />
      )}

      {undo && (
        <UndoBar
          key={undo.key}
          message={t('trash.undo.moved', { title: undo.title })}
          onUndo={() => void undoTrash()}
          onDismiss={dismissUndo}
          undoing={restore.isPending}
        />
      )}
    </div>
  );
}

function typeHintKey(type: ItemType) {
  switch (type) {
    case 'quiz':
      return 'admin.itemType.quizHint' as const;
    case 'lesson':
      return 'admin.itemType.lessonHint' as const;
    case 'pdf':
      return 'admin.itemType.pdfHint' as const;
    case 'html':
      return 'admin.itemType.htmlHint' as const;
    case 'link':
      return 'admin.itemType.linkHint' as const;
  }
}
