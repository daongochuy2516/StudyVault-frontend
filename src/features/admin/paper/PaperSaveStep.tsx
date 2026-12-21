import { Lock, Save, TriangleExclamationPoint } from 'lucide-react';
import { useRef, useState } from 'react';
import { ApiError, errorMessage } from '../../../api/errors';
import { useImportQuizRun, type ImportRunSource } from '../../../api/imports';
import { useCreateQuizItem } from '../../../api/quizItems';
import { usePaperSaveMutations } from '../../../api/quizPaper';
import { Button, ConfirmDialog, Spinner, Switch, useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import { formatCount } from '../../../lib/format';
import type { ImportPayload, QuizData } from '../../quiz/types';
import type { WizardTarget } from '../import/draft';
import type { SavedResult } from '../import/SavedPanel';
import { TargetFields, targetError } from '../import/TargetFields';
import type { PaperPdf } from './paperPdf';
import { runPaperSave, type PaperSaveDeps, type PaperSaveStage } from './paperSave';

const STAGE_LABEL: Record<PaperSaveStage, TranslationKey> = {
  create: 'paperImport.save.stage.create',
  settings: 'paperImport.save.stage.settings',
  upload: 'paperImport.save.stage.upload',
  import: 'paperImport.save.stage.import',
};

export interface PaperSaveStepProps {
  /** Bảng đáp án đã gộp, số trang đánh lại theo file sẽ tải lên. */
  payload: ImportPayload;
  pdf: PaperPdf;
  target: WizardTarget;
  onTarget: (patch: Partial<WizardTarget>) => void;
  /** Quiz đích có sẵn (để báo số câu bị thay); undefined = quiz mới / đang tải / lỗi. */
  targetQuiz: QuizData | undefined;
  /** Đọc quiz đích có sẵn bị lỗi (khác đang tải). */
  targetQuizFailed?: boolean;
  /** Đường dẫn của quiz đích có sẵn: gõ lại để xác nhận thay câu. */
  targetSlug: string | null;
  source: ImportRunSource;
  onSaved: (result: SavedResult) => void;
}

/**
 * Bước 7: lưu đề PDF theo đúng thứ tự (paperSave.ts): tạo mục → chỉ thi → tải file đề → nhập bảng đáp
 * án thay toàn bộ câu. Mặc định chỉ tài khoản được thi; người soạn mở cho khách được.
 */
export function PaperSaveStep({
  payload,
  pdf,
  target,
  onTarget,
  targetQuiz,
  targetQuizFailed = false,
  targetSlug,
  source,
  onSaved,
}: PaperSaveStepProps) {
  const notify = useNotify();
  const createItem = useCreateQuizItem(target.spaceId ?? '');
  const { saveSettings, upload } = usePaperSaveMutations();
  const importKey = useImportQuizRun();
  // Người soạn chưa bật / tắt thì theo quiz đích (đọc muộn hay đổi đích vẫn đúng): quiz đã mở cho
  // khách không bị lặng lẽ đóng lại.
  const [guestsChoice, setGuestsChoice] = useState<boolean | null>(null);
  const guestsAllowed = guestsChoice ?? targetQuiz?.settings.examAccountsOnly === false;
  const [partial, setPartial] = useState<TranslationKey | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [slugTaken, setSlugTaken] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stage, setStage] = useState<PaperSaveStage | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const uploaded = useRef<{ itemId: string; file: File } | null>(null);

  const isNew = target.kind === 'new';
  // Quiz có sẵn mà chưa đọc được (đang tải / lỗi): chưa biết số câu sẽ bị thay → chưa cho Lưu, kẻo
  // thay toàn bộ câu mà không hỏi lại.
  const quizUnknown = !isNew && !targetQuiz;
  const count = payload.sections.reduce((n, s) => n + s.questions.length, 0);
  const existingCount = !isNew ? (targetQuiz?.questions.length ?? 0) : 0;
  const practiceNow = !isNew && Boolean(targetQuiz?.settings.modes.includes('practice'));
  const busy = stage !== null;

  const deps: PaperSaveDeps = {
    createItem: ({ title, slug }) => createItem.mutateAsync({ title, slug, group_label: null }),
    saveSettings: (v) => saveSettings.mutateAsync(v),
    uploadPaper: (v) =>
      upload.mutateAsync({
        itemId: v.itemId,
        spaceId: v.spaceId,
        file: v.file,
        originalName: pdf.original.name,
        pageCount: v.pageCount,
        onProgress: v.onProgress,
      }),
    importKey: (v) => importKey.mutateAsync(v),
  };

  const run = async () => {
    setError(null);
    setPartial(null);
    const wasExisting = !isNew;
    let reached: PaperSaveStage | null = null;
    try {
      const res = await runPaperSave(
        deps,
        {
          target,
          payload,
          file: pdf.file,
          pageCount: pdf.pages,
          guestsAllowed,
          source,
          uploaded: uploaded.current,
        },
        {
          onStage: (s) => {
            reached = s;
            setStage(s);
            setProgress(null);
          },
          onUploadProgress: (f) => setProgress(f),
          // Đã tạo mục: lỡ lỗi ở bước sau thì lần thử sau lưu vào đúng mục này, không tạo thêm.
          onItemCreated: (itemId, spaceId) => onTarget({ kind: 'existing', itemId, spaceId }),
          onUploaded: (itemId, file) => {
            uploaded.current = { itemId, file };
          },
        },
      );
      const counts = {
        inserted: formatCount(res.inserted),
        updated: formatCount(res.updated),
        deleted: formatCount(res.deleted),
      };
      notify.success(t('paperImport.save.done', { count: formatCount(count) }));
      onSaved({
        kind: 'quiz',
        spaceId: res.spaceId,
        itemId: res.itemId,
        runId: res.runId,
        summary: t('importHistory.saved.quiz', counts),
        insertedCount: res.inserted,
      });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'slug_taken') setSlugTaken(target.slug);
      const message = errorMessage(err);
      setError(message);
      // Quiz có sẵn: các bước trước đã ghi (chỉ thi, file đề mới) dù bảng đáp án chưa lưu.
      if (wasExisting && (reached === 'upload' || reached === 'import')) {
        setPartial(
          reached === 'import'
            ? 'paperImport.save.partialUploaded'
            : 'paperImport.save.partialSettings',
        );
      }
      notify.error(message);
      throw err;
    } finally {
      setStage(null);
      setProgress(null);
    }
  };

  const onSave = () => {
    setSubmitted(true);
    if (targetError(target) || quizUnknown) return;
    if (existingCount > 0) setConfirmOpen(true);
    else void run().catch(() => undefined);
  };

  const invalid = submitted ? targetError(target) : null;

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <p className="text-sm text-text">
        {t('paperImport.save.summary', {
          count: formatCount(count),
          name: pdf.original.name,
          pages: formatCount(pdf.pages),
        })}
      </p>

      <section aria-labelledby="paper-target-title" className="flex flex-col gap-3">
        <h4 id="paper-target-title" className="text-base font-semibold text-text">
          {t('import.save.target')}
        </h4>
        <TargetFields
          target={target}
          onChange={(patch) => {
            setSlugTaken(null);
            setGuestsChoice(null);
            setPartial(null);
            uploaded.current = null;
            onTarget(patch);
          }}
          showErrors={submitted}
          slugTaken={slugTaken}
          disabled={busy}
        />
        {quizUnknown && !busy && (
          <p
            className={`flex items-center gap-2 text-sm ${targetQuizFailed ? 'text-danger' : 'text-muted'}`}
            role="status"
          >
            {!targetQuizFailed && <Spinner size="sm" />}
            {t(targetQuizFailed ? 'paperImport.save.quizFailed' : 'paperImport.save.quizLoading')}
          </p>
        )}
        {existingCount > 0 && (
          <p className="flex items-start gap-2 text-sm text-warning" role="status">
            <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('paperImport.save.replaceWarn', { count: formatCount(existingCount) })}
          </p>
        )}
      </section>

      <section aria-labelledby="paper-access-title" className="flex flex-col gap-3">
        <h4 id="paper-access-title" className="text-base font-semibold text-text">
          {t('paperImport.save.access')}
        </h4>
        <p className="flex items-start gap-2 text-sm text-muted">
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t(practiceNow ? 'paperImport.save.examOnlyChange' : 'paperImport.save.examOnly')}
        </p>
        <Switch
          checked={guestsAllowed}
          onChange={setGuestsChoice}
          label={t('paperImport.save.guests')}
          description={t('paperImport.save.guestsHint')}
          disabled={busy}
          className="max-w-xl"
        />
      </section>

      {stage && (
        <p className="text-sm text-muted" role="status">
          {t(STAGE_LABEL[stage])}
          {stage === 'upload' && progress !== null ? ` ${Math.round(progress * 100)}%` : null}
        </p>
      )}

      {(invalid || error) && (
        <p className="text-sm text-danger" role="alert">
          {invalid ?? error}
        </p>
      )}
      {partial && (
        <p className="flex items-start gap-2 text-sm text-warning" role="status">
          <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t(partial)}
        </p>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button
          variant={existingCount > 0 ? 'danger' : 'primary'}
          icon={<Save className="size-4" aria-hidden="true" />}
          loading={busy && !confirmOpen}
          disabled={quizUnknown || (existingCount > 0 && !targetSlug)}
          onClick={onSave}
        >
          {t('paperImport.save.submit', { count: formatCount(count) })}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={t('quizAdmin.io.confirmAllTitle')}
        message={t('paperImport.save.confirm', {
          existing: formatCount(existingCount),
          count: formatCount(count),
        })}
        confirmLabel={t('quizAdmin.io.confirmImport')}
        danger
        requireText={targetSlug ?? undefined}
        onConfirm={run}
      />
    </div>
  );
}
