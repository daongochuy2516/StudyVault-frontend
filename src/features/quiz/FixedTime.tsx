import { Timer } from 'lucide-react';
import { t } from '../../i18n/t';

/** Thời gian thi do người soạn cố định (D-68): thay cho hàng chọn phút ở màn Thiết lập. */
export function FixedTime({ minutes }: { minutes: number }) {
  return (
    <div data-testid="fixed-time" className="space-y-1">
      <p className="flex items-center gap-1.5 font-medium">
        <Timer className="size-4 shrink-0 text-accent" aria-hidden="true" />
        {t('examGrading.fixed.time', { n: minutes })}
      </p>
      <p className="text-sm text-muted">{t('examGrading.fixed.hint')}</p>
    </div>
  );
}
