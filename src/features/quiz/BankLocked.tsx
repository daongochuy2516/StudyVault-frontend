import { ArrowLeft, Lock } from 'lucide-react';
import { Button, EmptyState } from '../../components/ui';
import { t } from '../../i18n/t';

export interface BankLockedProps {
  onResume: () => void;
  onBack: () => void;
}

/** Thay cho Kho đáp án khi đang thi thử dở: không lộ đáp án / giải thích giữa giờ thi. */
export function BankLocked({ onResume, onBack }: BankLockedProps) {
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="ghost"
          size="sm"
          onClick={onBack}
          icon={<ArrowLeft className="size-4" aria-hidden="true" />}
        >
          {t('quiz.bank.back')}
        </Button>
        <h1 className="text-xl font-semibold">{t('quiz.bank.title')}</h1>
      </div>
      <EmptyState
        icon={<Lock className="size-6" aria-hidden="true" />}
        title={t('quiz.bank.lockedTitle')}
        body={t('quiz.bank.lockedBody')}
        action={<Button onClick={onResume}>{t('quiz.resume.continue')}</Button>}
      />
    </div>
  );
}
