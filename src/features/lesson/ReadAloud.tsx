import { Pause, Play, Square, Volume2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button, IconButton, cx } from '../../components/ui';
import { getIntlLocale } from '../../i18n/locale';
import { t } from '../../i18n/t';
import {
  buildQueue,
  extractBlocks,
  queueStartFor,
  rangeFor,
  SPEECH_RATES,
  type SpeechBlock,
  type SpeechChunk,
} from './speech';
import { useSpeech } from './useSpeech';

/** Tên highlight của CSS Custom Highlight API (tô câu đang đọc). */
export const SPEECH_HIGHLIGHT = 'sv-speech';
/** Thuộc tính đánh dấu khối đang đọc khi trình duyệt không có CSS.highlights. */
export const SPEAKING_ATTR = 'data-sv-speaking';

// Màu theo token (CSP cho phép style nội tuyến). ::highlight chỉ nhận vài thuộc tính màu.
const SPEECH_CSS = `::highlight(${SPEECH_HIGHLIGHT}){background-color:var(--accent-soft);color:var(--text);}
[${SPEAKING_ATTR}]{background-color:var(--accent-soft);border-radius:0.375rem;}`;

type HighlightRegistry = {
  set: (name: string, h: unknown) => void;
  delete: (name: string) => void;
};
type HighlightCtor = new (...ranges: Range[]) => unknown;

function highlightApi(): { registry: HighlightRegistry; Highlight: HighlightCtor } | null {
  const css = (globalThis as { CSS?: { highlights?: HighlightRegistry } }).CSS;
  const Highlight = (globalThis as { Highlight?: HighlightCtor }).Highlight;
  return css?.highlights && Highlight ? { registry: css.highlights, Highlight } : null;
}

function prefersReducedMotion(): boolean {
  return typeof window.matchMedia === 'function'
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;
}

function formatRate(rate: number): string {
  return `${rate.toLocaleString(getIntlLocale())}×`;
}

export interface ReadAloudBarProps {
  /** Thân bài đang hiển thị (đọc chữ từ DOM, đúng như người đọc thấy). */
  article: HTMLElement;
  /** Slug heading đang xem lúc mở: đọc từ mục này. */
  startHeading: string | null;
  rate: number;
  onRate: (rate: number) => void;
  onClose: () => void;
  className?: string;
}

/**
 * Thanh đọc to (P6-15): tự đọc từ mục đang xem khi mở; tạm dừng / đọc tiếp, đổi tốc độ, dừng
 * (đóng thanh). Câu đang đọc được tô (CSS Highlight API, không có thì tô cả khối) và cuộn vào tầm
 * nhìn. Đóng thanh / rời trang / ẩn tab là dừng đọc.
 */
export function ReadAloudBar({
  article,
  startHeading,
  rate,
  onRate,
  onClose,
  className,
}: ReadAloudBarProps) {
  const speech = useSpeech(rate);
  const plan = useMemo<{ blocks: SpeechBlock[]; queue: SpeechChunk[] }>(() => {
    const blocks = extractBlocks(article);
    return { blocks, queue: buildQueue(blocks) };
  }, [article]);
  const { start } = speech;
  const texts = useMemo(() => plan.queue.map((c) => c.text), [plan]);
  const startIndex = useMemo(
    () => queueStartFor(plan.queue, plan.blocks, startHeading),
    [plan, startHeading],
  );
  // Chỗ bắt đầu chốt lúc mở thanh: heading đang xem đổi theo lúc cuộn đọc thì không đọc lại.
  const [opening] = useState(() => ({ texts, from: startIndex }));

  // Mở thanh = bắt đầu đọc, từ heading đang xem. Không chặn bằng cờ "đã bắt đầu": StrictMode
  // (dev) gỡ rồi gắn lại effect, cleanup của useSpeech cancel() câu đầu, phải start lại.
  useEffect(() => {
    start(opening.texts, opening.from);
  }, [start, opening]);

  // Tô câu đang đọc, cuộn tới nếu khuất.
  const current = speech.index >= 0 ? plan.queue[speech.index] : undefined;
  useEffect(() => {
    if (!current) return;
    const block = plan.blocks[current.block];
    if (!block) return;
    const api = highlightApi();
    const range = api ? rangeFor(block, current.start, current.end) : null;
    if (api && range) api.registry.set(SPEECH_HIGHLIGHT, new api.Highlight(range));
    else block.element.setAttribute(SPEAKING_ATTR, '');
    const rect = block.element.getBoundingClientRect();
    if (rect.top < 80 || rect.bottom > window.innerHeight - 120) {
      block.element.scrollIntoView({
        block: 'center',
        behavior: prefersReducedMotion() ? 'auto' : 'smooth',
      });
    }
    return () => {
      api?.registry.delete(SPEECH_HIGHLIGHT);
      block.element.removeAttribute(SPEAKING_ATTR);
    };
  }, [current, plan]);

  const playing = speech.status === 'playing';
  const paused = speech.status === 'paused';
  const finished = speech.ended;
  // Dừng giữa chừng (ẩn tab, lỗi máy đọc): không còn gì để resume(), "Đọc tiếp" = đọc lại hàng đợi
  // từ câu đang đọc lúc dừng.
  const resumeAt = speech.stoppedAt >= 0 ? speech.stoppedAt : startIndex;
  const shownIndex = speech.index >= 0 ? speech.index : resumeAt;
  const rates: readonly number[] = SPEECH_RATES;
  const nextRate = rates[(rates.indexOf(rate) + 1) % rates.length] ?? 1;

  const restart = () => start(texts, startIndex);
  const playOrResume = () => {
    if (playing) speech.pause();
    else if (paused) speech.resume();
    else start(texts, resumeAt);
  };

  return (
    <div
      role="region"
      aria-label={t('readAloud.region')}
      data-read-aloud=""
      className={cx(
        'fixed inset-x-2 z-40 mx-auto flex max-w-xl flex-col gap-1 rounded-xl border border-border bg-surface p-2 shadow-lg sm:inset-x-4 print:hidden',
        className,
      )}
    >
      <style>{SPEECH_CSS}</style>
      <div className="flex items-center gap-1">
        <Volume2 className="mx-1 size-5 shrink-0 text-accent" aria-hidden="true" />
        <p className="min-w-0 flex-1 truncate text-sm text-muted" aria-live="polite">
          {plan.queue.length === 0
            ? t('readAloud.nothing')
            : finished
              ? t('readAloud.finished')
              : t('readAloud.progress', {
                  current: Math.min(plan.queue.length, Math.max(0, shownIndex) + 1),
                  total: plan.queue.length,
                })}
        </p>
        <Button
          size="sm"
          variant="ghost"
          aria-label={t('readAloud.rate', { rate: formatRate(rate) })}
          data-tooltip={t('readAloud.rateNext', { rate: formatRate(nextRate) })}
          onClick={() => onRate(nextRate)}
          className="min-w-14 tabular-nums max-sm:h-11"
        >
          {formatRate(rate)}
        </Button>
        {finished ? (
          <IconButton
            label={t('readAloud.restart')}
            icon={<Play className="size-5" aria-hidden="true" />}
            disabled={plan.queue.length === 0}
            onClick={restart}
          />
        ) : (
          <IconButton
            label={playing ? t('readAloud.pause') : t('readAloud.resume')}
            icon={
              playing ? (
                <Pause className="size-5" aria-hidden="true" />
              ) : (
                <Play className="size-5" aria-hidden="true" />
              )
            }
            disabled={plan.queue.length === 0}
            onClick={playOrResume}
          />
        )}
        <IconButton
          label={t('readAloud.stop')}
          icon={<Square className="size-5" aria-hidden="true" />}
          onClick={() => {
            speech.stop();
            onClose();
          }}
        />
      </div>
      {speech.noVietnameseVoice && (
        <p role="status" className="px-1 text-xs text-warning">
          {t('readAloud.noVoice')}
        </p>
      )}
    </div>
  );
}
