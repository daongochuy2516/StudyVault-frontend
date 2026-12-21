import { ArrowUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import { IconButton } from '../../components/ui';
import { t } from '../../i18n/t';

/** Cuộn quá chừng này (px) thì hiện nút. */
const THRESHOLD = 800;

/** Nút lên đầu trang (L26) cho danh sách dài: Kho đáp án, Xem lại. Dưới 640px nằm trên BottomNav. */
export function BackToTop() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let frame = 0;
    function onScroll() {
      if (frame) return;
      frame = window.requestAnimationFrame(() => {
        frame = 0;
        setVisible(window.scrollY > THRESHOLD);
      });
    }
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, []);

  if (!visible) return null;
  return (
    <div className="fixed bottom-[calc(4.5rem+env(safe-area-inset-bottom))] right-4 z-30 sm:bottom-6 sm:right-6">
      <IconButton
        label={t('quiz.backToTop')}
        variant="secondary"
        className="shadow-lg"
        icon={<ArrowUp className="size-5" aria-hidden="true" />}
        onClick={() => {
          const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
          window.scrollTo({ top: 0, behavior: reduce ? 'auto' : 'smooth' });
        }}
      />
    </div>
  );
}
