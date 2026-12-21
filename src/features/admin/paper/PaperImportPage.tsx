import { ArrowLeft, ArrowRight, Trash2, TriangleExclamationPoint } from 'lucide-react';
import { startTransition, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router';
import {
  findTemplate,
  overridesById,
  resolveOptions,
  usesOverride,
  withOverride,
  type OptionValue,
} from '../../../ai';
import { assetsUsableBy, useSpaceAssets } from '../../../api/assets';
import type { ImportRunSource } from '../../../api/imports';
import { useItem } from '../../../api/items';
import { usePromptOverrides } from '../../../api/prompts';
import { useQuiz } from '../../../api/quizzes';
import { Button, ConfirmDialog, useNotify } from '../../../components/ui';
import { removePagesFromAnswerKey } from '../../../formats';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import { formatCount } from '../../../lib/format';
import type { ImportQuestion } from '../../quiz/types';
import { analyzeBatches } from '../import/analyze';
import {
  MAX_BATCHES,
  MAX_BATCH_CHARS,
  addBatch,
  draftKey,
  removeBatch,
  resetOptions,
  scopeFromParams,
  setOption,
  setOverrides,
  setTarget,
  type DraftScope,
  type WizardTarget,
} from '../import/draft';
import { duplicateNumberCount } from '../import/editing';
import type { SavedResult } from '../import/SavedPanel';
import { TargetFields, targetError } from '../import/TargetFields';
import { PageHeader } from '../people/PageHeader';
import { answerPagesLeft } from './AnswerPagesPanel';
import { labelDupCount, PaperCheckStep } from './PaperCheckStep';
import { PAPER_TEMPLATE_ID, usePaperDraft } from './paperDraft';
import { PaperPasteStep } from './PaperPasteStep';
import { PaperPdfStep, usePaperPdf } from './PaperPdfStep';
import { PaperPreviewStep } from './PaperPreviewStep';
import { PaperPromptStep } from './PaperPromptStep';
import { PaperSavedPanel } from './PaperSavedPanel';
import { PaperSaveStep } from './PaperSaveStep';
import { PAPER_STEP_LABELS, PaperStepBar } from './PaperStepBar';
import {
  PAPER_STEPS,
  nextPaperStep,
  paperStepBlocker,
  parsePaperStep,
  prevPaperStep,
  resolvePaperStep,
  type PaperStep,
  type PaperStepState,
} from './paperSteps';

/** Tham số URL riêng của từng bước; rời bước thì bỏ. */
const STEP_PARAMS: Partial<Record<PaperStep, readonly string[]>> = { check: ['problems'] };
const ALL_STEP_PARAMS = ['problems'];

/**
 * /admin/import/paper[?item=|?space=][&step=] (D-53): nhập đề thi PDF + bảng đáp án SVAF. Đích → file
 * PDF → prompt → dán → kiểm → xem trước → lưu.
 */
export default function PaperImportPage() {
  const [params] = useSearchParams();
  const scope = scopeFromParams(params);
  return <PaperWizard key={draftKey(scope)} scope={scope} />;
}

function PaperWizard({ scope }: { scope: DraftScope }) {
  const notify = useNotify();
  const [params, setParams] = useSearchParams();
  const { draft, update, clear, discardStored, saveFailed } = usePaperDraft(scope);
  const [pdf, setPdf] = usePaperPdf();
  // Trang đáp án người soạn xác nhận giữ lại (khoá = danh sách trang còn lại lúc xác nhận).
  const [keptPages, setKeptPages] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [saved, setSaved] = useState<SavedResult | null>(null);
  const [clearOpen, setClearOpen] = useState(false);
  const headingRef = useRef<HTMLHeadingElement>(null);

  // Mẫu pdf-exam-key (admin sửa được, P6-08).
  const overrides = usePromptOverrides().data;
  const baseTemplate = findTemplate(PAPER_TEMPLATE_ID);
  const template = useMemo(
    () => baseTemplate && withOverride(baseTemplate, overridesById(overrides).get(baseTemplate.id)),
    [baseTemplate, overrides],
  );
  const options = useMemo(
    () => (template ? resolveOptions(template.options, draft.options) : {}),
    [template, draft.options],
  );
  const prompt = useMemo(() => (template ? template.render(options) : ''), [template, options]);

  // Đích: quiz có sẵn (đọc mục để biết không gian, đường dẫn; đọc quiz để biết số câu sẽ bị thay).
  const target = draft.target;
  const targetItemId = target.kind === 'existing' ? target.itemId : null;
  const targetItem = useItem(targetItemId ?? '', { enabled: Boolean(targetItemId) });
  const targetQuiz = useQuiz(targetItemId ?? undefined);
  const itemSpace = targetItem.data?.type === 'quiz' ? targetItem.data.space_id : null;
  useEffect(() => {
    if (itemSpace && target.kind === 'existing' && !target.spaceId) {
      update((d) => setTarget(d, { spaceId: itemSpace }));
    }
  }, [itemSpace, target.kind, target.spaceId, update]);

  // Ảnh `asset:` trong lời giải: đề PDF luôn là quiz kín (chỉ thi), nên ảnh dùng chung của không gian
  // trong lời giải → W_SHARED_EXPLANATION_ASSET (D-52, critique #4); ảnh riêng của mục khác / chưa có
  // → W_MISSING_ASSET. Chưa đọc xong danh sách ảnh thì bỏ qua hai cảnh báo này.
  const spaceAssets = useSpaceAssets(target.spaceId ?? undefined);
  const usableAssets = useMemo(
    () => assetsUsableBy(spaceAssets.data, targetItemId),
    [spaceAssets.data, targetItemId],
  );
  const assetOptions = useMemo(
    () =>
      usableAssets
        ? {
            assets: usableAssets.map((a) => a.name),
            secretQuiz: true,
            sharedAssets: usableAssets.filter((a) => a.item_id === null).map((a) => a.name),
          }
        : {},
    [usableAssets],
  );

  const analysis = useMemo(
    () =>
      analyzeBatches(draft.batches, draft.overrides, {
        format: 'svaf',
        ...assetOptions,
        ...(pdf ? { pdfPages: pdf.originalPages } : {}),
      }),
    [draft.batches, draft.overrides, pdf, assetOptions],
  );
  // Bảng đáp án đánh lại số trang theo file sẽ tải lên (đã bỏ trang đáp án nếu có).
  const final = useMemo(
    () =>
      analysis.payload
        ? removePagesFromAnswerKey(analysis.payload, analysis.meta, pdf?.removed ?? []).payload
        : null,
    [analysis.payload, analysis.meta, pdf?.removed],
  );
  const pagesLeft = answerPagesLeft(analysis.meta.answerPages, pdf).join(',');
  const answerPagesOpen = pagesLeft !== '' && keptPages !== pagesLeft;

  const pendingPaste =
    pasteText.trim() !== '' &&
    pasteText.length <= MAX_BATCH_CHARS &&
    draft.batches.length < MAX_BATCHES;
  const stepState: PaperStepState = {
    targetReady: targetError(target) === null,
    hasPdf: pdf !== null,
    batchCount: draft.batches.length,
    pendingPaste,
    questionCount: analysis.questionCount,
    errorCount: analysis.errors.length,
    duplicateCount: duplicateNumberCount(analysis),
    labelDupCount: labelDupCount(analysis),
    answerPagesOpen,
  };
  const blockers = Object.fromEntries(
    PAPER_STEPS.map((s) => [s, paperStepBlocker(s, stepState)]),
  ) as Record<PaperStep, TranslationKey | null>;
  const rawStep = params.get('step');
  const step = resolvePaperStep(parsePaperStep(rawStep), stepState);

  const goTo = useCallback(
    (next: PaperStep, opts: { replace?: boolean } = {}) => {
      setParams(
        (prev) => {
          const out = new URLSearchParams(prev);
          if (next === 'target') out.delete('step');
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

  // URL trỏ vào bước chưa vào được (tải lại trang nên mất file PDF, link cũ…): sửa URL cho khớp.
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

  const moveTo = (next: PaperStep) => {
    if (pendingPaste && PAPER_STEPS.indexOf(next) > PAPER_STEPS.indexOf('paste')) {
      addPaste(pasteText);
      setPasteText('');
    }
    goTo(next);
  };

  // Đổi bước: đưa tiêu đề bước lên và chuyển focus vào đó (như wizard "Nhập bằng AI").
  const shownStep = useRef(step);
  useEffect(() => {
    if (shownStep.current === step) return;
    shownStep.current = step;
    const h = headingRef.current;
    if (!h) return;
    h.focus({ preventScroll: true });
    h.scrollIntoView?.({ block: 'start' });
  });

  const setTargetPatch = useCallback(
    (patch: Partial<WizardTarget>) => update((d) => setTarget(d, patch)),
    [update],
  );
  const onOverrides = useCallback(
    (changes: { qid: string; question: ImportQuestion | null }[]) =>
      update((d) => setOverrides(d, changes)),
    [update],
  );
  const onSaved = useCallback(
    (result: SavedResult) => {
      discardStored();
      setSaved(result);
    },
    [discardStored],
  );

  const restart = () => {
    startTransition(() => {
      clear();
      setPdf(null);
      setKeptPages(null);
      setPasteText('');
      setSaved(null);
      goTo('target', { replace: true });
    });
  };

  const source: ImportRunSource = template
    ? {
        via: 'ai-paste',
        template: template.id,
        templateVersion: template.version,
        ...(baseTemplate && usesOverride(baseTemplate, overrides) ? { override: true } : {}),
      }
    : { via: 'ai-paste' };

  const next = nextPaperStep(step);
  const prev = prevPaperStep(step);
  const nextBlocker = next ? blockers[next] : null;
  const stepIndex = PAPER_STEPS.indexOf(step);
  const completed = Object.fromEntries(
    PAPER_STEPS.map((s, i) => [s, i < stepIndex && blockers[s] === null]),
  ) as Record<PaperStep, boolean>;
  const titleStep: PaperStep = saved ? 'save' : step;

  let content;
  switch (step) {
    case 'target':
      content = (
        <div className="flex max-w-3xl flex-col gap-4">
          <p className="text-sm text-muted">{t('paperImport.target.hint')}</p>
          <TargetFields target={target} onChange={setTargetPatch} />
          {target.kind === 'existing' && targetQuiz.data && (
            <p className="text-sm text-muted" role="status">
              {targetQuiz.data.paper
                ? t('paperImport.target.hasPaper', {
                    count: formatCount(targetQuiz.data.questions.length),
                  })
                : t('paperImport.target.existingQuiz', {
                    count: formatCount(targetQuiz.data.questions.length),
                  })}
            </p>
          )}
        </div>
      );
      break;
    case 'pdf':
      content = (
        <PaperPdfStep
          pdf={pdf}
          onPdf={(p) => {
            setPdf(p);
            setKeptPages(null);
          }}
        />
      );
      break;
    case 'prompt':
      content = template && pdf && (
        <PaperPromptStep
          template={template}
          values={draft.options}
          onOption={(key: string, value: OptionValue) =>
            update((d) => setOption({ ...d, templateId: PAPER_TEMPLATE_ID }, key, value))
          }
          onResetOptions={() =>
            update((d) => resetOptions({ ...d, templateId: PAPER_TEMPLATE_ID }))
          }
          prompt={prompt}
          fileName={pdf.original.name}
        />
      );
      break;
    case 'paste':
      content = (
        <PaperPasteStep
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
      content = pdf && (
        <PaperCheckStep
          analysis={analysis}
          pdf={pdf}
          onPdf={setPdf}
          answerPagesConfirmed={!answerPagesOpen && pagesLeft !== ''}
          onAnswerPagesConfirmed={(v) => setKeptPages(v ? pagesLeft : null)}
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
          onGoPaste={() => moveTo('paste')}
        />
      );
      break;
    case 'preview':
      content = final && pdf && <PaperPreviewStep payload={final} pdf={pdf} />;
      break;
    case 'save':
      content = final && pdf && (
        <PaperSaveStep
          payload={final}
          pdf={pdf}
          target={target}
          onTarget={setTargetPatch}
          targetQuiz={targetQuiz.data}
          targetQuizFailed={targetQuiz.isError}
          targetSlug={targetItem.data?.slug ?? null}
          source={source}
          onSaved={onSaved}
        />
      );
      break;
  }

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={t('paperImport.title')}
        subtitle={t('paperImport.subtitle')}
        action={
          <Button
            variant="ghost"
            icon={<Trash2 className="size-4" aria-hidden="true" />}
            onClick={() => setClearOpen(true)}
          >
            {t('import.clear')}
          </Button>
        }
      />

      {!saved && (
        <PaperStepBar current={step} blockers={blockers} completed={completed} onSelect={moveTo} />
      )}

      {saveFailed && (
        <p className="flex items-start gap-2 text-sm text-warning" role="alert">
          <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('import.saveFailed')}
        </p>
      )}

      <section aria-labelledby="paper-step-title" className="flex flex-col gap-4">
        <h3
          id="paper-step-title"
          ref={headingRef}
          tabIndex={-1}
          className="scroll-mt-20 text-lg font-semibold text-text outline-none"
        >
          {t('import.stepTitle', {
            n: PAPER_STEPS.indexOf(titleStep) + 1,
            label: t(PAPER_STEP_LABELS[titleStep]),
          })}
        </h3>
        {saved ? <PaperSavedPanel {...saved} onRestart={restart} /> : content}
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
                aria-describedby={nextBlocker ? 'paper-next-reason' : undefined}
              >
                {t('import.next', { label: t(PAPER_STEP_LABELS[next]) })}
                <ArrowRight className="size-4" aria-hidden="true" />
              </Button>
              {nextBlocker && (
                <p id="paper-next-reason" className="text-sm text-muted">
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
        message={t('paperImport.clearBody')}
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
