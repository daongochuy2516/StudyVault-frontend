import { Copy } from 'lucide-react';
import { IconButton } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { useCopy } from './useCopy';

/** Một giá trị chỉ đọc (mã, link, mật khẩu) kèm nút copy, dùng ở màn "đã tạo xong". */
export function CopyRow({
  label,
  value,
  display,
  mono = false,
}: {
  label: string;
  value: string;
  /** Chuỗi hiển thị nếu khác chuỗi copy (mã mời hiện theo nhóm 4 ký tự nhưng copy nguyên mã). */
  display?: string;
  mono?: boolean;
}) {
  const copy = useCopy();
  return (
    <div>
      <div className="text-xs font-medium text-muted">{label}</div>
      <div className="mt-1 flex items-center gap-2 rounded-lg border border-border bg-surface-2 py-1 pr-1 pl-3">
        <span
          className={
            mono
              ? 'min-w-0 flex-1 font-mono text-sm break-all text-text select-all'
              : 'min-w-0 flex-1 text-sm break-all text-text select-all'
          }
        >
          {display ?? value}
        </span>
        <IconButton
          label={t('people.copyValue', { label })}
          icon={<Copy className="size-4" aria-hidden="true" />}
          size="sm"
          onClick={() => void copy(value)}
        />
      </div>
    </div>
  );
}
