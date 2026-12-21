import { FileDown } from 'lucide-react';
import { AI_INSTRUCTIONS_FILE, buildAgentInstructions } from '../../../ai/instructions';
import { Button, useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { downloadText } from '../../quiz/util';

/** Nút tải `studyvault-ai-instructions.md`: file hướng dẫn chung cho mọi trợ lý AI (P3-20, D-54). */
export function InstructionsDownload({ className }: { className?: string }) {
  const notify = useNotify();
  const onDownload = () => {
    const ok = downloadText(AI_INSTRUCTIONS_FILE, buildAgentInstructions(), 'text/markdown');
    if (!ok) notify.error(t('import.project.downloadFailed'));
  };
  return (
    <Button
      variant="secondary"
      className={className ?? 'w-fit'}
      icon={<FileDown className="size-4" aria-hidden="true" />}
      onClick={onDownload}
    >
      {t('importFormats.instructions.download')}
    </Button>
  );
}
