import { lazy, Suspense } from 'react';
import type { ExtraProps } from 'react-markdown';
import { t } from '../../i18n/t';

// Khung câu hỏi :::quiz tải lười (chunk riêng cùng OptionList, engine chấm, schema SVQF): bài học
// không có câu hỏi nhúng thì không tải gì thêm.
const QuizEmbed = lazy(() => import('../../features/lesson/QuizEmbed'));

function prop(node: ExtraProps['node'], key: string): string | undefined {
  const v = node?.properties[key];
  return typeof v === 'string' ? v : undefined;
}

/** Thay thẻ <sv-quiz> (đã qua sanitize, xem ./quizEmbeds) bằng QuizEmbed. */
export function QuizEmbedSlot({ node }: ExtraProps) {
  return (
    <Suspense
      fallback={
        <div
          role="status"
          aria-label={t('embeds.loading')}
          className="h-32 animate-pulse rounded-xl border border-border bg-surface-2"
        />
      }
    >
      <QuizEmbed
        item={prop(node, 'dataItem')}
        refs={prop(node, 'dataRef')}
        inline={prop(node, 'dataInline')}
        error={prop(node, 'dataError')}
      />
    </Suspense>
  );
}
