import { Eye } from 'lucide-react';
import { useMemo, useState } from 'react';
import { t } from '../../../i18n/t';
import { createMemoryStorage } from '../../quiz/engine';
import { QuizPlayer } from '../../quiz/QuizPage';
import type { ImportPayload } from '../../quiz/types';
import { PREVIEW_ITEM_ID, toPreviewQuiz } from './editing';

export interface PreviewStepProps {
  payload: ImportPayload;
  /** Nút quay về ở màn kết quả trỏ về bước Lưu. */
  backHref: string;
}

/**
 * Bước 6: chính trình làm quiz với dữ liệu chưa lưu, chế độ luyện tập (P3-17). Phiên làm thử nằm
 * trong bộ nhớ: không ghi vào tiến độ / phiên dở thật của người học trên máy này.
 * Trình làm quiz được nhúng nguyên vẹn, kể cả tiêu đề h1 (tên quiz) của nó: chấp nhận lệch cấp tiêu
 * đề dưới h3 của bước để khỏi phải đổi cấp mọi tiêu đề trong trình làm quiz.
 */
export function PreviewStep({ payload, backHref }: PreviewStepProps) {
  const quiz = useMemo(() => toPreviewQuiz(payload), [payload]);
  const [storage] = useState(() => createMemoryStorage());
  return (
    // Dưới 640px thanh "Bắt đầu" của trình làm quiz cố định ở đáy: chừa chỗ để khỏi che nút "Tiếp".
    <div className="flex flex-col gap-4 pb-16 sm:pb-0">
      <p className="flex items-start gap-2 rounded-lg bg-accent-soft p-3 text-sm text-text">
        <Eye className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden="true" />
        {t('import.preview.hint')}
      </p>
      <div className="rounded-xl border border-border p-3 sm:p-4">
        <QuizPlayer
          quiz={quiz}
          itemId={PREVIEW_ITEM_ID}
          title={payload.title ?? t('import.preview.untitled')}
          summary={null}
          isDraft
          backHref={backHref}
          backLabel={t('import.preview.backToSave')}
          storage={storage}
        />
      </div>
    </div>
  );
}
