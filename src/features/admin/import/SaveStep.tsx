import { Save, TriangleExclamationPoint } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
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
}: SaveStepProps) {
  const notify = useNotify();
  const importQuiz = useImportQuizRun();
  const createItem = useCreateQuizItem(target.spaceId ?? '');
  const targetItem = useItem(target.itemId ?? '', {
    enabled: target.kind === 'existing' && Boolean(target.itemId),
  });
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
  const busy = importQuiz.isPending || createItem.isPending;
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
