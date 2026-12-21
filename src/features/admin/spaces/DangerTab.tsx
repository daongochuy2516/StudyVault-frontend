import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { errorMessage } from '../../../api/errors';
import { useSpaceMutations, type Space } from '../../../api/spaces';
import { Button, ButtonLink, ConfirmDialog, useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';

/**
 * Tab Xoá (chỉ người quản lý không gian): chuyển không gian vào thùng rác 30 ngày (015_trash).
 * Không hỏi gõ slug vì còn khôi phục được; xoá vĩnh viễn (phải gõ slug) nằm ở /admin/trash.
 * Ảnh bìa và file trên R2 giữ nguyên tới khi xoá vĩnh viễn.
 */
export function DangerTab({ space }: { space: Space }) {
  const notify = useNotify();
  const navigate = useNavigate();
  const { remove } = useSpaceMutations();
  const [open, setOpen] = useState(false);

  const onConfirm = async () => {
    try {
      await remove.mutateAsync(space.id);
    } catch (err) {
      notify.error(errorMessage(err));
      throw err;
    }
    notify.success(t('trash.space.done', { title: space.title }));
    navigate('/admin/spaces', { replace: true });
  };

  return (
    <section
      aria-labelledby="danger-title"
      className="flex max-w-2xl flex-col gap-3 rounded-xl border border-danger/40 bg-surface p-4"
    >
      <h3 id="danger-title" className="text-sm font-semibold text-danger">
        {t('trash.space.title')}
      </h3>
      <p className="text-sm text-muted">{t('trash.space.body')}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          variant="danger"
          onClick={() => setOpen(true)}
          icon={<Trash2 className="size-4" aria-hidden="true" />}
        >
          {t('trash.space.action')}
        </Button>
        <ButtonLink to="/admin/trash?view=spaces" variant="secondary">
          {t('trash.space.openTrash')}
        </ButtonLink>
      </div>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        title={t('trash.space.confirmTitle', { title: space.title })}
        message={t('trash.space.confirmMessage', { slug: space.slug })}
        confirmLabel={t('trash.space.action')}
        danger
        onConfirm={onConfirm}
      />
    </section>
  );
}
