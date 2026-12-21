import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { t } from '../../../i18n/t';
import { Button } from '../../ui/Button';

export interface ClearAllButtonProps {
  count: number;
  pending?: boolean;
  onConfirm: () => void;
}

/**
 * "Xoá mọi ghi chú của mục này" với bước xác nhận ngay tại chỗ (không mở Modal: Modal portal ra
 * <body>, không hiện khi trình đọc đang toàn màn hình thật).
 */
export function ClearAllButton({ count, pending, onConfirm }: ClearAllButtonProps) {
  const [asking, setAsking] = useState(false);
  if (count === 0) return null;
  if (!asking) {
    return (
      <Button
        size="sm"
        variant="ghost"
        icon={<Trash2 className="size-4" aria-hidden="true" />}
        onClick={() => setAsking(true)}
        className="text-danger"
      >
        {t('annot.panel.deleteAll')}
      </Button>
    );
  }
  return (
    <div role="alert" className="flex flex-col gap-2 text-sm">
      <p className="text-text">{t('annot.panel.deleteAllConfirm', { n: count })}</p>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="danger" loading={pending} onClick={onConfirm}>
          {t('annot.panel.deleteAllYes')}
        </Button>
        <Button size="sm" variant="ghost" disabled={pending} onClick={() => setAsking(false)}>
          {t('annot.note.cancel')}
        </Button>
      </div>
    </div>
  );
}
