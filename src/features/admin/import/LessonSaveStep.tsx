import { Save, TriangleExclamationPoint } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ApiError, errorMessage } from '../../../api/errors';
import { useItem } from '../../../api/items';
import { useImportLessonRun, type ImportRunSource } from '../../../api/imports';
import { useCreateLessonItem, useLesson } from '../../../api/lessons';
import { Button, ConfirmDialog, useNotify } from '../../../components/ui';
import { svlfToLessonPayload, type SvlfDocument } from '../../../formats/svlf';
import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';
import { slugify } from '../../../lib/text';
import { ITEM_SLUG_MAX, ITEM_TITLE_MAX } from '../spaces/spaceMeta';
import type { WizardTarget } from './draft';
import type { SavedResult } from './SavedPanel';
import { TargetFields, targetError } from './TargetFields';

export interface LessonSaveStepProps {
  doc: SvlfDocument;
  target: WizardTarget;
  onTarget: (patch: Partial<WizardTarget>) => void;
  source: ImportRunSource;
  /** Lưu xong: Wizard thay bước này bằng "Đã lưu · Hoàn tác" (không tự rời trang). */
  onSaved: (result: SavedResult) => void;
}

/**
 * Bước 7 với mẫu bài học (P4-21): chọn bài có sẵn (thay toàn bộ nội dung, phải xác nhận) hoặc tạo
 * mục bài học mới, rồi save_lesson với nguồn `ai-paste` + mẫu.
 */
export function LessonSaveStep({ doc, target, onTarget, source, onSaved }: LessonSaveStepProps) {
  const notify = useNotify();
  const importLesson = useImportLessonRun();
  const createItem = useCreateLessonItem(target.spaceId ?? '');
  const isNew = target.kind === 'new';
  const existingId = !isNew ? target.itemId : null;
  const targetItem = useItem(existingId ?? '', { enabled: Boolean(existingId) });
  const targetLesson = useLesson(existingId ?? undefined);
  const [submitted, setSubmitted] = useState(false);
  const [slugTaken, setSlugTaken] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Bài mới: điền sẵn tiêu đề + đường dẫn theo front matter (một lần, khi hai ô còn trống).
  const prefilled = useRef(false);
  useEffect(() => {
    if (prefilled.current || !isNew) return;
    prefilled.current = true;
    const title = doc.frontMatter.title.trim().slice(0, ITEM_TITLE_MAX);
    if (title && !target.title && !target.slug) {
      onTarget({ title, slug: slugify(title, ITEM_SLUG_MAX) });
    }
  }, [isNew, doc.frontMatter.title, target.title, target.slug, onTarget]);

  // Đích có sẵn phải đúng là bài học của không gian đã chọn (bản nháp cũ có thể trỏ vào quiz).
  const wrongItem =
    Boolean(existingId) &&
    targetItem.data !== undefined &&
    (targetItem.data.type !== 'lesson' || targetItem.data.space_id !== target.spaceId);
  const invalid =
    targetError(target, 'lesson') ?? (wrongItem ? t('importLesson.target.need') : null);
  const hasContent = Boolean(targetLesson.data?.body_md.trim());
  const busy = importLesson.isPending || createItem.isPending;
  const toc = doc.body ? svlfToLessonPayload(doc).toc.length : 0;

  const run = async () => {
    setError(null);
    let itemId = target.itemId;
    const spaceId = target.spaceId;
    try {
      if (!spaceId) return;
      if (isNew) {
        itemId = await createItem.mutateAsync({
          title: target.title.trim(),
          slug: target.slug,
          group_label: null,
        });
        // Đã tạo mục: lỡ lưu lỗi thì lần thử sau lưu vào đúng mục này, không tạo thêm.
        onTarget({ kind: 'existing', itemId, spaceId });
      }
      if (!itemId) return;
      const res = await importLesson.mutateAsync({
        itemId,
        input: svlfToLessonPayload(doc),
        source,
      });
      notify.success(t('importLesson.save.done', { title: doc.frontMatter.title }));
      onSaved({
        kind: 'lesson',
        spaceId,
        itemId,
        runId: res.run_id,
        summary: t('importHistory.saved.lesson', { title: doc.frontMatter.title }),
      });
    } catch (err) {
      if (err instanceof ApiError && err.code === 'slug_taken') setSlugTaken(target.slug);
      const message = errorMessage(err);
      setError(message);
      notify.error(message);
      throw err;
    }
  };

  const onSave = () => {
    setSubmitted(true);
    if (invalid) return;
    if (!isNew && hasContent) setConfirmOpen(true);
    else void run().catch(() => undefined);
  };

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <p className="text-sm text-text">
        {t('importLesson.save.summary', {
          title: doc.frontMatter.title,
          sections: formatCount(toc),
        })}
      </p>

      <section aria-labelledby="import-target-title" className="flex flex-col gap-3">
        <h4 id="import-target-title" className="text-base font-semibold text-text">
          {t('importLesson.save.target')}
        </h4>
        <TargetFields
          itemType="lesson"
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

      {!isNew && hasContent && (
        <p className="flex items-start gap-2 text-sm text-warning" role="status">
          <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('importLesson.save.replaceWarn')}
        </p>
      )}

      {((submitted && invalid) || error) && (
        <p className="text-sm text-danger" role="alert">
          {(submitted && invalid) || error}
        </p>
      )}

      <div className="flex flex-col gap-2 sm:flex-row sm:justify-end">
        <Button
          variant={!isNew && hasContent ? 'danger' : 'primary'}
          icon={<Save className="size-4" aria-hidden="true" />}
          loading={busy && !confirmOpen}
          // Bài có sẵn: đợi đọc xong để biết có phải xác nhận thay nội dung không.
          disabled={Boolean(existingId) && (targetLesson.isPending || targetItem.isPending)}
          onClick={onSave}
        >
          {t('importLesson.save.submit')}
        </Button>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={t('importLesson.save.confirmTitle')}
        message={t('importLesson.save.confirmBody', { title: targetItem.data?.title ?? '' })}
        confirmLabel={t('importLesson.save.confirm')}
        danger
        requireText={targetItem.data?.slug}
        onConfirm={run}
      />
    </div>
  );
}
