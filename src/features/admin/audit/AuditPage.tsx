import { t } from '../../../i18n/t';
import { PageHeader } from '../people/PageHeader';
import { AuditLog } from './AuditLog';

/** /admin/audit (P6-03, D-43): toàn bộ nhật ký thao tác, chỉ admin (route và RLS). */
export default function AuditPage() {
  return (
    <div className="space-y-5">
      <PageHeader title={t('audit.title')} subtitle={t('audit.intro')} />
      <AuditLog />
    </div>
  );
}
