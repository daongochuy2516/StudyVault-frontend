import { Clock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { cx } from '../../components/ui';
import { t } from '../../i18n/t';
import { elapsedSec, remainingSec, type Session } from './engine';
import { formatDuration } from './util';

export interface QuizTimerProps {
  session: Session;
  /** Thi có giờ và đã hết giờ: gọi một lần để nộp tự động. */
  onTimeUp: () => void;
}

/** Nhóm thông báo cho trình đọc màn hình: mỗi 5 phút, và lúc còn 1 phút (09 §7). */
function announcement(remaining: number | null): string {
  if (remaining === null || remaining <= 0) return '';
  if (remaining <= 60) return t('quiz.timer.lastMinute');
  return t('quiz.timer.remainingMin', { n: Math.ceil(remaining / 300) * 5 });
}

/**
 * Đồng hồ của màn làm bài: thi có giờ thì đếm ngược, còn lại đếm thời gian đã làm. Tự tick
 * mỗi giây trong component riêng để cả màn (và lưới câu) không phải render lại theo đồng hồ.
 */
export function QuizTimer({ session, onTimeUp }: QuizTimerProps) {
  const [now, setNow] = useState(() => Date.now());
  const onTimeUpRef = useRef(onTimeUp);
  useEffect(() => {
    onTimeUpRef.current = onTimeUp;
  });

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const remaining = remainingSec(session, now);
  const timeUp = remaining !== null && remaining <= 0;
  useEffect(() => {
    if (timeUp) onTimeUpRef.current();
  }, [timeUp]);

  const shown = remaining ?? elapsedSec(session, now);
  const urgent = remaining !== null && remaining <= 60;

  return (
    <div
      className={cx(
        'flex h-11 items-center gap-1.5 rounded-lg px-2 font-mono text-sm tabular-nums sm:h-9',
        urgent ? 'bg-danger/15 font-semibold text-danger' : 'text-muted',
      )}
      data-tooltip={remaining !== null ? t('quiz.timer.remaining') : t('quiz.timer.elapsed')}
    >
      <Clock className="size-4" aria-hidden="true" />
      <span className="sr-only">
        {remaining !== null ? t('quiz.timer.remaining') : t('quiz.timer.elapsed')}:{' '}
      </span>
      <span data-testid="quiz-timer">{formatDuration(shown)}</span>
      <span className="sr-only" aria-live="polite">
        {announcement(remaining)}
      </span>
    </div>
  );
}
