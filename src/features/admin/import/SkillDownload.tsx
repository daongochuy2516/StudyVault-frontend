import { PackageOpen } from 'lucide-react';
import { useState } from 'react';
import { usePromptOverrides } from '../../../api/prompts';
import { useAccountIdentity } from '../../../auth/AuthContext';
import { Button, useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';

/** Lưu mảng byte thành file tải về. Trình duyệt không hỗ trợ object URL → false. */
export function downloadBytes(filename: string, bytes: Uint8Array, type: string): boolean {
  if (typeof URL.createObjectURL !== 'function') return false;
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
  return true;
}

/**
 * Nút "Tải Claude Skill (.zip)" (P6-25, 08 §5): gói mẫu prompt (kèm bản admin sửa, nếu có), đặc tả
 * SVQF / SVLF và ví dụ thành một Skill để tải lên claude.ai. Code dựng zip (fflate) tải lười khi bấm.
 * Đọc bản ghi đè lỗi / chưa có quyền → dùng mẫu trong code.
 */
export function SkillDownload({ className }: { className?: string }) {
  const notify = useNotify();
  const isAccount = useAccountIdentity() !== null;
  const overrides = usePromptOverrides({ enabled: isAccount });
  const [busy, setBusy] = useState(false);
  const waiting = isAccount && overrides.isPending && overrides.fetchStatus === 'fetching';

  const onDownload = async () => {
    setBusy(true);
    try {
      const { buildSkillZip, SKILL_ZIP_FILE } = await import('../../../ai/skill');
      const zip = await buildSkillZip(overrides.data ?? []);
      if (!downloadBytes(SKILL_ZIP_FILE, zip, 'application/zip')) {
        notify.error(t('skill.downloadFailed'));
      }
    } catch {
      notify.error(t('skill.downloadFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Button
      variant="secondary"
      className={className ?? 'w-fit'}
      icon={<PackageOpen className="size-4" aria-hidden="true" />}
      loading={busy || waiting}
      onClick={() => void onDownload()}
    >
      {t('skill.download')}
    </Button>
  );
}
