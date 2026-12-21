import { Save, TriangleExclamationPoint } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAssetMutations, useSpaceAssets } from '../../../api/assets';
import { ApiError, errorMessage } from '../../../api/errors';
import { useItem } from '../../../api/items';
import { useCreateQuizItem } from '../../../api/quizItems';
import { useImportQuizRun, type ImportRunSource } from '../../../api/imports';
import { Button, ConfirmDialog, Radio, RadioGroup, useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';
import { slugify } from '../../../lib/text';
import type { ImportPayload, QuizData } from '../../quiz/types';
import { ITEM_SLUG_MAX, ITEM_TITLE_MAX } from '../spaces/spaceMeta';
import type { WizardTarget } from './draft';
import type { PendingAssets } from './MissingAssetsPanel';
import type { SavedResult } from './SavedPanel';
import {
  appendClashes,
  parseNumberConflict,
  replaceImpact,
  rpcMode,
  toNewSections,
  type WizardMode,
} from './saveModes';
import { TargetFields, targetError } from './TargetFields';

export interface SaveStepProps {
  payload: ImportPayload;
  target: WizardTarget;
  onTarget: (patch: Partial<WizardTarget>) => void;
  mode: WizardMode;
  onMode: (mode: WizardMode) => void;
  /** Quiz đích (đích có sẵn), để báo trước số câu bị xoá / trùng số. undefined = đang tải. */
  targetQuiz: QuizData | undefined;
  targetQuizLoading: boolean;
  source: ImportRunSource;
  /**
   * Lưu xong: Wizard thay bước này bằng "Đã lưu · Hoàn tác" (không tự rời trang) và ẩn thanh bước,
   * nút Quay lại để không lưu trùng cùng lô.
   */
  onSaved: (result: SavedResult) => void;
  /**
   * Ảnh đã chọn ở bước Kiểm tra (batch E): tải lên thành ảnh riêng của quiz đích sau khi quiz có id
   * và trước import_quiz. Ảnh tải xong được báo qua onAssetsUploaded (bỏ khỏi danh sách chờ để lần
   * thử lại không tải lần nữa).
   */
  pendingAssets?: PendingAssets;
  onAssetsUploaded?: (names: string[]) => void;
}

/**
 * Tải ảnh chờ lỗi: import_quiz chưa chạy. `takenByOther`: tên đã là ảnh riêng của mục khác trong
 * không gian, bấm Lưu lại cũng không qua (phải đổi tên trong JSON hoặc bỏ tệp).
 */
class AssetUploadError extends Error {
  readonly assetName: string;
  readonly reason: unknown;
  readonly takenByOther: boolean;
  constructor(assetName: string, reason: unknown, takenByOther = false) {
    super('asset_upload_failed');
    this.assetName = assetName;
    this.reason = reason;
    this.takenByOther = takenByOther;
  }
}

/** Bước 7: chọn đích, chế độ lưu, xác nhận khi thay, gọi import_quiz (P3-18). */
export function SaveStep({
  payload,
  target,
  onTarget,
  mode,
  onMode,
  targetQuiz,
  targetQuizLoading,
  source,
  onSaved,
  pendingAssets,
  onAssetsUploaded,
}: SaveStepProps) {
  const notify = useNotify();
  const importQuiz = useImportQuizRun();
  const createItem = useCreateQuizItem(target.spaceId ?? '');
  const targetItem = useItem(target.itemId ?? '', {
    enabled: target.kind === 'existing' && Boolean(target.itemId),
  });
  const assetSpaceId = target.spaceId ?? targetItem.data?.space_id ?? '';
  const { upload } = useAssetMutations(assetSpaceId);
  // Đọc lại asset của không gian khi register_asset báo trùng tên (cùng khoá với danh sách của wizard,
  // không gọi thêm khi chưa cần).
  const { refetch: refetchAssets } = useSpaceAssets(assetSpaceId || undefined, { enabled: false });
  const [assetProgress, setAssetProgress] = useState<{ done: number; total: number } | null>(null);
  const pendingCount = pendingAssets?.size ?? 0;
  const [submitted, setSubmitted] = useState(false);
  const [slugTaken, setSlugTaken] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const isNew = target.kind === 'new';

  // Quiz mới: lần đầu chọn thì điền sẵn tiêu đề + đường dẫn theo "title" của tài liệu đã dán.
  // Chỉ một lần, và chỉ khi hai ô còn trống, để không đè chữ người dùng đã gõ hay đã xoá.
  const prefilled = useRef(false);
  useEffect(() => {
    if (prefilled.current || !isNew) return;
    prefilled.current = true;
    const title = payload.title?.trim().slice(0, ITEM_TITLE_MAX);
    if (title && !target.title && !target.slug) {
      onTarget({ title, slug: slugify(title, ITEM_SLUG_MAX) });
    }
  }, [isNew, payload.title, target.title, target.slug, onTarget]);
  const effectiveMode: WizardMode = isNew ? 'append' : mode;
  const replacing = effectiveMode === 'replace_section' || effectiveMode === 'replace_all';
  const questionCount = payload.sections.reduce((n, s) => n + s.questions.length, 0);
  const busy = importQuiz.isPending || createItem.isPending || assetProgress !== null;
  // Chế độ khác "Thêm vào" phải biết quiz đích (khoá phần, số câu sẽ bị xoá) trước khi lưu.
  const quizReady = isNew || targetQuiz !== undefined;
  const slug = targetItem.data?.slug ?? '';

  const toSave = useMemo(
    () =>
      effectiveMode === 'new_section' && targetQuiz ? toNewSections(payload, targetQuiz) : payload,
    [effectiveMode, payload, targetQuiz],
  );
  const renamed = toSave.sections.flatMap((s, i) => {
    const from = payload.sections[i]?.key;
    return from && from !== s.key ? [{ from, to: s.key }] : [];
  });
  const clashes = !isNew && targetQuiz ? appendClashes(payload, targetQuiz) : [];
  const clashCount = clashes.reduce((n, c) => n + c.count, 0);
  const impact =
    replacing && targetQuiz
      ? replaceImpact(payload, targetQuiz, effectiveMode as 'replace_section' | 'replace_all')
      : null;

  const failMessage = (err: unknown): string => {
    if (err instanceof AssetUploadError && err.takenByOther) {
      return t('quizMedia.save.nameTaken', { name: err.assetName });
    }
    if (err instanceof AssetUploadError) {
      return t('quizMedia.save.uploadFailed', {
        name: err.assetName,
        reason: errorMessage(err.reason),
      });
    }
    if (err instanceof ApiError && err.code === 'number_conflict') {
      const at = parseNumberConflict(err.detail);
      if (at) return t('import.save.numberConflict', { section: at.key, n: at.n });
    }
    return errorMessage(err);
  };

  const run = async () => {
    setError(null);
    let itemId = target.itemId;
    const spaceId = target.spaceId ?? targetItem.data?.space_id ?? null;
    try {
      if (isNew) {
        if (!spaceId) return;
        itemId = await createItem.mutateAsync({
          title: target.title.trim(),
          slug: target.slug,
          group_label: null,
        });
        // Đã tạo mục: lỡ nhập lỗi thì lần thử sau nhập vào đúng mục này, không tạo thêm.
        onTarget({ kind: 'existing', itemId, spaceId });
      }
      if (!itemId || !spaceId) return;
      // Ảnh chờ: tải lên thành ảnh riêng của quiz (đã có id) trước khi nhập câu gọi tới chúng.
      const toUpload = [...(pendingAssets?.values() ?? [])];
      if (toUpload.length > 0) {
        setAssetProgress({ done: 0, total: toUpload.length });
        try {
          for (const [i, asset] of toUpload.entries()) {
            try {
              await upload.mutateAsync({ itemId, file: asset.blob, name: asset.name });
            } catch (reason) {
              if (!(reason instanceof ApiError && reason.code === 'asset_name_taken')) {
                throw new AssetUploadError(asset.name, reason);
              }
              // Tên đã có: lần trước đã đăng ký nhưng mất phản hồi, hoặc vừa tải ở tab khác. Ảnh riêng
              // của chính quiz này / ảnh dùng chung thì câu hỏi gọi tới được: coi như đã tải. Ảnh riêng
              // của mục khác thì thử lại cũng không qua.
              const fresh = await refetchAssets().catch(() => undefined);
              const row = fresh?.data?.find((a) => a.name === asset.name);
              if (!row || (row.item_id !== null && row.item_id !== itemId)) {
                throw new AssetUploadError(asset.name, reason, Boolean(row));
              }
            }
            onAssetsUploaded?.([asset.name]);
            setAssetProgress({ done: i + 1, total: toUpload.length });
          }
        } finally {
          setAssetProgress(null);
        }
      }
      const res = await importQuiz.mutateAsync({
        itemId,
        payload: toSave,
        mode: rpcMode(effectiveMode),
        source: effectiveMode === 'new_section' ? { ...source, saveMode: 'new_section' } : source,
      });
      const counts = {
        inserted: formatCount(res.inserted),
        updated: formatCount(res.updated),
        deleted: formatCount(res.deleted),
      };
      notify.success(t('import.save.done', counts));
      onSaved({
        kind: 'quiz',
        spaceId,
        itemId,
        runId: res.run_id,
        summary: t('importHistory.saved.quiz', counts),
        insertedCount: res.inserted,
      });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'slug_taken') setSlugTaken(target.slug);
      const message = failMessage(err);
      setError(message);
      notify.error(message);
      throw err;
    }
  };

  const onSave = () => {
    setSubmitted(true);
    if (targetError(target)) return;
    if (replacing) setConfirmOpen(true);
    else void run().catch(() => undefined);
  };

  const invalid = submitted ? targetError(target) : null;

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <p className="text-sm text-text">
        {t('import.save.summary', {
          sections: formatCount(payload.sections.length),
          questions: formatCount(questionCount),
        })}
      </p>
      {pendingCount > 0 && (
        <p className="text-sm text-muted">
          {t('quizMedia.save.pending', { count: formatCount(pendingCount) })}
        </p>
      )}

      <section aria-labelledby="import-target-title" className="flex flex-col gap-3">
        <h4 id="import-target-title" className="text-base font-semibold text-text">
          {t('import.save.target')}
        </h4>
        <TargetFields
          target={target}
          onChange={(patch) => {
            setSlugTaken(null);
            onTarget(patch);
          }}
          showErrors={submitted}
          slugTaken={slugTaken}
          disabled={busy}
        />
      </section>

      {!isNew && (
        <div className="flex flex-col gap-3">
          <RadioGroup<WizardMode>
            label={t('quizAdmin.io.mode')}
            value={mode}
            onChange={onMode}
            variant="card"
            className="gap-2"
            disabled={busy}
          >
            <Radio
              value="append"
              label={t('quizAdmin.io.mode.append')}
              description={t('quizAdmin.io.mode.appendHint')}
            />
            <Radio
              value="new_section"
              label={t('import.save.mode.newSection')}
              description={t('import.save.mode.newSectionHint')}
              disabled={!quizReady}
            />
            <Radio
              value="replace_section"
              label={t('quizAdmin.io.mode.replace_section')}
              description={t('quizAdmin.io.mode.replace_sectionHint')}
              disabled={!quizReady}
            />
            <Radio
              value="replace_all"
              label={t('quizAdmin.io.mode.replace_all')}
              description={t('quizAdmin.io.mode.replace_allHint')}
              disabled={!quizReady}
            />
          </RadioGroup>
          {!quizReady && target.itemId && targetQuizLoading && (
            <p className="text-sm text-muted" role="status">
              {t('import.target.loading')}
            </p>
          )}
          {effectiveMode === 'append' && clashCount > 0 && (
            <p className="flex items-start gap-2 text-sm text-warning" role="status">
              <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {t('import.save.appendClash', {
                count: formatCount(clashCount),
                sections: clashes.map((c) => c.key).join(', '),
              })}
            </p>
          )}
          {effectiveMode === 'new_section' && targetQuiz && (
            <p className="text-sm text-muted" role="status">
              {renamed.length > 0
                ? t('import.save.renamed', {
                    list: renamed.map((r) => `${r.from} → ${r.to}`).join(', '),
                  })
                : t('import.save.noRename')}
            </p>
          )}
        </div>
      )}

      {assetProgress && (
        <p className="text-sm text-muted" role="status">
          {t('quizMedia.save.uploading', {
            done: formatCount(assetProgress.done),
            total: formatCount(assetProgress.total),
          })}
        </p>
      )}

      {(invalid || error) && (
        <p className="text-sm text-danger" role="alert">
          {invalid ?? error}
        </p>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button
          variant={replacing ? 'danger' : 'primary'}
          icon={<Save className="size-4" aria-hidden="true" />}
          loading={busy && !confirmOpen}
          // Thay dữ liệu: phải gõ đúng đường dẫn của quiz để xác nhận, đợi đọc xong mục và quiz.
          disabled={(effectiveMode !== 'append' && !quizReady) || (replacing && !slug)}
          onClick={onSave}
        >
          {t('import.save.submit', { count: formatCount(questionCount) })}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={t(
          effectiveMode === 'replace_all'
            ? 'quizAdmin.io.confirmAllTitle'
            : 'quizAdmin.io.confirmSectionTitle',
        )}
        message={
          impact
            ? t(
                effectiveMode === 'replace_all'
                  ? 'import.save.confirmAll'
                  : 'import.save.confirmSection',
                {
                  deleted: formatCount(impact.deleted),
                  updated: formatCount(impact.updated),
                  inserted: formatCount(impact.inserted),
                  sections: formatCount(impact.matchedSections),
                  dropped: formatCount(impact.droppedSections),
                },
              )
            : ''
        }
        confirmLabel={t('quizAdmin.io.confirmImport')}
        danger
        requireText={slug || undefined}
        onConfirm={run}
      />
    </div>
  );
}
