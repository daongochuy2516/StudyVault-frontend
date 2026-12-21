import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { errorMessage } from '../../../api/errors';
import { useDeleteFiles } from '../../../api/files';
import { useSpaceMutations, type Space } from '../../../api/spaces';
import { Button, ConfirmDialog, useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';

export function DangerTab({ space }: { space: Space }) {
  const notify = useNotify();
  const navigate = useNavigate();
  const { remove } = useSpaceMutations();
  const removeFiles = useDeleteFiles();
  const [open, setOpen] = useState(false);

  const onConfirm = async () => {
    try {
      await remove.mutateAsync(space.id);
    } catch (err) {
      notify.error(errorMessage(err));
      throw err;
    }
    // Ảnh bìa nằm trên R2, không bị xoá theo dòng Postgres: dọn kiểu "cố gắng", hỏng thì thôi.
    if (space.cover_path)
      void removeFiles
        .mutateAsync({ area: 'public', paths: [space.cover_path] })
        .catch(() => undefined);
    notify.success(t('admin.danger.deleted', { title: space.title }));
    navigate('/admin/spaces', { replace: true });
  };

  return (
    <section
      aria-labelledby="danger-title"
      className="flex max-w-2xl flex-col gap-3 rounded-xl border border-danger/40 bg-surface p-4"
    >
      <h3 id="danger-title" className="text-sm font-semibold text-danger">
        {t('admin.danger.title')}
      </h3>
      <p className="text-sm text-muted">{t('admin.danger.body')}</p>
      <div>
        <Button
          variant="danger"
          onClick={() => setOpen(true)}
          icon={<Trash2 className="size-4" aria-hidden="true" />}
        >
          {t('admin.danger.delete')}
        </Button>
      </div>
      <ConfirmDialog
        open={open}
        onClose={() => setOpen(false)}
        title={t('admin.danger.confirmTitle', { title: space.title })}
        message={t('admin.danger.confirmMessage', { slug: space.slug })}
        confirmLabel={t('admin.danger.delete')}
        danger
        requireText={space.slug}
        onConfirm={onConfirm}
      />
    </section>
  );
}
