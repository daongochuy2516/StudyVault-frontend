import { Check, X } from 'lucide-react';
import { cx } from '../../components/ui';
import { t } from '../../i18n/t';
import { optionLetter } from './engine';
import { QuizText } from './QuizText';
import type { PlayerQuestion, QuizOption } from './types';

type OptionState = 'idle' | 'selected' | 'correct' | 'wrong' | 'dim';

// Class viết nguyên chuỗi theo trạng thái (không ghép tên class). Đúng / sai luôn kèm icon ✓ / ✗
// để người mù màu vẫn phân biệt được (09 §5).
const CARD: Record<OptionState, string> = {
  idle: 'border-border bg-surface hover:border-muted hover:bg-surface-2',
  selected: 'border-accent bg-accent-soft',
  correct: 'border-success bg-success/10',
  wrong: 'border-danger bg-danger/10',
  dim: 'border-border bg-surface',
};

// Chữ cái là ô tô của phiếu trả lời trắc nghiệm (dấu riêng của StudyVault, giống paper/AnswerRow):
// tròn rỗng, chọn thì tô kín. Câu nhiều đáp án dùng ô vuông bo góc để vẫn đọc là checkbox.
const LETTER: Record<OptionState, string> = {
  idle: 'border-muted/40 bg-surface text-muted',
  selected: 'border-accent bg-accent text-accent-fg',
  correct: 'border-success bg-success text-bg',
  wrong: 'border-danger bg-danger text-bg',
  dim: 'border-muted/30 bg-surface text-muted',
};

export interface OptionListProps {
  /** Câu phiếu thi chưa mở đáp án (answer null): `reveal` không tô đúng / sai, chỉ lựa chọn. */
  question: Pick<PlayerQuestion, 'type' | 'answer'>;
  /** Phương án theo thứ tự hiển thị (đã trộn nếu phiên trộn). */
  options: readonly QuizOption[];
  /** Id các phương án người học đang chọn. */
  selected: readonly string[];
  /** Lộ đáp án: tô đúng / sai. */
  reveal: boolean;
  /** Bấm được không (màn xem lại, kho đáp án: không). */
  interactive: boolean;
  /** Luyện tập: câu đã chấm thì khoá, vẫn là nút (focus được) nhưng báo aria-disabled. */
  locked?: boolean;
  onSelect?: (optionId: string) => void;
  /** Tô sáng từ khớp (kho đáp án). */
  query?: string;
  /** Hiện nhãn "Bạn chọn" cạnh phương án đã chọn (màn xem lại). */
  markPicked?: boolean;
  labelledBy?: string;
}

function stateOf(id: string, picked: boolean, correct: Set<string>, reveal: boolean): OptionState {
  if (!reveal) return picked ? 'selected' : 'idle';
  if (correct.has(id)) return 'correct';
  return picked ? 'wrong' : 'dim';
}

/** Các phương án dạng thẻ lớn, đánh chữ A, B, C… (single / multiple / true_false). */
export function OptionList({
  question,
  options,
  selected,
  reveal,
  interactive,
  locked = false,
  onSelect,
  query,
  markPicked = false,
  labelledBy,
}: OptionListProps) {
  const multiple = question.type === 'multiple';
  const correct = new Set(
    question.type === 'short_text' || question.answer === null
      ? []
      : typeof question.answer === 'string'
        ? [question.answer]
        : question.answer,
  );
  const picked = new Set(selected);
  // Chưa có đáp án thì không có gì để tô: hiện như lúc chưa lộ (lựa chọn của người học).
  const marks = reveal && question.answer !== null;

  return (
    <div
      role={multiple ? 'group' : 'radiogroup'}
      aria-labelledby={labelledBy}
      className="flex flex-col gap-2"
    >
      {options.map((option, index) => {
        const isPicked = picked.has(option.id);
        const state = stateOf(option.id, isPicked, correct, marks);
        const letter = optionLetter(index);
        const content = (
          <>
            <span
              aria-hidden="true"
              className={cx(
                'flex size-8 shrink-0 items-center justify-center border-2 text-sm font-semibold transition-colors',
                multiple ? 'rounded-md' : 'rounded-full',
                LETTER[state],
              )}
            >
              {letter}
            </span>
            <span className="min-w-0 flex-1 pt-1">
              <span className="sr-only">{letter}. </span>
              <QuizText md={option.md} query={query} />
              {markPicked && isPicked && (
                <span className="mt-1 block text-xs font-medium text-muted">
                  {t('quiz.option.yourPick')}
                </span>
              )}
            </span>
            {state === 'correct' && (
              <span className="mt-1 flex shrink-0 items-center gap-1 text-success">
                <Check className="size-5" aria-hidden="true" />
                <span className="sr-only">{t('quiz.option.correct')}</span>
              </span>
            )}
            {state === 'wrong' && (
              <span className="mt-1 flex shrink-0 items-center gap-1 text-danger">
                <X className="size-5" aria-hidden="true" />
                <span className="sr-only">{t('quiz.option.wrong')}</span>
              </span>
            )}
          </>
        );
        const className = cx(
          'flex w-full min-h-14 items-start gap-3 rounded-xl border-2 p-3 text-left transition-colors',
          CARD[state],
          state === 'dim' ? 'opacity-70' : null,
        );
        if (!interactive) {
          return (
            <div key={option.id} className={className}>
              {content}
            </div>
          );
        }
        return (
          <button
            key={option.id}
            type="button"
            role={multiple ? 'checkbox' : 'radio'}
            aria-checked={isPicked}
            aria-disabled={locked || undefined}
            onClick={() => onSelect?.(option.id)}
            className={cx(className, locked ? 'cursor-default' : 'cursor-pointer')}
          >
            {content}
          </button>
        );
      })}
    </div>
  );
}
