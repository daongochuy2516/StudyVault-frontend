import { FileX } from 'lucide-react';
import type { ReactNode } from 'react';
import { errorMessage } from '../../../api/errors';
import { Button, EmptyState, LoadError, PageSkeleton } from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { ExamPaperState } from './examPaper';

interface PaperPendingProps {
  paper: Pick<ExamPaperState, 'error' | 'gone' | 'loading' | 'retry'>;
  /** Đồng hồ của bài đang làm: giờ vẫn chạy (và hết giờ vẫn tự nộp) khi chưa có đề. */
  timer?: ReactNode;
  /** Về màn trước (Thiết lập / kết quả). */
  onBack: () => void;
  /** Bài đang làm mà server không còn phiên: bỏ bài. Không truyền = không có gì để bỏ. */
  onDiscard?: () => void;
}

/** Đang lấy lại đề của phiên thi (tải lại trang, xem lại bài đã nộp), hoặc không lấy được. */
export function PaperPending({ timer, ...props }: PaperPendingProps) {
  return (
    <div className="space-y-3">
      {timer}
      <PaperPendingBody {...props} />
    </div>
  );
}

function PaperPendingBody({ paper, onBack, onDiscard }: Omit<PaperPendingProps, 'timer'>) {
  if (paper.gone) {
    return (
      <EmptyState
        icon={<FileX className="size-6" aria-hidden="true" />}
        title={t('examGrading.paper.goneTitle')}
        body={t(onDiscard ? 'examGrading.fixed.gone' : 'examGrading.paper.goneReview')}
        action={
          <Button onClick={onDiscard ?? onBack}>
            {t(onDiscard ? 'quiz.resume.discard' : 'examGrading.paper.back')}
          </Button>
        }
      />
    );
  }
  if (!paper.loading) {
    return (
      <div className="space-y-3">
        <LoadError message={errorMessage(paper.error)} onRetry={paper.retry} />
        <p className="text-sm text-muted">{t('examGrading.paper.loadFailed')}</p>
        <Button variant="ghost" onClick={onBack}>
          {t('examGrading.paper.back')}
        </Button>
      </div>
    );
  }
  return <PageSkeleton variant="detail" />;
}
