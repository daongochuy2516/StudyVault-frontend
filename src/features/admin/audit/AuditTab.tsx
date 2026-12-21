import type { SpaceTabProps } from '../spaces/tabs';
import { t } from '../../../i18n/t';
import { AuditLog } from './AuditLog';

/** Tab "Nhật ký" của trang sửa không gian: nhật ký của riêng không gian này (RLS can_edit_space). */
export function AuditTab({ space }: SpaceTabProps) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-muted">{t('audit.tabIntro')}</p>
      <AuditLog spaceId={space.id} />
    </div>
  );
}
