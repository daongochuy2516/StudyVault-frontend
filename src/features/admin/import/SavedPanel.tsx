import { ArrowRight, CircleCheck, PencilLine, RotateCcw, Undo2 } from 'lucide-react';
import { useState } from 'react';
import { ApiError, errorMessage } from '../../../api/errors';
import { useUndoImportRun } from '../../../api/imports';
import { Button, ButtonLink, ConfirmDialog, useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';

/** Kết quả một lần lưu của wizard (bước Lưu báo lên Wizard, Wizard giữ để không lưu trùng). */
export interface SavedResult {
  kind: 'quiz' | 'lesson';
  spaceId: string;
  itemId: string;
  /** Lần nhập server trả về (012 trở lên). Không có = server cũ: chỉ chỉ đường tới Lịch sử nhập. */
  runId: string | undefined;
  /** Câu tóm tắt kết quả lưu. */
  summary: string;
  /** Quiz: số câu lần lưu đã thêm (câu hỏi xác nhận hoàn tác). */
  insertedCount?: number;
}

export interface SavedPanelProps extends SavedResult {
  /** "Nhập lô khác": bỏ bản nháp, về bước Chọn mẫu. */
  onRestart?: () => void;
  /** Đã hoàn tác: quay lại bước Lưu với đúng lô vừa lưu để sửa rồi lưu lại. */
  onEditAgain?: () => void;
}

/**
 * Bước Lưu xong (P6-07): "Đã lưu · Hoàn tác". Ở lại wizard để người dùng thấy kết quả, hoàn tác ngay
 * nếu lỡ tay, hoặc mở trang soạn.
 */
export function SavedPanel({
  kind,
  spaceId,
  itemId,
  runId,
  summary,
  insertedCount,
  onRestart,
  onEditAgain,
}: SavedPanelProps) {
  const notify = useNotify();
  const undo = useUndoImportRun();
  const [confirm, setConfirm] = useState<'normal' | 'stale' | null>(null);
  const [undone, setUndone] = useState(false);
  const editorHref = `/admin/spaces/${spaceId}/${kind}/${itemId}`;

  const doUndo = async () => {
    if (!runId) return;
    const force = confirm === 'stale';
    try {
      const res = await undo.mutateAsync({ runId, itemId, kind, force });
      setUndone(true);
      notify.success(
        kind === 'quiz'
          ? t('importHistory.done', {
              deleted: formatCount(res.deleted),
              restored: formatCount(res.restored),
              reinserted: formatCount(res.reinserted),
            })
          : t('importHistory.doneLesson'),
      );
    } catch (err) {
      // Mục đã đổi sau lần lưu (vd. ai đó sửa cùng lúc): giữ hộp thoại, hỏi lại, lần này ghi đè.
      if (!force && err instanceof ApiError && err.code === 'stale') setConfirm('stale');
      else setConfirm(null);
      notify.error(errorMessage(err));
      throw err;
    }
  };

  return (
    <div className="flex max-w-3xl flex-col gap-4 rounded-xl border border-border bg-surface p-4">
      <h4 className="flex items-center gap-2 text-base font-semibold text-text">
        <CircleCheck className="size-5 text-success" aria-hidden="true" />
        {t('importHistory.saved.title')}
      </h4>
      <p className="text-sm text-text" role="status">
        {undone ? t('importHistory.saved.undone') : summary}
      </p>
      {!runId && <p className="text-sm text-muted">{t('importHistory.saved.noRun')}</p>}
      <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
        <ButtonLink to={editorHref} icon={<ArrowRight className="size-4" aria-hidden="true" />}>
          {t(kind === 'quiz' ? 'importHistory.saved.openQuiz' : 'importHistory.saved.openLesson')}
        </ButtonLink>
        {runId && !undone && (
          <Button
            variant="secondary"
            icon={<Undo2 className="size-4" aria-hidden="true" />}
            loading={undo.isPending && confirm === null}
            onClick={() => setConfirm('normal')}
          >
            {t('importHistory.saved.undo')}
          </Button>
        )}
        {undone && onEditAgain && (
          <Button
            variant="secondary"
            icon={<PencilLine className="size-4" aria-hidden="true" />}
            onClick={onEditAgain}
          >
            {t('importHistory.saved.editAgain')}
          </Button>
        )}
        {onRestart && (
          <Button
            variant="ghost"
            icon={<RotateCcw className="size-4" aria-hidden="true" />}
            onClick={onRestart}
          >
            {t('importHistory.saved.restart')}
          </Button>
        )}
      </div>

      <ConfirmDialog
        open={confirm !== null}
        onClose={() => setConfirm(null)}
        title={t('importHistory.confirmTitle')}
        message={
          <span className="flex flex-col gap-2">
            <span>
              {kind === 'quiz'
                ? t('importHistory.confirmQuiz', { inserted: formatCount(insertedCount ?? 0) })
                : t('importHistory.confirmLesson')}
            </span>
            {confirm === 'stale' && (
              <span className="text-warning">{t('importHistory.staleWarn')}</span>
            )}
          </span>
        }
        confirmLabel={t(
          confirm === 'stale' ? 'importHistory.confirmForce' : 'importHistory.confirm',
        )}
        danger
        onConfirm={doUndo}
      />
    </div>
  );
}
