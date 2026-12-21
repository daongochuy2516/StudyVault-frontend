import { ArrowRight, CircleCheck, RotateCcw } from 'lucide-react';
import { Button, ButtonLink } from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { SavedResult } from '../import/SavedPanel';

export interface PaperSavedPanelProps extends SavedResult {
  /** "Nhập đề khác": bỏ bản nháp, về bước đầu. */
  onRestart?: () => void;
}

/**
 * Lưu đề PDF xong. Không có "Hoàn tác" như wizard "Nhập bằng AI": hoàn tác một lần nhập chỉ khôi phục
 * câu hỏi, còn file đề mới và chế độ chỉ thi vẫn giữ, nên quiz cũ sẽ hiện câu cũ cạnh một đề không
 * khớp. Muốn sửa thì dán lại bảng đáp án (tab Đề PDF hoặc trình nhập này).
 */
export function PaperSavedPanel({ spaceId, itemId, summary, onRestart }: PaperSavedPanelProps) {
  return (
    <div className="flex max-w-3xl flex-col gap-4 rounded-xl border border-border bg-surface p-4">
      <h4 className="flex items-center gap-2 text-base font-semibold text-text">
        <CircleCheck className="size-5 text-success" aria-hidden="true" />
        {t('importHistory.saved.title')}
      </h4>
      <p className="text-sm text-text" role="status">
        {summary}
      </p>
      <p className="text-sm text-muted">{t('paperImport.saved.noUndo')}</p>
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <ButtonLink
          to={`/admin/spaces/${spaceId}/quiz/${itemId}`}
          icon={<ArrowRight className="size-4" aria-hidden="true" />}
        >
          {t('importHistory.saved.openQuiz')}
        </ButtonLink>
        {onRestart && (
          <Button
            variant="ghost"
            icon={<RotateCcw className="size-4" aria-hidden="true" />}
            onClick={onRestart}
          >
            {t('paperImport.saved.restart')}
          </Button>
        )}
      </div>
    </div>
  );
}
