import { ArrowLeft, ArrowRight, CircleHelp, Trash2, TriangleExclamationPoint } from 'lucide-react';
import {
  lazy,
  startTransition,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Link, useSearchParams } from 'react-router';
import {
  getTemplate,
  overridesById,
  resolveOptions,
  usesOverride,
  withOverride,
  type OptionValue,
} from '../../../ai';
import { assetsUsableBy, useSpaceAssets } from '../../../api/assets';
import { useItem } from '../../../api/items';
import type { ImportRunSource } from '../../../api/imports';
import { usePromptOverrides } from '../../../api/prompts';
import { useQuiz } from '../../../api/quizzes';
import { Button, ConfirmDialog, PageSkeleton, useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import type { ImportQuestion } from '../../quiz/types';
import { PageHeader } from '../people/PageHeader';
import { analyzeBatches } from './analyze';
import { CheckStep, type QuizAssetsCheck } from './CheckStep';
import { duplicateNumberCount } from './editing';
import { analyzeLessonBatches, detectFormat, type WizardFormat } from './lessonAnalyze';
import { LessonCheckStep } from './LessonCheckStep';
import { LessonPasteStep } from './LessonPasteStep';
import { LessonSaveStep } from './LessonSaveStep';
import { payloadAssetRefs, usePendingAssets, type PendingAssets } from './MissingAssetsPanel';
import {
  MAX_BATCHES,
  MAX_BATCH_CHARS,
  addBatch,
  draftKey,
  removeBatch,
  resetOptions,
  scopeFromParams,
  selectTemplate,
  setMode,
  setOption,
  setOverrides,
  setTarget,
  type DraftScope,
  type WizardTarget,
} from './draft';
import { OptionsStep } from './OptionsStep';
import { PasteStep } from './PasteStep';
import { useTemplateParam } from '../onboarding/useTemplateParam';
import { PromptStep } from './PromptStep';
import type { WizardMode } from './saveModes';
import { SavedPanel, type SavedResult } from './SavedPanel';
import { SaveStep } from './SaveStep';
import { STEP_LABELS, StepBar } from './StepBar';
import {
  WIZARD_STEPS,
  nextStep,
  parseStep,
  prevStep,
  resolveStep,
  stepBlocker,
  type StepState,
  type WizardStep,
} from './steps';
import { TemplateStep } from './TemplateStep';
import { useWizardDraft } from './useWizardDraft';

// Trình làm quiz / trình đọc bài học chỉ cần ở bước Xem trước: tải lười.
const PreviewStep = lazy(() => import('./PreviewStep').then((m) => ({ default: m.PreviewStep })));
const LessonPreviewStep = lazy(() =>
  import('./LessonPreviewStep').then((m) => ({ default: m.LessonPreviewStep })),
);

/** Tham số URL riêng của từng bước; rời bước thì bỏ. Bước Xem trước dùng tham số của trình làm quiz. */
const STEP_PARAMS: Partial<Record<WizardStep, readonly string[]>> = {
  check: ['problems'],
  preview: ['view', 'filter', 'display', 'q'],
};
const ALL_STEP_PARAMS = ['problems', 'view', 'filter', 'display', 'q'];

/** Wizard "Nhập bằng AI": /admin/import[?item=|?space=][&step=] (08 §2, P3-10). */
export default function ImportWizardPage() {
  const [params] = useSearchParams();
  const scope = scopeFromParams(params);
  // Đổi phạm vi (mở từ quiz khác) thì khởi tạo lại bản nháp của phạm vi đó.
  return <Wizard key={draftKey(scope)} scope={scope} />;
}

function Wizard({ scope }: { scope: DraftScope }) {
  const notify = useNotify();
  const [params, setParams] = useSearchParams();
  const { draft, update, clear, discardStored, saveFailed } = useWizardDraft(scope);
  // Mở từ trang /admin/agent (D-54): ?template= chọn sẵn mẫu (bản nháp cũ còn lô của mẫu khác: chỉ báo).
  useTemplateParam(draft, (id) => update((d) => selectTemplate(d, id)));
  const [clearOpen, setClearOpen] = useState(false);
  // Lưu xong: giữ ở đây (không ở bước Lưu) để ẩn thanh bước / Quay lại, khỏi lưu trùng cùng lô.
  const [saved, setSaved] = useState<SavedResult | null>(null);
  // Chữ trong ô dán chưa bấm "Thêm lô": giữ ở đây để rời bước Dán không mất, đi tiếp thì tự thêm lô.
  const [pasteText, setPasteText] = useState('');
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Bản mẫu admin sửa (P6-08): đọc lỗi / chưa có thì dùng mẫu trong code.
  const overrides = usePromptOverrides().data;
  const baseTemplate = draft.templateId ? getTemplate(draft.templateId) : undefined;
  const template = useMemo(
    () => baseTemplate && withOverride(baseTemplate, overridesById(overrides).get(baseTemplate.id)),
    [baseTemplate, overrides],
  );
  const options = useMemo(
    () => (template ? resolveOptions(template.options, draft.options) : {}),
    [template, draft.options],
  );
  const prompt = useMemo(() => (template ? template.render(options) : ''), [template, options]);

  // Quiz đích có sẵn: đọc mục (để biết không gian, đường dẫn) và câu đã có (so trùng).
  const target = draft.target;
  const targetItemId = target.kind === 'existing' ? target.itemId : null;
  const targetItem = useItem(targetItemId ?? '', { enabled: Boolean(targetItemId) });
  // Quiz (SVQF) hay bài học (SVLF, P4-21): theo mẫu đã chọn; chưa chọn mẫu thì theo mục đích (mở từ
  // trình soạn bài học) hoặc đoán từ chữ đã dán.
  // Mẫu SVAF / PDF (batch E) có luồng riêng (trang nhập đề PDF), không phải định dạng của wizard:
  // lỡ chọn thì đoán định dạng như khi chưa chọn mẫu.
  const templateFormat =
    template?.output === 'svqf' || template?.output === 'svlf' ? template.output : undefined;
  const format: WizardFormat =
    templateFormat ??
    (targetItem.data?.type === 'lesson'
      ? 'svlf'
      : detectFormat(draft.batches[0]?.text ?? pasteText));
  const isLesson = format === 'svlf';
  const targetQuiz = useQuiz(isLesson ? undefined : (targetItemId ?? undefined));
  const existingStems = useMemo(
    () => targetQuiz.data?.questions.map((q) => q.stem_md),
    [targetQuiz.data],
  );

  // Mở từ trang soạn quiz / bài học (?item=): điền không gian của mục khi đọc xong.
  const itemSpace =
    targetItem.data?.type === 'quiz' || targetItem.data?.type === 'lesson'
      ? targetItem.data.space_id
      : null;
  useEffect(() => {
    if (itemSpace && target.kind === 'existing' && !target.spaceId) {
      update((d) => setTarget(d, { spaceId: itemSpace }));
    }
  }, [itemSpace, target.kind, target.spaceId, update]);

  // Ảnh `asset:` so với asset của không gian đích (bài học: danh sách ảnh còn thiếu, tải ngay; quiz,
  // batch E: W_MISSING_ASSET + chọn tệp, tải lên khi lưu).
  const spaceAssets = useSpaceAssets(target.spaceId ?? undefined);
  // Chỉ ảnh dùng chung + ảnh của mục đích (ảnh riêng của mục khác không tính là có sẵn).
  const usableAssets = useMemo(
    () => assetsUsableBy(spaceAssets.data, targetItemId),
    [spaceAssets.data, targetItemId],
  );
  const assetNames = useMemo(() => usableAssets?.map((a) => a.name), [usableAssets]);
  const takenAssetNames = useMemo(
    () => new Set(spaceAssets.data?.map((a) => a.name)),
    [spaceAssets.data],
  );
  // Quiz: tệp đã chọn cho ảnh còn thiếu (chỉ trong bộ nhớ của tab, không vào bản nháp localStorage).
  const pendingAssets = usePendingAssets();
  // Danh sách tên có thể dùng được = ảnh có sẵn + ảnh chờ tải; chỉ khi đã đọc xong asset (chưa chọn
  // không gian thì bỏ qua W_MISSING_ASSET).
  const quizAssetNames = useMemo(
    () => (assetNames ? [...assetNames, ...pendingAssets.pending.keys()] : undefined),
    [assetNames, pendingAssets.pending],
  );

  // Quiz đích kín (không cho luyện tập): lời giải gọi ảnh dùng chung → W_SHARED_EXPLANATION_ASSET
  // (D-52) ngay trên dòng câu, có trong prompt sửa lỗi. Ảnh chờ tải luôn thành ảnh riêng của quiz.
  const secretTarget = targetQuiz.data
    ? !targetQuiz.data.settings.modes.includes('practice')
    : false;
  const sharedAssetNames = useMemo(
    () => usableAssets?.filter((a) => a.item_id === null).map((a) => a.name),
    [usableAssets],
  );

  const analysis = useMemo(
    () =>
      isLesson
        ? analyzeBatches([], [])
        : analyzeBatches(draft.batches, draft.overrides, {
            existingStems,
            ...(quizAssetNames ? { assets: quizAssetNames } : {}),
            ...(secretTarget && sharedAssetNames
              ? { secretQuiz: true, sharedAssets: sharedAssetNames }
              : {}),
          }),
    [
      isLesson,
      draft.batches,
      draft.overrides,
      existingStems,
      quizAssetNames,
      secretTarget,
      sharedAssetNames,
    ],
  );
  // Tệp chờ của tên quiz không còn gọi tới (dán lại, sửa câu) thì không tải lên.
  const quizRefs = useMemo(() => payloadAssetRefs(analysis.payload), [analysis.payload]);
  const relevantPending = useMemo<PendingAssets>(() => {
    const refs = new Set(quizRefs);
    return new Map([...pendingAssets.pending].filter(([name]) => refs.has(name)));
  }, [quizRefs, pendingAssets.pending]);
  const removePending = pendingAssets.remove;
  const quizAssets: QuizAssetsCheck = {
    hasSpace: Boolean(target.spaceId),
    loading: Boolean(target.spaceId) && spaceAssets.isPending,
    usable: usableAssets,
    takenNames: takenAssetNames,
    pending: relevantPending,
    onPick: pendingAssets.put,
    onRemove: (name) => removePending([name]),
  };
  const lessonAnalysis = useMemo(
    () =>
      isLesson
        ? analyzeLessonBatches(draft.batches, assetNames ? { assets: assetNames } : {})
        : null,
    [isLesson, draft.batches, assetNames],
  );

  const pendingPaste =
    pasteText.trim() !== '' &&
    pasteText.length <= MAX_BATCH_CHARS &&
    draft.batches.length < MAX_BATCHES;
  const stepState: StepState = lessonAnalysis
    ? {
        hasTemplate: Boolean(template),
        batchCount: draft.batches.length,
        questionCount: lessonAnalysis.text.trim() === '' ? 0 : 1,
        errorCount: lessonAnalysis.errors.length,
        duplicateCount: 0,
        pendingPaste,
        format: 'svlf',
      }
    : {
        hasTemplate: Boolean(template),
        batchCount: draft.batches.length,
        questionCount: analysis.questionCount,
        errorCount: analysis.errors.length,
        duplicateCount: duplicateNumberCount(analysis),
        pendingPaste,
      };
  const blockers = Object.fromEntries(
    WIZARD_STEPS.map((s) => [s, stepBlocker(s, stepState)]),
  ) as Record<WizardStep, TranslationKey | null>;
  const rawStep = params.get('step');
  const step = resolveStep(parseStep(rawStep), stepState);

  const goTo = useCallback(
    (next: WizardStep, opts: { replace?: boolean } = {}) => {
      setParams(
        (prev) => {
          const out = new URLSearchParams(prev);
          if (next === 'template') out.delete('step');
          else out.set('step', next);
          for (const key of ALL_STEP_PARAMS) {
            if (!STEP_PARAMS[next]?.includes(key)) out.delete(key);
          }
          return out;
        },
        { replace: opts.replace },
      );
    },
    [setParams],
  );

  // URL trỏ vào bước chưa vào được (link cũ, vừa xoá lô…): sửa URL cho khớp bước đang hiện.
  useEffect(() => {
    if (rawStep !== null && rawStep !== step) goTo(step, { replace: true });
  }, [rawStep, step, goTo]);

  const addPaste = useCallback(
    (text: string) => {
      update((d) => addBatch(d, text));
      notify.success(t('import.paste.addedToast'));
    },
    [update, notify],
  );

  /** Người dùng chuyển bước: đi tiếp quá bước Dán mà ô dán còn chữ thì thêm thành lô trước. */
  const moveTo = (next: WizardStep) => {
    if (pendingPaste && WIZARD_STEPS.indexOf(next) > WIZARD_STEPS.indexOf('paste')) {
      addPaste(pasteText);
      setPasteText('');
    }
    goTo(next);
  };

  // Đổi bước: đưa tiêu đề bước lên đầu màn hình và chuyển focus vào đó (nút vừa bấm có thể biến
  // mất / bị khoá), trình đọc màn hình đọc tên bước mới. Lần vẽ đầu thì thôi.
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    const h = headingRef.current;
    if (!h) return;
    h.focus({ preventScroll: true });
    // scrollIntoView không có trong jsdom nên gọi tuỳ chọn.
    h.scrollIntoView?.({ block: 'start' });
  });

  const onSaved = useCallback(
    (result: SavedResult) => {
      discardStored();
      setSaved(result);
    },
    [discardStored],
  );

  const setTargetPatch = useCallback(
    (patch: Partial<WizardTarget>) => update((d) => setTarget(d, patch)),
    [update],
  );
  const onOverrides = useCallback(
    (changes: { qid: string; question: ImportQuestion | null }[]) =>
      update((d) => setOverrides(d, changes)),
    [update],
  );

  const source: ImportRunSource = template
    ? {
        via: 'ai-paste',
        template: template.id,
        templateVersion: template.version,
        ...(baseTemplate && usesOverride(baseTemplate, overrides) ? { override: true } : {}),
      }
    : { via: 'ai-paste' };
  const lessonSource = source;

  const saveHref = (() => {
    const out = new URLSearchParams();
    if (scope) out.set(scope.kind, scope.id);
    out.set('step', 'save');
    return `/admin/import?${out.toString()}`;
  })();

  const next = nextStep(step);
  const prev = prevStep(step);
  const nextBlocker = next ? blockers[next] : null;
  const stepIndex = WIZARD_STEPS.indexOf(step);
  // Bước đã qua mới có dấu ✓; bỏ qua mẫu ("Dán kết quả ngay") thì ba bước đầu không có.
  const completed = Object.fromEntries(
    WIZARD_STEPS.map((s, i) => [
      s,
      i < stepIndex &&
        blockers[s] === null &&
        (i > WIZARD_STEPS.indexOf('prompt') || Boolean(template)),
    ]),
  ) as Record<WizardStep, boolean>;

  // "Nhập lô khác" / "Xoá bản nháp": bỏ bản nháp và kết quả lưu, về bước Chọn mẫu. Cùng một
  // transition với lần đổi URL (router đổi URL trong transition): nếu bản nháp rỗng vẽ trước với URL
  // cũ (?step=save), hiệu ứng "sửa URL" sẽ đẩy về bước Dán thay vì Chọn mẫu.
  const restart = () => {
    startTransition(() => {
      clear();
      pendingAssets.clear();
      setPasteText('');
      setSaved(null);
      goTo('template', { replace: true });
    });
  };
  // Đã lưu: tiêu đề giữ "Bước 7. Lưu" dù URL đổi (thanh bước đã ẩn).
  const titleStep: WizardStep = saved ? 'save' : step;

  let content;
  switch (step) {
    case 'template':
      content = (
        <TemplateStep
          selected={draft.templateId}
          onSelect={(id) => update((d) => selectTemplate(d, id))}
          onSkipToPaste={() => moveTo('paste')}
        />
      );
      break;
    case 'options':
      content = template && (
        <OptionsStep
          template={template}
          values={draft.options}
          onChange={(key: string, value: OptionValue) => update((d) => setOption(d, key, value))}
          onReset={() => update(resetOptions)}
        />
      );
      break;
    case 'prompt':
      content = template && (
        <PromptStep
          prompt={prompt}
          attachHint={template.attachHint}
          batchSize={Number(options.batchSize ?? 80)}
          batchTip={
            isLesson
              ? t('importLesson.prompt.batchTip', { size: Number(options.batchSize ?? 5) })
              : undefined
          }
        />
      );
      break;
    case 'paste':
      content = lessonAnalysis ? (
        <LessonPasteStep
          text={pasteText}
          onText={setPasteText}
          batches={draft.batches}
          analysis={lessonAnalysis}
          onAdd={addPaste}
          onRemove={(id) => update((d) => removeBatch(d, id))}
        />
      ) : (
        <PasteStep
          text={pasteText}
          onText={setPasteText}
          batches={draft.batches}
          analysis={analysis}
          onAdd={addPaste}
          onRemove={(id) => update((d) => removeBatch(d, id))}
        />
      );
      break;
    case 'check':
      content = lessonAnalysis ? (
        <LessonCheckStep
          analysis={lessonAnalysis}
          target={target}
          onTarget={setTargetPatch}
          assetsLoading={Boolean(target.spaceId) && spaceAssets.isPending}
          takenAssetNames={takenAssetNames}
          onGoPaste={() => moveTo('paste')}
        />
      ) : (
        <CheckStep
          analysis={analysis}
          problemsOnly={params.get('problems') === '1'}
          onProblemsOnly={(v) =>
            setParams(
              (p) => {
                const out = new URLSearchParams(p);
                if (v) out.set('problems', '1');
                else out.delete('problems');
                return out;
              },
              { replace: true },
            )
          }
          onOverrides={onOverrides}
          target={target}
          onTarget={setTargetPatch}
          targetQuiz={targetQuiz.data}
          targetLoading={Boolean(targetItemId) && targetQuiz.isPending}
          onGoPaste={() => moveTo('paste')}
          assets={quizAssets}
        />
      );
      break;
    case 'preview':
      content = lessonAnalysis
        ? lessonAnalysis.doc && (
            <Suspense fallback={<PageSkeleton variant="detail" />}>
              <LessonPreviewStep
                doc={lessonAnalysis.doc}
                assets={usableAssets}
                assetsLoading={Boolean(target.spaceId) && spaceAssets.isPending}
              />
            </Suspense>
          )
        : analysis.payload && (
            <Suspense fallback={<PageSkeleton variant="detail" />}>
              <PreviewStep
                payload={analysis.payload}
                backHref={saveHref}
                assets={usableAssets}
                pendingAssets={relevantPending}
                assetsLoading={Boolean(target.spaceId) && spaceAssets.isPending}
              />
            </Suspense>
          );
      break;
    case 'save':
      content = lessonAnalysis
        ? lessonAnalysis.doc && (
            <LessonSaveStep
              doc={lessonAnalysis.doc}
              target={target}
              onTarget={setTargetPatch}
              source={lessonSource}
              onSaved={onSaved}
            />
          )
        : analysis.payload && (
            <SaveStep
              payload={analysis.payload}
              target={target}
              onTarget={setTargetPatch}
              mode={draft.mode}
              onMode={(mode: WizardMode) => update((d) => setMode(d, mode))}
              targetQuiz={targetQuiz.data}
              targetQuizLoading={Boolean(targetItemId) && targetQuiz.isPending}
              source={source}
              onSaved={onSaved}
              pendingAssets={relevantPending}
              onAssetsUploaded={removePending}
            />
          );
      break;
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={t('import.title')}
        subtitle={t('import.subtitle')}
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              to="/help#nhap-bang-ai"
              className="inline-flex h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-text sm:h-9"
            >
              <CircleHelp className="size-4" aria-hidden="true" />
              {t('import.help')}
            </Link>
            <Button
              variant="ghost"
              icon={<Trash2 className="size-4" aria-hidden="true" />}
              onClick={() => setClearOpen(true)}
            >
              {t('import.clear')}
            </Button>
          </div>
        }
      />

      {!saved && (
        <StepBar current={step} blockers={blockers} completed={completed} onSelect={moveTo} />
      )}

      {saveFailed && (
        <p className="flex items-start gap-2 text-sm text-warning" role="alert">
          <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('import.saveFailed')}
        </p>
      )}

      <section aria-labelledby="import-step-title" className="flex flex-col gap-4">
        <h3
          id="import-step-title"
          ref={headingRef}
          tabIndex={-1}
          className="scroll-mt-20 text-lg font-semibold text-text outline-none"
        >
          {t('import.stepTitle', {
            n: WIZARD_STEPS.indexOf(titleStep) + 1,
            label: t(STEP_LABELS[titleStep]),
          })}
        </h3>
        {saved ? (
          <SavedPanel
            {...saved}
            onRestart={restart}
            onEditAgain={() => {
              setSaved(null);
              goTo('save', { replace: true });
            }}
          />
        ) : (
          content
        )}
      </section>

      {!saved && (
        <div className="flex flex-col gap-2 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
          {prev ? (
            <Button
              variant="secondary"
              icon={<ArrowLeft className="size-4" aria-hidden="true" />}
              onClick={() => moveTo(prev)}
            >
              {t('import.back')}
            </Button>
          ) : (
            <span />
          )}
          {next && (
            <div className="flex flex-col gap-1 sm:items-end">
              <Button
                onClick={() => moveTo(next)}
                disabled={nextBlocker !== null}
                aria-describedby={nextBlocker ? 'import-next-reason' : undefined}
              >
                {t('import.next', { label: t(STEP_LABELS[next]) })}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
              {nextBlocker && (
                <p id="import-next-reason" className="text-sm text-muted">
                  {t(nextBlocker)}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={clearOpen}
        onClose={() => setClearOpen(false)}
        title={t('import.clearTitle')}
        message={t('import.clearBody')}
        confirmLabel={t('import.clearConfirm')}
        danger
        onConfirm={() => {
          restart();
          notify.success(t('import.cleared'));
        }}
      />
    </div>
  );
}
