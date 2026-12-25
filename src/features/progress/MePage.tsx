import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '../../api/errors';
import { useDeleteMyProgress, useMyProgress } from '../../api/progress';
import { Button, ConfirmDialog, LoadError, PageSkeleton, useNotify } from '../../components/ui';
import { t } from '../../i18n/t';
import { MyAnnotationsSections } from '../lesson/annotations/MyAnnotations';
import { DueTodayCard } from './DueTodayCard';
import { MyExamsSection } from './MyExamsSection';
import { ProgressOverview, type OverviewQuiz } from './ProgressOverview';

/**
 * Trang /me (P5-07): quiz đã làm, câu sai còn lại, bài đang đọc dở, dấu trang và ghi chú (W9),
 * xoá dữ liệu của tôi.
 */
export default function MePage() {
  const query = useMyProgress();
  const remove = useDeleteMyProgress();
  const notify = useNotify();
  const [confirmAll, setConfirmAll] = useState(false);
  // Giữ quiz vừa chọn khi đóng để tiêu đề không trống trong lúc hộp thoại đóng dần.
  const [quizTarget, setQuizTarget] = useState<OverviewQuiz | null>(null);
  const [quizOpen, setQuizOpen] = useState(false);
  const askDeleteQuiz = (quiz: OverviewQuiz) => {
    setQuizTarget(quiz);
    setQuizOpen(true);
  };

  async function runDelete(itemId: string | null, done: string) {
    try {
      await remove.mutateAsync(itemId);
      notify.success(done);
    } catch (e) {
      notify.error(errorMessage(e));
      throw e; // ConfirmDialog giữ hộp thoại mở để thử lại
    }
  }

  let body;
  if (query.isPending) {
    body = <PageSkeleton variant="list" />;
  } else if (query.isError) {
    body = (
      <LoadError
        message={t('progress.loadFailed')}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  } else {
    body = <ProgressOverview data={query.data} self onDeleteQuiz={askDeleteQuiz} />;
  }

  return (
    <article className="mx-auto flex max-w-4xl flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold text-text sm:text-3xl">{t('progress.me.title')}</h1>
        <p className="text-muted">{t('progress.me.subtitle')}</p>
      </header>

      <DueTodayCard />

      {body}

      <MyExamsSection />

      <MyAnnotationsSections />

      <section
        aria-labelledby="me-data"
        className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
      >
        <div className="min-w-0">
          <h2 id="me-data" className="font-semibold text-text">
            {t('progress.delete.heading')}
          </h2>
          <p className="text-sm text-muted">{t('progress.delete.hint')}</p>
        </div>
        {/* Luôn bật: tổng quan chỉ liệt kê mục còn xem được, nhưng tiến độ ở mục đã mất quyền / đã
            xoá vẫn nằm trên server và người dùng có quyền xoá (D-20). Không có gì thì xoá vô hại. */}
        <Button
          variant="danger"
          onClick={() => setConfirmAll(true)}
          icon={<Trash2 className="size-4" aria-hidden="true" />}
        >
          {t('progress.delete.all')}
        </Button>
      </section>

      <ConfirmDialog
        open={confirmAll}
        onClose={() => setConfirmAll(false)}
        title={t('progress.delete.allTitle')}
        message={t('progress.delete.allBody')}
        confirmLabel={t('progress.delete.all')}
        danger
        onConfirm={() => runDelete(null, t('progress.delete.done'))}
      />
      <ConfirmDialog
        open={quizOpen}
        onClose={() => setQuizOpen(false)}
        title={t('progress.quiz.deleteOneTitle', { title: quizTarget?.title ?? '' })}
        message={t('progress.data.deleteQuizBody')}
        confirmLabel={t('progress.data.deleteQuiz')}
        danger
        onConfirm={() =>
          quizTarget ? runDelete(quizTarget.item_id, t('progress.data.deleted')) : undefined
        }
      />
    </article>
  );
}
