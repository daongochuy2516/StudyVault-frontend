import { ExternalLink, History, Save, Sparkles, TriangleExclamationPoint } from 'lucide-react';
import {
  useCallback,
  useDeferredValue,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { useBlocker, useSearchParams } from 'react-router';
import {
  assetsUsableBy,
  findAssetBySha256,
  useAssetMutations,
  useSpaceAssets,
} from '../../../api/assets';
import { sha256Hex } from '../../../api/content';
import { errorMessage } from '../../../api/errors';
import { useItemMutations, type Item } from '../../../api/items';
import { isEditConflict, useSaveLesson, type Lesson } from '../../../api/lessons';
import { useAdminSpace } from '../../../api/spaces';
import {
  Badge,
  Button,
  ButtonLink,
  ConfirmDialog,
  Modal,
  cx,
  useMediaQuery,
  useNotify,
} from '../../../components/ui';
import {
  collectSvlfWarnings,
  computeToc,
  listHeadings,
  readingMinutes,
} from '../../../formats/svlf';
import { t } from '../../../i18n/t';
import { formatCount, formatTime } from '../../../lib/format';
import { headingId } from '../../../lib/slug';
import { browserStorage } from '../../quiz/engine';
import { statusLabelKey, statusTone, toStatus } from '../spaces/spaceMeta';
import { applyTextEdit, BodyEditor } from './BodyEditor';
import { applyEdit, insertImage, lineEnd, offsetOfLine, removeSnippet } from './editorTransforms';
import { FrontMatterFields } from './FrontMatterFields';
import { prepareAsset } from './imageUpload';
import {
  changedFields,
  clearLessonDraft,
  fieldsFromLesson,
  hasErrors,
  isDirty,
  loadLessonDraft,
  restorableDraft,
  saveLessonDraft,
  validateFields,
  wordCount,
  type LessonFields,
} from './lessonDraft';
import { LessonPreview } from './LessonPreview';
import { previewScrollFor, topLineOf, type ScrollAnchor } from './scrollSync';
import { SvlfIssueList } from './SvlfIssueList';

/** Từ bề rộng này trở lên: soạn | xem trước cạnh nhau; nhỏ hơn: hai tab trên URL (?view=preview). */
export const SPLIT_QUERY = '(min-width: 64rem)';
const AUTOSAVE_MS = 800;

function countLines(text: string): number {
  let n = 1;
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) n++;
  return n;
}

export interface LessonEditorProps {
  item: Item;
  /** Bản đọc lúc mở trình soạn: chỉ dùng để dựng bản nháp ban đầu. */
  lesson: Lesson;
  spaceId: string;
  /** updated_at mới nhất trong cache (đổi khi trang đọc lại bài, vd. sau khi người khác lưu). */
  latestUpdatedAt: string;
  /** Đọc lại bài trên server (lấy mốc mới khi ghi đè). */
  refetchLesson: () => Promise<Lesson | undefined>;
  /** Bỏ thay đổi, dựng lại trình soạn từ bản mới nhất. */
  onReload: () => Promise<void>;
  /** Đưa con trỏ vào ô thân bài khi dựng (dựng lại sau "Tải bản mới nhất"). */
  focusOnMount?: boolean;
}

/** Trình soạn bài học (P4-04 … P4-07): front matter, thân bài, xem trước, lưu có khoá lạc quan. */
export function LessonEditor({
  item,
  lesson,
  spaceId,
  latestUpdatedAt,
  refetchLesson,
  onReload,
  focusOnMount = false,
}: LessonEditorProps) {
  const notify = useNotify();
  const storage = useMemo(() => browserStorage(), []);
  const split = useMediaQuery(SPLIT_QUERY, true);
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'preview' ? 'preview' : 'write';
  const space = useAdminSpace(spaceId);
  const { update } = useItemMutations(spaceId);
  const save = useSaveLesson(item.id);
  const assets = useSpaceAssets(spaceId);
  const { upload } = useAssetMutations(spaceId);

  // Bản nháp dựng một lần theo mục (trang đổi key khi tải lại): cache get_lesson đọc lại (sau khi
  // upload ảnh…) không được đè chữ đang soạn.
  const [offer, setOffer] = useState(() =>
    restorableDraft(loadLessonDraft(storage, item.id), lesson),
  );
  const [saved, setSaved] = useState<LessonFields>(() => fieldsFromLesson(lesson));
  const [fields, setFields] = useState<LessonFields>(saved);
  const [base, setBase] = useState(lesson.updated_at);
  const [showErrors, setShowErrors] = useState(false);
  const [conflictOpen, setConflictOpen] = useState(false);
  const [resolving, setResolving] = useState<'reload' | 'overwrite' | null>(null);
  const [draftFailed, setDraftFailed] = useState(false);
  const [savedAt, setSavedAt] = useState<Date | null>(null);
  const [uploading, setUploading] = useState<readonly string[]>([]);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const previewRef = useRef<HTMLDivElement>(null);
  const fieldsRef = useRef(fields);
  const pendingNames = useRef(new Set<string>());
  const discarding = useRef(false);
  const leaving = useRef(false);
  const syncFrame = useRef(0);

  useLayoutEffect(() => {
    fieldsRef.current = fields;
  }, [fields]);

  // Banner bản nháp / hộp xung đột biến mất thì focus rơi về <body>: đưa về ô thân bài.
  const focusBody = useCallback(() => {
    requestAnimationFrame(() => textareaRef.current?.focus({ preventScroll: true }));
  }, []);
  useEffect(() => {
    if (focusOnMount) focusBody();
  }, [focusOnMount, focusBody]);

  const dirty = isDirty(saved, fields);
  const errors = validateFields(fields);
  const status = toStatus(item.status);
  const published = status === 'published';

  const deferredBody = useDeferredValue(fields.body);
  // Chỉ ảnh dùng chung + ảnh của bài này (không mượn ảnh riêng của bài khác: xem assetsUsableBy).
  const usableAssets = useMemo(() => assetsUsableBy(assets.data, item.id), [assets.data, item.id]);
  const assetNames = useMemo(() => usableAssets?.map((a) => a.name), [usableAssets]);
  const warnings = useMemo(
    () => collectSvlfWarnings(deferredBody, { assets: assetNames }),
    [deferredBody, assetNames],
  );
  const headings = useMemo(() => listHeadings(deferredBody), [deferredBody]);
  const totalLines = useMemo(() => countLines(deferredBody), [deferredBody]);
  const stats = useMemo(
    () => ({
      words: wordCount(deferredBody),
      minutes: readingMinutes(deferredBody),
      toc: computeToc(deferredBody).length,
    }),
    [deferredBody],
  );

  // ---- Bản nháp trên máy (localStorage) ----
  useEffect(() => {
    // Chưa trả lời "khôi phục bản nháp?" thì không ghi đè bản nháp cũ.
    if (offer) return;
    const h = window.setTimeout(() => {
      if (discarding.current) return;
      if (dirty) {
        setDraftFailed(
          !saveLessonDraft(storage, {
            version: 1,
            itemId: item.id,
            baseUpdatedAt: base,
            savedAt: Date.now(),
            fields,
          }),
        );
      } else {
        clearLessonDraft(storage, item.id);
        setDraftFailed(false);
      }
    }, AUTOSAVE_MS);
    return () => window.clearTimeout(h);
  }, [offer, dirty, fields, base, storage, item.id]);

  // Tải lại / đóng tab trong lúc bộ hẹn giờ tự lưu chưa chạy: ghi bản nháp ngay (đồng bộ).
  const unloadState = useRef({ saved, offer, base });
  useLayoutEffect(() => {
    unloadState.current = { saved, offer, base };
  });
  useEffect(() => {
    const flush = () => {
      const st = unloadState.current;
      if (st.offer || discarding.current || !isDirty(st.saved, fieldsRef.current)) return;
      saveLessonDraft(storage, {
        version: 1,
        itemId: item.id,
        baseUpdatedAt: st.base,
        savedAt: Date.now(),
        fields: fieldsRef.current,
      });
    };
    window.addEventListener('pagehide', flush);
    window.addEventListener('beforeunload', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      window.removeEventListener('beforeunload', flush);
    };
  }, [storage, item.id]);

  // ---- Chặn rời trang khi chưa lưu ----
  useEffect(() => {
    if (!dirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [dirty]);
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && currentLocation.pathname !== nextLocation.pathname,
  );

  const setPatch = useCallback((patch: Partial<LessonFields>) => {
    fieldsRef.current = { ...fieldsRef.current, ...patch };
    setFields((f) => ({ ...f, ...patch }));
  }, []);
  const setBody = useCallback((body: string) => setPatch({ body }), [setPatch]);

  // ---- Lưu ----
  // `reference`: bản server để so khác biệt (ghi đè sau xung đột: so với bản mới nhất, để server
  // khớp đúng những gì đang thấy trong trình soạn, kể cả trường người khác vừa đổi).
  const runSave = async (baseOverride?: string, reference: LessonFields = saved) => {
    if (save.isPending) return;
    setShowErrors(true);
    if (hasErrors(errors)) {
      notify.error(t('lessonAdmin.error.fix'));
      return;
    }
    const snapshot = fields;
    const input = changedFields(reference, snapshot);
    if (Object.keys(input).length === 0) {
      // Ghi đè mà bản mới nhất đã trùng với trình soạn: chỉ cần nhận mốc mới.
      if (baseOverride !== undefined) {
        setSaved(reference);
        setBase(baseOverride);
        setConflictOpen(false);
      }
      return;
    }
    try {
      const r = await save.mutateAsync({ ...input, baseUpdatedAt: baseOverride ?? base });
      const next: LessonFields = {
        ...snapshot,
        title: snapshot.title.trim(),
        summary: snapshot.summary.trim(),
        tags: r.tags,
      };
      setSaved(next);
      // Chưa gõ thêm gì từ lúc bấm Lưu: lấy luôn bản đã chuẩn hoá (thẻ server đã bỏ trùng…).
      setFields((cur) => (cur === snapshot ? next : cur));
      setBase(r.updated_at);
      setSavedAt(new Date());
      setConflictOpen(false);
      notify.success(t('lessonAdmin.saved'));
    } catch (err) {
      if (isEditConflict(err)) setConflictOpen(true);
      else notify.error(errorMessage(err));
    }
  };
  const runSaveRef = useRef(runSave);
  useLayoutEffect(() => {
    runSaveRef.current = runSave;
  });

  // Ctrl S ở bất cứ ô nào của trang.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void runSaveRef.current();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const overwrite = async () => {
    setResolving('overwrite');
    try {
      const fresh = await refetchLesson();
      if (!fresh) throw new Error('refetch_failed');
      await runSave(fresh.updated_at, fieldsFromLesson(fresh));
    } catch (err) {
      notify.error(errorMessage(err));
    } finally {
      setResolving(null);
    }
  };

  const reload = async () => {
    setResolving('reload');
    discarding.current = true;
    clearLessonDraft(storage, item.id);
    try {
      await onReload();
    } catch (err) {
      discarding.current = false;
      setResolving(null);
      notify.error(errorMessage(err));
    }
  };

  // ---- Ảnh: dán / thả / chọn ----
  const insertFiles = async (files: readonly File[]) => {
    for (const file of files) {
      const taken = [...(assets.data ?? []).map((a) => a.name), ...pendingNames.current];
      let prepared;
      try {
        prepared = await prepareAsset(file, { taken });
      } catch (err) {
        notify.error(
          t('lessonAdmin.image.failed', {
            name: file.name || t('lessonAdmin.image.pasted'),
            reason: errorMessage(err),
          }),
        );
        continue;
      }
      const sha = await sha256Hex(prepared.blob);
      // Ảnh trùng nội dung đã có trong không gian: dùng lại, không upload lần nữa.
      const existing = findAssetBySha256(usableAssets, sha);
      const name = existing?.name ?? prepared.name;
      const ta = textareaRef.current;
      const value = fieldsRef.current.body;
      const sel = ta
        ? { start: ta.selectionStart, end: ta.selectionEnd }
        : { start: value.length, end: value.length };
      const edit = insertImage(value, sel, name);
      applyTextEdit(ta, value, edit, setBody);
      if (existing) {
        notify.success(t('lessonAdmin.image.reused', { name }));
        continue;
      }
      pendingNames.current.add(name);
      setUploading([...pendingNames.current]);
      upload
        .mutateAsync({ itemId: item.id, file: prepared.blob, name, sha256: sha })
        .then(() => notify.success(t('lessonAdmin.image.uploaded', { name })))
        .catch((err: unknown) => {
          // Upload lỗi: gỡ tham chiếu vừa chèn để bài không gọi ảnh không tồn tại.
          const current = fieldsRef.current.body;
          const rm = removeSnippet(current, edit.insert);
          if (rm) setBody(applyEdit(current, rm));
          notify.error(t('lessonAdmin.image.failed', { name, reason: errorMessage(err) }));
        })
        .finally(() => {
          pendingNames.current.delete(name);
          setUploading([...pendingNames.current]);
        });
    }
  };

  // ---- Nhảy tới dòng (bấm cảnh báo), cuộn đồng bộ ----
  const setView = (next: 'write' | 'preview') => {
    setParams(
      (prev) => {
        const out = new URLSearchParams(prev);
        if (next === 'write') out.delete('view');
        else out.set('view', next);
        return out;
      },
      { replace: true },
    );
  };

  const jumpToLine = (line: number) => {
    if (!split && view === 'preview') setView('write');
    requestAnimationFrame(() => {
      const ta = textareaRef.current;
      if (!ta) return;
      const body = fieldsRef.current.body;
      const offset = offsetOfLine(body, line - 1);
      ta.focus();
      ta.setSelectionRange(offset, lineEnd(body, offset));
      const total = countLines(body);
      ta.scrollTop = Math.max(0, ((line - 1) / total) * ta.scrollHeight - ta.clientHeight / 3);
    });
  };

  const onEditorScroll = () => {
    if (!split) return;
    cancelAnimationFrame(syncFrame.current);
    syncFrame.current = requestAnimationFrame(() => {
      const ta = textareaRef.current;
      const pv = previewRef.current;
      if (!ta || !pv) return;
      const maxScroll = pv.scrollHeight - pv.clientHeight;
      if (maxScroll <= 0) return;
      if (ta.scrollTop + ta.clientHeight >= ta.scrollHeight - 2) {
        pv.scrollTop = maxScroll;
        return;
      }
      const line = topLineOf(ta.scrollTop, ta.scrollHeight, totalLines);
      const top = pv.getBoundingClientRect().top;
      const anchors: ScrollAnchor[] = [];
      for (const h of headings) {
        const el = document.getElementById(headingId(h.slug));
        if (!el || !pv.contains(el)) continue;
        anchors.push({ line: h.index, top: el.getBoundingClientRect().top - top + pv.scrollTop });
      }
      pv.scrollTop = previewScrollFor(line, totalLines, anchors, pv.scrollHeight, maxScroll);
    });
  };
  useEffect(() => () => cancelAnimationFrame(syncFrame.current), []);

  const togglePublish = () => {
    const next = published ? 'draft' : 'published';
    update.mutate(
      { id: item.id, patch: { status: next } },
      {
        onSuccess: () =>
          notify.success(
            t(next === 'published' ? 'admin.items.publishedToast' : 'admin.items.draftToast', {
              title: item.title,
            }),
          ),
        onError: (err) => notify.error(errorMessage(err)),
      },
    );
  };

  const remoteChanged = !offer && !save.isPending && latestUpdatedAt !== base;
  const viewHref = space.data ? `/s/${space.data.slug}/${item.slug}` : null;

  let statusText: string;
  if (save.isPending) statusText = t('lessonAdmin.status.saving');
  else if (dirty)
    statusText = t(
      draftFailed ? 'lessonAdmin.status.unsavedNoDraft' : 'lessonAdmin.status.unsaved',
    );
  else if (savedAt) statusText = t('lessonAdmin.status.savedAt', { time: formatTime(savedAt) });
  else statusText = t('lessonAdmin.status.saved');

  const preview = (
    <LessonPreview
      title={fields.title}
      summary={fields.summary}
      body={deferredBody}
      layout={fields.layout}
      assets={usableAssets}
      loading={assets.isPending || uploading.length > 0}
      scrollRef={previewRef}
      className={split ? 'h-full' : 'min-h-[60vh]'}
    />
  );

  return (
    <>
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="min-w-0 break-words text-lg font-semibold text-text sm:text-xl">
              {saved.title}
            </h2>
            <Badge tone={statusTone(status)}>{t(statusLabelKey(status))}</Badge>
          </div>
          <p className="truncate font-mono text-xs text-muted">{viewHref ?? item.slug}</p>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          <ButtonLink
            to={`/admin/import?item=${item.id}`}
            variant="secondary"
            className="flex-1 sm:flex-none"
            icon={<Sparkles className="size-4" aria-hidden="true" />}
          >
            {t('import.open')}
          </ButtonLink>
          {viewHref && (
            <ButtonLink
              to={viewHref}
              target="_blank"
              rel="noopener"
              variant="secondary"
              className="flex-1 sm:flex-none"
              icon={<ExternalLink className="size-4" aria-hidden="true" />}
            >
              {t('admin.editor.view')}
              <span className="sr-only">{t('content.opensInNewTab')}</span>
            </ButtonLink>
          )}
          <Button
            variant="secondary"
            className="flex-1 sm:flex-none"
            loading={update.isPending}
            onClick={togglePublish}
          >
            {t(published ? 'admin.items.unpublish' : 'admin.items.publish')}
          </Button>
        </div>
      </header>

      {offer && (
        <div
          className="flex flex-col gap-3 rounded-xl border border-accent bg-accent-soft p-3 sm:flex-row sm:items-center"
          role="status"
        >
          <History className="hidden size-5 shrink-0 text-accent sm:block" aria-hidden="true" />
          <div className="flex min-w-0 flex-1 flex-col gap-1 text-sm text-text">
            <p className="font-medium">
              {t('lessonAdmin.draft.found', { time: formatTime(new Date(offer.savedAt)) })}
            </p>
            {offer.baseUpdatedAt !== lesson.updated_at && (
              <p className="text-muted">{t('lessonAdmin.draft.older')}</p>
            )}
          </div>
          <div className="flex shrink-0 gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                clearLessonDraft(storage, item.id);
                setOffer(null);
                focusBody();
              }}
            >
              {t('lessonAdmin.draft.discard')}
            </Button>
            <Button
              onClick={() => {
                setPatch(offer.fields);
                setBase(offer.baseUpdatedAt);
                setOffer(null);
                focusBody();
              }}
            >
              {t('lessonAdmin.draft.restore')}
            </Button>
          </div>
        </div>
      )}

      {remoteChanged && (
        <div
          className="flex flex-col gap-2 rounded-xl border border-warning p-3 text-sm sm:flex-row sm:items-center"
          role="status"
        >
          <TriangleExclamationPoint className="size-4 shrink-0 text-warning" aria-hidden="true" />
          <p className="min-w-0 flex-1 text-text">{t('lessonAdmin.remoteChanged')}</p>
          <Button variant="secondary" size="sm" onClick={() => setConflictOpen(true)}>
            {t('lessonAdmin.remoteChangedAction')}
          </Button>
        </div>
      )}

      <section aria-labelledby="lesson-info-title" className="flex flex-col gap-3">
        <h3 id="lesson-info-title" className="text-base font-semibold text-text">
          {t('lessonAdmin.info')}
        </h3>
        <FrontMatterFields
          fields={fields}
          onChange={setPatch}
          errors={errors}
          showErrors={showErrors}
          disabled={offer !== null}
        />
      </section>

      <section aria-labelledby="lesson-body-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="lesson-body-title" className="text-base font-semibold text-text">
            {t('lessonAdmin.content')}
          </h3>
          <p className="text-xs text-muted">
            {t('lessonAdmin.stats', {
              words: formatCount(stats.words),
              minutes: formatCount(stats.minutes),
              toc: formatCount(stats.toc),
            })}
          </p>
        </div>

        {!split && (
          <div
            role="tablist"
            aria-label={t('lessonAdmin.viewTabs')}
            className="flex gap-1 border-b border-border"
          >
            {(['write', 'preview'] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                id={`lesson-tab-${v}`}
                aria-selected={view === v}
                aria-controls={`lesson-panel-${v}`}
                tabIndex={view === v ? 0 : -1}
                onClick={() => setView(v)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                    e.preventDefault();
                    const next = v === 'write' ? 'preview' : 'write';
                    setView(next);
                    document.getElementById(`lesson-tab-${next}`)?.focus();
                  }
                }}
                className={cx(
                  '-mb-px inline-flex h-11 flex-1 items-center justify-center border-b-2 px-3 text-sm font-medium transition-colors',
                  view === v
                    ? 'border-accent text-text'
                    : 'border-transparent text-muted hover:text-text',
                )}
              >
                {t(v === 'write' ? 'lessonAdmin.view.write' : 'lessonAdmin.view.preview')}
              </button>
            ))}
          </div>
        )}

        <div
          className={cx(
            split ? 'grid h-[calc(100dvh-10rem)] min-h-[32rem] grid-cols-2 gap-4' : 'flex flex-col',
          )}
        >
          <div
            id="lesson-panel-write"
            role={split ? undefined : 'tabpanel'}
            aria-labelledby={split ? undefined : 'lesson-tab-write'}
            hidden={!split && view !== 'write'}
            className="flex min-h-0 flex-col"
          >
            <BodyEditor
              value={fields.body}
              onChange={setBody}
              textareaRef={textareaRef}
              onScroll={onEditorScroll}
              onFiles={(files) => void insertFiles(files)}
              uploading={uploading}
              disabled={offer !== null}
              error={showErrors && errors.body ? t(errors.body) : null}
              className="flex-1"
            />
          </div>
          {(split || view === 'preview') && (
            <div
              id="lesson-panel-preview"
              role={split ? 'region' : 'tabpanel'}
              aria-label={split ? t('lessonAdmin.view.preview') : undefined}
              aria-labelledby={split ? undefined : 'lesson-tab-preview'}
              className="min-h-0"
            >
              {preview}
            </div>
          )}
        </div>

        {warnings.length > 0 && (
          <details
            className="rounded-xl border border-border bg-surface"
            open={warnings.length <= 5}
          >
            <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-3 text-sm font-medium text-text">
              <TriangleExclamationPoint className="size-4 text-warning" aria-hidden="true" />
              {t('lessonAdmin.warnings', { count: formatCount(warnings.length) })}
            </summary>
            <div className="border-t border-border p-2">
              <p className="px-2 pb-1 text-xs text-muted">{t('lessonAdmin.warningsHint')}</p>
              <SvlfIssueList issues={warnings} tone="warning" onJump={jumpToLine} />
            </div>
          </details>
        )}
      </section>

      {/* Thanh lưu dính đáy: luôn thấy nút Lưu khi soạn bài dài. */}
      <div className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-10 flex flex-col gap-2 rounded-xl border border-border bg-surface p-3 shadow-sm sm:bottom-4 sm:flex-row sm:items-center sm:justify-between">
        <p className={cx('text-sm', dirty ? 'text-warning' : 'text-muted')} role="status">
          {statusText}
        </p>
        <Button
          icon={<Save className="size-4" aria-hidden="true" />}
          loading={save.isPending}
          disabled={!dirty}
          data-tooltip={t('lessonAdmin.saveShortcut')}
          onClick={() => void runSave()}
        >
          {t('lessonAdmin.save')}
        </Button>
      </div>

      <Modal
        open={conflictOpen}
        onClose={() => setConflictOpen(false)}
        dismissible={resolving === null}
        title={t('lessonAdmin.conflict.title')}
        description={t('lessonAdmin.conflict.body')}
        footer={
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button
              variant="secondary"
              onClick={() => setConflictOpen(false)}
              disabled={resolving !== null}
            >
              {t('admin.action.cancel')}
            </Button>
            <Button
              variant="secondary"
              loading={resolving === 'reload'}
              disabled={resolving !== null}
              onClick={() => void reload()}
            >
              {t('lessonAdmin.conflict.reload')}
            </Button>
            <Button
              loading={resolving === 'overwrite'}
              disabled={resolving !== null || hasErrors(errors)}
              onClick={() => void overwrite()}
            >
              {t('lessonAdmin.conflict.overwrite')}
            </Button>
          </div>
        }
      >
        <p className="text-sm text-muted">{t('lessonAdmin.conflict.hint')}</p>
      </Modal>

      <ConfirmDialog
        open={blocker.state === 'blocked'}
        onClose={() => {
          if (!leaving.current) blocker.reset?.();
          leaving.current = false;
        }}
        title={t('lessonAdmin.leave.title')}
        message={t('lessonAdmin.leave.body')}
        confirmLabel={t('lessonAdmin.leave.confirm')}
        cancelLabel={t('lessonAdmin.leave.stay')}
        danger
        onConfirm={() => {
          leaving.current = true;
          blocker.proceed?.();
        }}
      />
    </>
  );
}
