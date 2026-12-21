import { Eye } from 'lucide-react';
import type { Asset } from '../../../api/assets';
import type { SvlfDocument } from '../../../formats/svlf';
import { t } from '../../../i18n/t';
import { LessonPreview } from '../lesson/LessonPreview';

export interface LessonPreviewStepProps {
  doc: SvlfDocument;
  /** Asset của không gian đích (null khi chưa chọn không gian: ảnh hiện khung "thiếu"). */
  assets: readonly Asset[] | undefined;
  assetsLoading: boolean;
}

/** Bước 6 với mẫu bài học: bài chưa lưu hiện bằng phần trình bày của trình đọc (P4-21). */
export function LessonPreviewStep({ doc, assets, assetsLoading }: LessonPreviewStepProps) {
  return (
    <div className="flex flex-col gap-4">
      <p className="flex items-start gap-2 rounded-lg bg-accent-soft p-3 text-sm text-text">
        <Eye className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
        {t('importLesson.preview.hint')}
      </p>
      <LessonPreview
        title={doc.frontMatter.title}
        summary={doc.frontMatter.summary}
        body={doc.body}
        layout={doc.frontMatter.layout}
        showToc
        assets={assets}
        loading={assetsLoading}
      />
    </div>
  );
}
