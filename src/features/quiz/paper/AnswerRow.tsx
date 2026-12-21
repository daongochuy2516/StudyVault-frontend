import { ChevronDown, CircleCheck, CircleMinus, CircleX, FileText } from 'lucide-react';
import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { Button, cx } from '../../../components/ui';
import { inputClass } from '../../../components/ui/fieldStyles';
import { t } from '../../../i18n/t';
import { acceptedAnswers } from '../answers';
import { correctOptionIds, optionLetter, type Choice, type GradeResult } from '../engine';
import { QuizText } from '../QuizText';
import { isKeyed, type PlayerQuestion } from '../types';

export interface AnswerRowProps {
  question: PlayerQuestion;
  /** Nhãn in trên đề ("12", "1a"). */
  label: string;
  /** Trang của câu trong file đề; null = không ghi. */
  page: number | null;
  choice: Choice | undefined;
  /** Không sửa được: câu đã chấm khi luyện tập, hoặc đang xem lại. */
  locked: boolean;
  /** Kết quả hiện cạnh câu (luyện tập đã chấm, xem lại có chi tiết); null = không hiện. */
  result: GradeResult | null;
  /** Hiện đáp án đúng (vòng xanh), đáp án tự luận và giải thích. Chỉ khi câu có đáp án. */
  showKey: boolean;
  onSelect?: (optionId: string) => void;
  onText?: (text: string) => void;
  /** Luyện tập: câu chọn nhiều / tự luận chấm khi bấm "Kiểm tra". */
  onCheck?: () => void;
  onPage?: (page: number) => void;
}

const RESULT_ICON = {
  correct: { Icon: CircleCheck, tone: 'text-success', key: 'paperExam.sheet.correct' },
  wrong: { Icon: CircleX, tone: 'text-danger', key: 'paperExam.sheet.wrong' },
  blank: { Icon: CircleMinus, tone: 'text-warning', key: 'paperExam.sheet.blank' },
} as const;

/** Chữ trên ô tròn: A, B, C… theo thứ tự in trên đề; đúng / sai: Đ / S. */
function bubbleText(question: PlayerQuestion, index: number): { short: string; label: string } {
  if (question.type === 'true_false') {
    return index === 0
      ? { short: t('paperExam.sheet.true'), label: t('paperExam.sheet.trueLabel') }
      : { short: t('paperExam.sheet.false'), label: t('paperExam.sheet.falseLabel') };
  }
  const letter = optionLetter(index);
  return { short: letter, label: letter };
}

function bubbleClass(picked: boolean, correct: boolean | null, showKey: boolean): string {
  if (showKey && correct !== null) {
    if (picked) {
      return correct ? 'border-success bg-success text-bg' : 'border-danger bg-danger text-bg';
    }
    if (correct)
      return 'border-success bg-surface text-success ring-2 ring-success ring-offset-2 ring-offset-surface';
  }
  if (picked) return 'border-accent bg-accent text-accent-fg';
  return 'border-border bg-surface text-text';
}

/**
 * Một dòng của phiếu trả lời: nhãn câu, nút trang (nhảy trình xem PDF), các ô tròn theo thứ tự phương
 * án in trên đề (không bao giờ theo thứ tự đã trộn). Câu một đáp án / đúng sai là radiogroup, câu chọn
 * nhiều là nhóm nút bật / tắt (aria-pressed); trong nhóm chỉ một ô nhận Tab, phím mũi tên chuyển ô
 * (không tô), Space / Enter tô, Delete / Backspace xoá ô đã tô. Space / Enter trên ô radio đã tô không
 * làm gì (radio không tự bỏ chọn: bấm Enter hai lần không được xoá mất câu). Câu tự luận là một ô nhập.
 */
export function AnswerRow({
  question,
  label,
  page,
  choice,
  locked,
  result,
  showKey: showKeyProp,
  onSelect,
  onText,
  onCheck,
  onPage,
}: AnswerRowProps) {
  const [open, setOpen] = useState(false);
  const bubbles = useRef<(HTMLButtonElement | null)[]>([]);
  const explanationId = useId();
  const labelId = useId();
  const keyed = isKeyed(question);
  const showKey = showKeyProp && keyed;
  const correctIds = showKey ? new Set(correctOptionIds(question)) : null;
  const picked = new Set(
    choice === undefined || question.type === 'short_text'
      ? []
      : typeof choice === 'string'
        ? [choice]
        : choice,
  );
  const multiple = question.type === 'multiple';
  const shortText = question.type === 'short_text';
  const groupLabel = multiple
    ? t('paperExam.sheet.multiple', { label })
    : t('paperExam.sheet.question', { label });

  // Ô nhận Tab: ô đã tô đầu tiên, không thì ô đầu.
  const firstPicked = question.options.findIndex((o) => picked.has(o.id));
  const tabbable = firstPicked >= 0 ? firstPicked : 0;

  function onBubbleKey(e: KeyboardEvent<HTMLButtonElement>, index: number) {
    const option = question.options[index];
    const isPicked = option !== undefined && picked.has(option.id);
    if (e.key === ' ' || e.key === 'Enter') {
      // Chặn kích hoạt (click) của nút: radio đã chọn không bỏ chọn bằng phím.
      if (!multiple && isPicked) e.preventDefault();
      return;
    }
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      if (!locked && isPicked && option) onSelect?.(option.id);
      return;
    }
    const count = question.options.length;
    let target: number | null = null;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') target = (index + 1) % count;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') target = (index - 1 + count) % count;
    else if (e.key === 'Home') target = 0;
    else if (e.key === 'End') target = count - 1;
    if (target === null) return;
    e.preventDefault();
    bubbles.current[target]?.focus();
  }

  const icon = result ? RESULT_ICON[result] : null;
  const explanation = showKey ? question.explanation_md?.trim() : undefined;
  const needsCheck = (multiple || shortText) && !locked && onCheck !== undefined;
  const text = typeof choice === 'string' ? choice : '';

  return (
    <li
      data-testid="answer-row"
      data-question={question.id}
      data-result={result ?? undefined}
      className="rounded-xl border border-border bg-surface px-2 py-1.5 sm:px-3"
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5">
        <span
          id={labelId}
          className="min-w-14 shrink-0 whitespace-nowrap text-sm font-semibold text-text"
        >
          <span aria-hidden="true">{t('paperExam.sheet.rowLabel', { label })}</span>
          <span className="sr-only">{t('paperExam.sheet.question', { label })}</span>
        </span>
        {page !== null && onPage && (
          <button
            type="button"
            onClick={() => onPage(page)}
            aria-label={t('paperExam.sheet.goPage', { label, page })}
            data-tooltip={t('paperExam.sheet.goPage', { label, page })}
            className="inline-flex h-11 shrink-0 items-center gap-1 rounded-md px-1.5 text-xs text-muted hover:bg-surface-2 hover:text-text sm:h-8"
          >
            <FileText className="size-3.5" aria-hidden="true" />
            {t('paperExam.sheet.page', { page })}
          </button>
        )}
        {shortText ? (
          <input
            type="text"
            value={text}
            readOnly={locked}
            aria-label={t('paperExam.sheet.textLabel', { label })}
            placeholder={locked ? undefined : t('paperExam.sheet.textPlaceholder')}
            onChange={(e) => onText?.(e.target.value)}
            maxLength={500}
            autoComplete="off"
            spellCheck={false}
            className={cx(
              inputClass,
              'h-11 min-w-0 flex-1 basis-40 sm:h-9',
              locked && 'bg-surface-2',
            )}
          />
        ) : (
          <div
            role={multiple ? 'group' : 'radiogroup'}
            aria-label={groupLabel}
            aria-readonly={!multiple && locked ? true : undefined}
            className="flex flex-wrap items-center gap-1.5"
          >
            {question.options.map((o, i) => {
              const isPicked = picked.has(o.id);
              const correct = correctIds ? correctIds.has(o.id) : null;
              const { short, label: name } = bubbleText(question, i);
              return (
                <button
                  key={o.id}
                  ref={(el) => {
                    bubbles.current[i] = el;
                  }}
                  type="button"
                  role={multiple ? undefined : 'radio'}
                  aria-checked={multiple ? undefined : isPicked}
                  aria-pressed={multiple ? isPicked : undefined}
                  aria-disabled={locked || undefined}
                  tabIndex={i === tabbable ? 0 : -1}
                  onKeyDown={(e) => onBubbleKey(e, i)}
                  onClick={() => {
                    if (!locked) onSelect?.(o.id);
                  }}
                  data-correct={correct === true ? 'true' : undefined}
                  className={cx(
                    'inline-flex size-11 shrink-0 items-center justify-center rounded-full border-2 text-sm font-semibold transition-colors sm:size-9',
                    bubbleClass(isPicked, correct, showKey),
                    !locked && !isPicked && 'hover:bg-surface-2',
                    locked && 'cursor-default',
                  )}
                >
                  <span aria-hidden="true">{short}</span>
                  <span className="sr-only">
                    {name}
                    {correct === true ? `, ${t('paperExam.sheet.correctOption')}` : ''}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {icon && (
          <span
            className={cx('ml-auto inline-flex shrink-0 items-center gap-1 text-xs', icon.tone)}
          >
            <icon.Icon className="size-4" aria-hidden="true" />
            <span className="sr-only sm:not-sr-only">{t(icon.key)}</span>
          </span>
        )}
      </div>
      {(needsCheck || (showKey && shortText) || explanation) && (
        <div className="mt-1.5 flex flex-wrap items-center gap-2 pl-0 sm:pl-16">
          {needsCheck && (
            <Button
              size="sm"
              variant="secondary"
              onClick={onCheck}
              disabled={shortText ? text.trim() === '' : picked.size === 0}
            >
              {t('quiz.play.check')}
            </Button>
          )}
          {showKey && shortText && keyed && (
            <span className="min-w-0 break-words text-sm text-success">
              {t('paperExam.sheet.answer', { answer: acceptedAnswers(question).join(' / ') })}
            </span>
          )}
          {explanation && (
            <button
              type="button"
              aria-expanded={open}
              aria-controls={explanationId}
              aria-describedby={labelId}
              onClick={() => setOpen((v) => !v)}
              className="inline-flex h-11 items-center gap-1 rounded-md px-2 text-sm text-accent hover:bg-surface-2 sm:h-8"
            >
              {t('paperExam.sheet.explanation')}
              <ChevronDown
                className={cx('size-4 transition-transform', open && 'rotate-180')}
                aria-hidden="true"
              />
            </button>
          )}
        </div>
      )}
      {explanation && (
        <div
          id={explanationId}
          hidden={!open}
          className="mt-1.5 rounded-lg bg-surface-2 p-3 sm:ml-16"
        >
          {open && <QuizText md={explanation} />}
        </div>
      )}
    </li>
  );
}
