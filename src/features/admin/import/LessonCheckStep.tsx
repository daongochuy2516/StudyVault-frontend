import { CircleAlert, CircleCheck, ImageUp, TriangleExclamationPoint } from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { isValidAssetName, useAssetMutations } from '../../../api/assets';
import { errorMessage } from '../../../api/errors';
import { useAdminSpaces } from '../../../api/spaces';
import { Badge, Button, Field, Select, useNotify } from '../../../components/ui';
import type { SvlfIssue } from '../../../formats/svlf';
import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';
import { prepareAsset } from '../lesson/imageUpload';
import { SvlfIssueList } from '../lesson/SvlfIssueList';
import { svlfIssueLocation } from '../lesson/svlfIssueText';
import type { WizardTarget } from './draft';
import type { LessonAnalysis } from './lessonAnalyze';

export interface LessonCheckStepProps {
  analysis: LessonAnalysis;
  target: WizardTarget;
  onTarget: (patch: Partial<WizardTarget>) => void;
  /** Danh sách asset của không gian đích đang tải. */
  assetsLoading: boolean;
  /** Mọi tên asset đã có trong không gian (kể cả ảnh riêng của bài khác: không tải trùng tên được). */
  takenAssetNames?: ReadonlySet<string>;
  onGoPaste: () => void;
}

/**
 * Bước 5 với mẫu bài học (P4-21): lỗi / cảnh báo SVLF của bài đã nối, front matter lô sau khác lô 1,
 * ảnh `asset:` còn thiếu trong không gian đích kèm nút tải lên ngay.
 */
export function LessonCheckStep({
  analysis,
  target,
  onTarget,
  assetsLoading,
  takenAssetNames,
  onGoPaste,
}: LessonCheckStepProps) {
  const notify = useNotify();
  const spaces = useAdminSpaces();
  const spaceId = target.spaceId;
  const { upload } = useAssetMutations(spaceId ?? '');
  const fileRef = useRef<HTMLInputElement>(null);
  const [pickFor, setPickFor] = useState<string | null>(null);
  const [uploading, setUploading] = useState<ReadonlySet<string>>(() => new Set());

  const doc = analysis.doc;
  const warnings = useMemo(
    () => analysis.warnings.filter((w) => w.code !== 'W_MISSING_ASSET'),
    [analysis.warnings],
  );

  const locate = (issue: SvlfIssue): string => {
    const parts: string[] = [];
    if (issue.line !== null) {
      const at = analysis.locate(issue.line);
      parts.push(
        at
          ? t('importLesson.loc', { batch: at.batch + 1, line: at.line })
          : t('lessonAdmin.loc.line', { n: issue.line }),
      );
    }
    const field = svlfIssueLocation({ path: issue.path, line: null });
    if (field) parts.push(field);
    return parts.join(' · ');
  };

  const uploadFor = async (name: string, file: File) => {
    if (!spaceId) return;
    setUploading((prev) => new Set(prev).add(name));
    try {
      // Tên do bài quy định (`asset:<tên>`): giữ nguyên tên, chỉ thu nhỏ / mã hoá lại ảnh.
      const prepared = await prepareAsset(file, { taken: [], allowPdf: true });
      await upload.mutateAsync({ file: prepared.blob, name, itemId: null });
      notify.success(t('lessonAdmin.image.uploaded', { name }));
    } catch (err) {
      notify.error(t('lessonAdmin.image.failed', { name, reason: errorMessage(err) }));
    } finally {
      setUploading((prev) => {
        const next = new Set(prev);
        next.delete(name);
        return next;
      });
    }
  };

  const refs = analysis.result.assetRefs;
  const missing = analysis.missingAssets;

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      {analysis.errors.length > 0 ? (
        <section className="flex flex-col gap-2 rounded-xl border border-danger p-3" role="alert">
          <p className="flex items-start gap-2 text-sm font-medium text-danger">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('importLesson.check.errors', { count: formatCount(analysis.errors.length) })}
          </p>
          <SvlfIssueList issues={analysis.errors} tone="error" locate={locate} />
          <div>
            <Button variant="secondary" size="sm" onClick={onGoPaste}>
              {t('importLesson.check.backToPaste')}
            </Button>
          </div>
        </section>
      ) : (
        doc && (
          <section className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
            <p className="flex items-start gap-2 text-sm text-success">
              <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {t('importLesson.check.ok')}
            </p>
            <dl className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[max-content_1fr]">
              <dt className="text-muted">{t('lessonAdmin.field.title')}</dt>
              <dd className="break-words font-medium text-text">{doc.frontMatter.title}</dd>
              {doc.frontMatter.summary && (
                <>
                  <dt className="text-muted">{t('lessonAdmin.field.summary')}</dt>
                  <dd className="break-words text-text">{doc.frontMatter.summary}</dd>
                </>
              )}
              {doc.frontMatter.tags.length > 0 && (
                <>
                  <dt className="text-muted">{t('lessonAdmin.field.tags')}</dt>
                  <dd className="flex flex-wrap gap-1">
                    {doc.frontMatter.tags.map((tag) => (
                      <Badge key={tag}>{tag}</Badge>
                    ))}
                  </dd>
                </>
              )}
              <dt className="text-muted">{t('lessonAdmin.field.layout')}</dt>
              <dd className="text-text">
                {t(
                  doc.frontMatter.layout === 'paged'
                    ? 'lessonAdmin.layout.paged'
                    : 'lessonAdmin.layout.flow',
                )}
              </dd>
              <dt className="text-muted">{t('importLesson.check.size')}</dt>
              <dd className="text-text">
                {t('importLesson.check.sizeValue', {
                  sections: formatCount(analysis.result.toc.length),
                  minutes: formatCount(analysis.result.readingMinutes),
                  images: formatCount(refs.length),
                })}
              </dd>
            </dl>
          </section>
        )
      )}

      {analysis.frontMatterMismatch.length > 0 && (
        <p className="flex items-start gap-2 text-sm text-warning" role="status">
          <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('importLesson.check.frontMatterDiffers', {
            list: analysis.frontMatterMismatch.map((i) => i + 1).join(', '),
          })}
        </p>
      )}

      {warnings.length > 0 && (
        <section aria-labelledby="lesson-warnings-title" className="flex flex-col gap-2">
          <h4 id="lesson-warnings-title" className="text-base font-semibold text-text">
            {t('lessonAdmin.warnings', { count: formatCount(warnings.length) })}
          </h4>
          <p className="text-sm text-muted">{t('importLesson.check.warningsHint')}</p>
          <SvlfIssueList issues={warnings} tone="warning" locate={locate} />
        </section>
      )}

      {refs.length > 0 && (
        <section aria-labelledby="lesson-assets-title" className="flex flex-col gap-3">
          <h4 id="lesson-assets-title" className="text-base font-semibold text-text">
            {t('importLesson.assets.title')}
          </h4>
          <Field label={t('importLesson.assets.space')} hint={t('importLesson.assets.spaceHint')}>
            {(c) => (
              <Select<string>
                {...c}
                options={(spaces.data ?? []).map((s) => ({
                  value: s.id,
                  label: s.title,
                  description: `/s/${s.slug}`,
                }))}
                value={spaceId}
                onChange={(id) => onTarget({ spaceId: id, itemId: null })}
                placeholder={
                  spaces.isPending ? t('import.target.loading') : t('import.target.pickSpace')
                }
                disabled={spaces.isPending}
              />
            )}
          </Field>
          {!spaceId ? null : assetsLoading ? (
            <p className="text-sm text-muted" role="status">
              {t('import.target.loading')}
            </p>
          ) : missing.length === 0 ? (
            <p className="flex items-start gap-2 text-sm text-success" role="status">
              <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {t('importLesson.assets.allPresent', { count: formatCount(refs.length) })}
            </p>
          ) : (
            <>
              <p className="text-sm text-muted">
                {t('importLesson.assets.missing', { count: formatCount(missing.length) })}
              </p>
              <ul className="flex flex-col gap-2" aria-label={t('importLesson.assets.title')}>
                {missing.map((name) => {
                  const valid = isValidAssetName(name);
                  const takenByOther = takenAssetNames?.has(name) ?? false;
                  return (
                    <li
                      key={name}
                      className="flex flex-col gap-2 rounded-xl border border-border bg-surface p-3 sm:flex-row sm:items-center"
                    >
                      <span className="min-w-0 flex-1 truncate font-mono text-sm text-text">
                        {name}
                      </span>
                      {takenByOther ? (
                        <Badge tone="warning">{t('importLesson.assets.takenByOther')}</Badge>
                      ) : valid ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<ImageUp className="size-4" aria-hidden="true" />}
                          loading={uploading.has(name)}
                          onClick={() => {
                            setPickFor(name);
                            fileRef.current?.click();
                          }}
                        >
                          {t('importLesson.assets.upload')}
                          <span className="sr-only">{` “${name}”`}</span>
                        </Button>
                      ) : (
                        <Badge tone="danger">{t('importLesson.assets.badName')}</Badge>
                      )}
                    </li>
                  );
                })}
              </ul>
              <p className="text-sm text-muted">{t('importLesson.assets.optional')}</p>
            </>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif,image/avif,application/pdf"
            className="sr-only"
            tabIndex={-1}
            aria-hidden="true"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file && pickFor) void uploadFor(pickFor, file);
              setPickFor(null);
            }}
          />
        </section>
      )}
    </div>
  );
}
