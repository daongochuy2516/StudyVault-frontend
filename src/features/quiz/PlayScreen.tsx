import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleCheck,
  CircleX,
  Flag,
  LayoutGrid,
  LogOut,
  Send,
  SkipForward,
} from 'lucide-react';
import { useCallback, useEffect, useId, useMemo, useRef, useState, type FormEvent } from 'react';
import {
  Badge,
  Button,
  ConfirmDialog,
  IconButton,
  Modal,
  ScrollArea,
  TextField,
  cx,
  useMediaQuery,
} from '../../components/ui';
import { t } from '../../i18n/t';
import { correctAnswerLabel, pickedIds } from './answers';
import {
  check,
  currentQuestionId,
  displayOptions,
  goto,
  grade,
  isBlank,
  isLocked,
  liveStats,
  next,
  prev,
  select,
  toggleFlag,
  answer as setAnswer,
  type Session,
} from './engine';
import { OptionList } from './OptionList';
import { QuestionGrid, type GridCell } from './QuestionGrid';
import { QuizText } from './QuizText';
import { MAX_TEXT_CHOICE } from './progress/payload';
import { isStrictOpen } from './exam/examSession';
import { UnsavedNotice } from './exam/UnsavedNotice';
import { QuizTimer } from './QuizTimer';
import { isKeyed, type PlayerQuestion, type PlayerQuiz } from './types';
import { isDialogOpen, isTypingTarget } from './util';

/** Từ 1024px lưới câu nằm ở cột phải; nhỏ hơn thì mở bằng nút (bottom sheet dưới 640px). */
const WIDE_QUERY = '(min-width: 64rem)';

const OPTION_KEYS = 'abcdeghij'; // bỏ "f": phím F là đánh dấu

export interface PlayScreenProps {
  /** Quiz có đáp án (luyện tập) hoặc phiếu thi (bài thi chấm trên máy chủ, không có đáp án). */
  quiz: PlayerQuiz;
  /** Tên mục (tiêu đề trang cho trình đọc màn hình). */
  title: string;
  session: Session;
  questionsById: ReadonlyMap<string, PlayerQuestion>;
  sectionTitles: ReadonlyMap<string, string>;
  onChange: (fn: (s: Session) => Session) => void;
  onFinish: (timedOut: boolean) => void;
  onExit: () => void;
  /** Đồng hồ về 0; không truyền = nộp luôn. */
  onTimeUp?: () => void;
  /** Bài thi cố định thời gian: câu trả lời mới chưa lưu được lên server. */
  unsaved?: boolean;
}

function gridCells(session: Session, questionsById: ReadonlyMap<string, PlayerQuestion>) {
  const practice = session.config.mode === 'practice';
  const flagged = new Set(session.flagged);
  const skipped = new Set(session.skipped);
  return session.questionOrder.map((qid): GridCell => {
    const choice = session.answers[qid];
    let status: GridCell['status'] = isBlank(choice) ? 'empty' : 'answered';
    if (practice && session.checked[qid]) {
      const q = questionsById.get(qid);
      if (skipped.has(qid) || !q || !isKeyed(q)) status = 'skipped';
      else status = grade(q, choice) === 'correct' ? 'correct' : 'wrong';
    }
    return { status, flagged: flagged.has(qid) };
  });
}

export function PlayScreen({
  quiz,
  title,
  session,
  questionsById,
  sectionTitles,
  onChange,
  onFinish,
  onExit,
  onTimeUp,
  unsaved = false,
}: PlayScreenProps) {
  const wide = useMediaQuery(WIDE_QUERY, false);
  const [gridOpen, setGridOpen] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [confirmSubmit, setConfirmSubmit] = useState(false);
  const cardRef = useRef<HTMLDivElement>(null);
  const asideRef = useRef<HTMLElement>(null);
  const currentCellRef = useRef<HTMLButtonElement>(null);
  const stemId = useId();

  const practice = session.config.mode === 'practice';
  const total = session.questionOrder.length;
  const qid = currentQuestionId(session);
  const question = qid ? questionsById.get(qid) : undefined;
  const isLast = session.current >= total - 1;
  const stats = useMemo(() => liveStats(session, quiz), [session, quiz]);
  const cells = useMemo(() => gridCells(session, questionsById), [session, questionsById]);
  const unanswered = stats.total - stats.answered;

  // Đổi câu: đưa đầu thẻ câu hỏi vào khung nhìn nếu đã cuộn quá.
  const currentIndex = session.current;
  const shownIndex = useRef(currentIndex);
  useEffect(() => {
    if (shownIndex.current === currentIndex) return;
    shownIndex.current = currentIndex;
    const el = cardRef.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top;
    if (top < 0) window.scrollTo({ top: Math.max(0, window.scrollY + top - 140) });
  }, [currentIndex]);

  const options = question ? displayOptions(session, question) : [];
  const choice = qid ? session.answers[qid] : undefined;
  const locked = qid ? isLocked(session, qid) : false;
  const revealed = practice && locked;
  const flagged = qid ? session.flagged.includes(qid) : false;
  const needsCheck =
    question !== undefined && (question.type === 'multiple' || question.type === 'short_text');

  const requestFinish = useCallback(() => {
    if (session.config.mode === 'exam' || unanswered > 0) setConfirmSubmit(true);
    else onFinish(false);
  }, [session.config.mode, unanswered, onFinish]);

  const jump = useCallback(
    (index: number) => {
      onChange((s) => goto(s, index));
      setGridOpen(false);
    },
    [onChange],
  );

  function pick(optionId: string) {
    if (!question) return;
    onChange((s) => select(s, question, optionId));
  }

  const primaryChecks = practice && !locked && needsCheck && !isBlank(choice);
  /** Nút chính đang là "Nộp bài" (câu cuối, không còn gì để kiểm tra). */
  const primaryFinishes = !primaryChecks && isLast && (!practice || locked);

  /** Nút chính / phím Enter: Kiểm tra → Tiếp → Nộp bài. */
  function primary() {
    if (!qid) return;
    if (primaryChecks) {
      onChange((s) => check(s, qid));
      return;
    }
    if (primaryFinishes) {
      requestFinish();
      return;
    }
    onChange(next);
  }

  let primaryLabel: string;
  let primaryIcon = <ArrowRight className="size-4" aria-hidden="true" />;
  if (practice && !locked && needsCheck && !isBlank(choice)) {
    primaryLabel = t('quiz.play.check');
    primaryIcon = <Check className="size-4" aria-hidden="true" />;
  } else if (practice && !locked && isBlank(choice)) {
    primaryLabel = t('quiz.play.skip');
    primaryIcon = <SkipForward className="size-4" aria-hidden="true" />;
  } else if (isLast) {
    // Cùng tên với nút kết thúc trên thanh trên: luyện tập "Kết thúc", thi thử "Nộp bài" (L10).
    primaryLabel = practice ? t('quiz.play.end') : t('quiz.play.submit');
    primaryIcon = <Send className="size-4" aria-hidden="true" />;
  } else {
    primaryLabel = t('quiz.play.next');
  }

  function openJump() {
    if (wide) {
      asideRef.current
        ?.querySelector<HTMLButtonElement>(`[data-grid-index="${session.current}"]`)
        ?.focus();
    } else {
      setGridOpen(true);
    }
  }

  // Phím tắt (L11). Đọc hàm mới nhất qua ref để chỉ gắn listener một lần.
  const onKeyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    onKeyRef.current = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.isComposing) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'k') {
        if (isDialogOpen()) return;
        e.preventDefault();
        openJump();
        return;
      }
      if (mod || e.altKey || isDialogOpen() || isTypingTarget(e.target)) return;
      // Giữ phím: chỉ cho lùi câu lặp lại. Giữ → / Enter ở luyện tập sẽ chốt (lộ đáp án) hàng loạt câu.
      if (e.repeat && e.key !== 'ArrowLeft') return;
      const key = e.key.toLowerCase();
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onChange(prev);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        if (isLast) {
          if (!practice || locked) requestFinish();
          else onChange(next);
        } else onChange(next);
      } else if (e.key === 'Enter') {
        // Enter trên phương án chưa chọn: để trình duyệt bấm (chọn phương án đó, như Space).
        // Trên phương án đã chọn / câu đã khoá (vừa bấm chuột xong focus còn ở đó): "kiểm tra /
        // câu tiếp". Trên nút / link khác thì để trình duyệt bấm nút đó, tránh chạy hai lần.
        const el = e.target instanceof Element ? e.target : null;
        const onOption = el?.closest('[role="radio"], [role="checkbox"]');
        if (onOption) {
          if (!locked && onOption.getAttribute('aria-checked') !== 'true') return;
        } else if (el?.closest('button, a, [role="button"]')) return;
        e.preventDefault();
        primary();
      } else if (key === 'f') {
        e.preventDefault();
        if (qid) onChange((s) => toggleFlag(s, qid));
      } else if (question && question.type !== 'short_text') {
        let index = -1;
        if (/^[1-9]$/.test(e.key)) index = Number(e.key) - 1;
        else if (key.length === 1 && OPTION_KEYS.includes(key)) {
          index = key.charCodeAt(0) - 97;
        }
        const option = options[index];
        if (option) {
          e.preventDefault();
          pick(option.id);
        }
      }
    };
  });
  useEffect(() => {
    const handler = (e: KeyboardEvent) => onKeyRef.current(e);
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, []);

  function onShortTextSubmit(e: FormEvent) {
    e.preventDefault();
    primary();
  }

  const keyedQuestion = question && isKeyed(question) ? question : undefined;
  const result = keyedQuestion && revealed ? grade(keyedQuestion, choice) : null;
  const skipped = qid ? session.skipped.includes(qid) : false;

  const grid = (
    <QuestionGrid
      cells={cells}
      current={session.current}
      onJump={jump}
      practice={practice}
      currentRef={wide ? undefined : currentCellRef}
    />
  );
  const feedbackText =
    revealed && result && keyedQuestion
      ? result === 'correct'
        ? t('quiz.play.correct')
        : skipped || result === 'blank'
          ? t('quiz.play.skippedAnswer', { answer: correctAnswerLabel(keyedQuestion, options) })
          : t('quiz.play.wrongAnswer', { answer: correctAnswerLabel(keyedQuestion, options) })
      : '';

  return (
    <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_17rem] lg:items-start lg:gap-6">
      <div className="min-w-0 space-y-4">
        <h1 className="sr-only">{title}</h1>
        {/* Thanh trên: thoát, tiến độ, đồng hồ, đánh dấu, danh sách câu, nộp bài */}
        <div
          data-toast-avoid=""
          className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-30 -mx-4 border-b border-border bg-bg/95 px-4 py-2 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-2"
        >
          <div className="flex items-center gap-1">
            <IconButton
              label={t('quiz.play.exit')}
              icon={<LogOut className="size-5 -scale-x-100" aria-hidden="true" />}
              onClick={() => setConfirmExit(true)}
            />
            <div className="min-w-14 flex-1 px-1">
              <div className="whitespace-nowrap text-sm font-medium tabular-nums">
                {t('quiz.play.progress', { n: session.current + 1, total })}
              </div>
              <div
                className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2"
                role="progressbar"
                aria-label={t('quiz.play.answeredOf', { n: stats.answered, total })}
                aria-valuemin={0}
                aria-valuemax={total}
                aria-valuenow={stats.answered}
              >
                <div
                  className="h-full rounded-full bg-accent transition-[width]"
                  style={{ width: `${total > 0 ? (stats.answered / total) * 100 : 0}%` }}
                />
              </div>
            </div>
            <QuizTimer session={session} onTimeUp={onTimeUp ?? (() => onFinish(true))} />
            <IconButton
              label={flagged ? t('quiz.play.unflag') : t('quiz.play.flag')}
              aria-pressed={flagged}
              variant={flagged ? 'secondary' : 'ghost'}
              className={flagged ? 'text-warning' : undefined}
              icon={<Flag className="size-5" aria-hidden="true" />}
              onClick={() => qid && onChange((s) => toggleFlag(s, qid))}
            />
            <IconButton
              label={t('quiz.play.grid')}
              className="lg:hidden"
              icon={<LayoutGrid className="size-5" aria-hidden="true" />}
              onClick={() => setGridOpen(true)}
            />
            {/* Bọc ngoài: `hidden` đặt thẳng lên Button thua `inline-flex` của chính nó. */}
            <div className="hidden sm:block">
              <Button
                variant="secondary"
                size="sm"
                icon={<Send className="size-4" aria-hidden="true" />}
                onClick={requestFinish}
              >
                {practice ? t('quiz.play.end') : t('quiz.play.submit')}
              </Button>
            </div>
          </div>
        </div>

        {unsaved && <UnsavedNotice />}

        {question && (
          <div
            ref={cardRef}
            className="space-y-4 rounded-2xl border border-border bg-surface p-4 sm:p-6"
          >
            <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
              <Badge tone="accent">{t('quiz.play.questionNumber', { n: question.number })}</Badge>
              {sectionTitles.get(question.section_id) && (
                <span className="truncate">{sectionTitles.get(question.section_id)}</span>
              )}
              {flagged && (
                <Badge tone="warning" icon={<Flag className="size-3" aria-hidden="true" />}>
                  {t('quiz.grid.flagged')}
                </Badge>
              )}
            </div>
            <div id={stemId}>
              <QuizText md={question.stem_md} variant="stem" className="font-medium" />
            </div>
            {question.type === 'multiple' && (
              <p className="text-sm text-muted">{t('quiz.play.multipleHint')}</p>
            )}

            {question.type === 'short_text' ? (
              <form onSubmit={onShortTextSubmit} className="space-y-2">
                <TextField
                  label={t('quiz.play.shortTextLabel')}
                  value={typeof choice === 'string' ? choice : ''}
                  onChange={(e) => {
                    const value = e.target.value;
                    onChange((s) => setAnswer(s, question.id, value === '' ? null : value));
                  }}
                  disabled={locked}
                  autoComplete="off"
                  spellCheck={false}
                  // Server từ chối cả lượt nếu một câu trả lời dài quá 500 ký tự (submit_attempt).
                  maxLength={MAX_TEXT_CHOICE}
                />
              </form>
            ) : (
              <OptionList
                question={question}
                options={options}
                selected={pickedIds(question, choice)}
                reveal={revealed}
                interactive
                locked={locked}
                onSelect={pick}
                labelledBy={stemId}
              />
            )}

            {revealed && result && (
              <div
                className={cx(
                  'space-y-3 rounded-xl border p-4',
                  result === 'correct'
                    ? 'border-success/40 bg-success/10'
                    : 'border-danger/40 bg-danger/10',
                )}
              >
                <p
                  aria-hidden="true"
                  className={cx(
                    'flex items-center gap-2 font-semibold',
                    result === 'correct' ? 'text-success' : 'text-danger',
                  )}
                >
                  {result === 'correct' ? (
                    <CircleCheck className="size-5 shrink-0" aria-hidden="true" />
                  ) : (
                    <CircleX className="size-5 shrink-0" aria-hidden="true" />
                  )}
                  {feedbackText}
                </p>
                {question.explanation_md && (
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-text">
                      {t('quiz.play.explanation')}
                    </h3>
                    <QuizText md={question.explanation_md} />
                  </div>
                )}
              </div>
            )}
          </div>
        )}
        {/* Vùng thông báo luôn có sẵn trong DOM: vùng aria-live mới chèn vào thường không được đọc. */}
        <p className="sr-only" aria-live="polite" data-testid="quiz-feedback-live">
          {feedbackText}
        </p>

        {/* Thanh dưới: câu trước / nút chính. Dưới 640px nằm trên BottomNav. */}
        <div className="sticky bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 -mx-4 flex items-center gap-2 border-t border-border bg-bg/95 px-4 py-2 backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:p-0 sm:backdrop-blur-none">
          <Button
            variant="secondary"
            onClick={() => onChange(prev)}
            disabled={session.current === 0}
            icon={<ArrowLeft className="size-4" aria-hidden="true" />}
          >
            {/* 375px không đủ chỗ cho ba nút có chữ: dưới 640px nút này chỉ còn icon. */}
            <span className="sr-only sm:not-sr-only">{t('quiz.play.prev')}</span>
          </Button>
          <div className="flex-1" />
          {/* Nút chính đã là "Nộp bài" (câu cuối) thì không lặp thêm nút nộp thứ hai. */}
          {!primaryFinishes && (
            <Button
              variant="ghost"
              className="sm:hidden"
              onClick={requestFinish}
              icon={<Send className="size-4" aria-hidden="true" />}
            >
              {practice ? t('quiz.play.end') : t('quiz.play.submit')}
            </Button>
          )}
          <Button onClick={primary} className="min-w-28">
            {primaryLabel}
            {primaryIcon}
          </Button>
        </div>

        <p className="text-sm text-muted" aria-live="off">
          {practice
            ? t('quiz.play.statsPractice', {
                correct: stats.correct,
                wrong: stats.wrong,
                answered: stats.answered,
                total,
              })
            : t('quiz.play.statsExam', {
                answered: stats.answered,
                total,
                flagged: stats.flagged,
              })}
        </p>
        <p className="hidden text-xs text-muted sm:block">{t('quiz.play.shortcuts')}</p>
      </div>

      {wide && (
        <ScrollArea
          as="aside"
          viewportRef={asideRef}
          aria-label={t('quiz.play.grid')}
          rootClassName="sticky top-[calc(4.5rem+env(safe-area-inset-top))] flex max-h-[calc(100dvh-6rem)] flex-col rounded-2xl border border-border bg-surface"
          className="min-h-0 flex-1 overflow-y-auto p-4"
        >
          <h2 className="mb-3 text-sm font-semibold">{t('quiz.play.grid')}</h2>
          {grid}
        </ScrollArea>
      )}

      {!wide && (
        <Modal
          open={gridOpen}
          onClose={() => setGridOpen(false)}
          title={t('quiz.play.grid')}
          initialFocusRef={currentCellRef}
        >
          {grid}
        </Modal>
      )}

      <ConfirmDialog
        open={confirmExit}
        onClose={() => setConfirmExit(false)}
        title={t('quiz.play.exitTitle')}
        message={t(isStrictOpen(session) ? 'examGrading.fixed.exitBody' : 'quiz.play.exitBody')}
        confirmLabel={t('quiz.play.exitConfirm')}
        onConfirm={onExit}
      />
      <ConfirmDialog
        open={confirmSubmit}
        onClose={() => setConfirmSubmit(false)}
        title={practice ? t('quiz.play.endTitle') : t('quiz.play.submitTitle')}
        message={
          unanswered > 0
            ? t('quiz.play.submitUnanswered', { n: unanswered })
            : t('quiz.play.submitBody')
        }
        confirmLabel={practice ? t('quiz.play.end') : t('quiz.play.submit')}
        onConfirm={() => onFinish(false)}
      />
    </div>
  );
}
