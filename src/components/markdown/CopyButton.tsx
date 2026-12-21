import { Check, Copy } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { t } from '../../i18n/t';
import { copyText } from '../../lib/clipboard';
import { IconButton } from '../ui/IconButton';

type Status = 'idle' | 'copied' | 'failed';

export interface CopyButtonProps {
  text: string;
  className?: string;
}

/** Nút copy khối code (P4-03). Kết quả báo bằng vùng live cho trình đọc màn hình. */
export function CopyButton({ text, className }: CopyButtonProps) {
  const [status, setStatus] = useState<Status>('idle');
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  async function onCopy() {
    const ok = await copyText(text);
    setStatus(ok ? 'copied' : 'failed');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setStatus('idle'), 2000);
  }

  const label =
    status === 'copied'
      ? t('reader.code.copied')
      : status === 'failed'
        ? t('reader.code.copyFailed')
        : t('reader.code.copy');

  return (
    <>
      <IconButton
        label={label}
        size="sm"
        variant="secondary"
        className={className}
        icon={
          status === 'copied' ? (
            <Check className="size-4 text-success" aria-hidden="true" />
          ) : (
            <Copy className="size-4" aria-hidden="true" />
          )
        }
        onClick={() => void onCopy()}
      />
      <span role="status" className="sr-only">
        {status === 'idle' ? '' : label}
      </span>
    </>
  );
}
