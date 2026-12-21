import { FileDown } from 'lucide-react';
import { buildClaudeInstructions, CLAUDE_INSTRUCTIONS_FILE } from '../../../ai/instructions';
import { Button, useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { downloadText } from '../../quiz/util';

/** Nút tải `studyvault-claude-instructions.md` cho Claude Project (P3-20). */
export function InstructionsDownload({ className }: { className?: string }) {
  const notify = useNotify();
  const onDownload = () => {
    const ok = downloadText(CLAUDE_INSTRUCTIONS_FILE, buildClaudeInstructions(), 'text/markdown');
    if (!ok) notify.error(t('import.project.downloadFailed'));
  };
  return (
    <Button
      variant="secondary"
      className={className ?? 'w-fit'}
      icon={<FileDown className="size-4" aria-hidden="true" />}
      onClick={onDownload}
    >
      {t('import.project.download')}
    </Button>
  );
}
