import { ArrowLeft, Eye, EyeOff, Info, LockKeyhole, Search, SearchX, X } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Button, EmptyState, IconButton, Spinner, cx } from '../../components/ui';
import { inputClass } from '../../components/ui/fieldStyles';
import { t } from '../../i18n/t';
import type { TranslationKey } from '../../i18n/vi';
import { highlight, normalizeForSearch } from '../../lib/text';
import { markdownToPlainText } from '../space/plainText';
import { acceptedAnswers } from './answers';
import { correctOptionIds, optionLetter, orderedQuestions } from './engine';
import { OptionList } from './OptionList';
import type { BankMode } from './policy';
import { QuizText } from './QuizText';
import { isKeyed, type PlayerQuestion, type PlayerQuiz } from './types';
import { BackToTop } from './BackToTop';
import { useChunkedList } from './useChunkedList';
import { BANK_DISPLAYS, type BankDisplay } from './useQuizView';
import { parsePositiveInt } from './util';

export interface AnswerBankProps {
  /**
   * Quiz đã lọc theo chế độ kho: `full` có đáp án mọi câu; `reveals` chỉ câu đã có trong một lần nộp
   * bài thi mới có đáp án; `questions` không câu nào có đáp án.
   */
  quiz: PlayerQuiz;
  mode?: Exclude<BankMode, 'locked'>;
  /** Đang tải đáp án đã mở (chế độ `reveals`). */
  loading?: boolean;
  sectionTitles: ReadonlyMap<string, string>;
  display: BankDisplay;
  onDisplay: (display: BankDisplay) => void;
  query: string;
  onQuery: (query: string) => void;
  onBack: () => void;
  /** Tăng lên mỗi lần cần đưa focus vào ô tìm (Ctrl K). */
  focusSignal: number;
}

const DISPLAY_KEY: Record<BankDisplay, TranslationKey> = {
  full: 'quiz.bank.display.full',
  answer: 'quiz.bank.display.answer',
  cards: 'quiz.bank.display.cards',
};

interface Indexed {
  q: PlayerQuestion;
  haystack: string;
}

function buildIndex(quiz: PlayerQuiz): Indexed[] {
  return orderedQuestions(quiz).map((q) => ({
    q,
    haystack: normalizeForSearch(
      [q.stem_md, ...q.options.map((o) => o.md), q.explanation_md ?? '']
        .map(markdownToPlainText)
        // short_text không có phương án: tìm được theo các đáp án chấp nhận (P6-11).
        .concat(q.type === 'short_text' && isKeyed(q) ? acceptedAnswers(q) : [])
        .join(' '),
    ),
  }));
}

/** Chữ thường (không phải Markdown) có tô sáng phần khớp (không dấu). */
function HighlightedText({ text, query }: { text: string; query: string }) {
  const segments = query.trim() ? highlight(text, query.trim()) : [{ text, match: false }];
  return (
    <>
      {segments.map((s, i) =>
        s.match ? (
          <mark key={i} className="rounded bg-warning/25 px-0.5 text-text">
            {s.text}
          </mark>
        ) : (
          <span key={i}>{s.text}</span>
        ),
      )}
    </>
  );
}

/** Cuộn để đầu thẻ nằm ngay dưới thanh tìm dính (thanh tìm đã dính ở đỉnh khi cuộn xuống). */
function scrollBelowBar(el: HTMLElement, bar: HTMLElement | null) {
  let offset = 12;
  if (bar) {
    const stuckTop = Number.parseFloat(getComputedStyle(bar).top);
    offset += (Number.isFinite(stuckTop) ? stuckTop : 0) + bar.offsetHeight;
  }
  const top = window.scrollY + el.getBoundingClientRect().top - offset;
  window.scrollTo({ top: Math.max(0, top) });
}

function CorrectOnly({
  q,
  query,
  lockedNote = true,
}: {
  q: PlayerQuestion;
  query: string;
  /** Câu chưa mở đáp án: hiện dòng "mở sau khi nộp" (kho `reveals`); false = không hiện gì. */
  lockedNote?: boolean;
}) {
  if (!isKeyed(q)) {
    if (!lockedNote) return null;
    return (
      <p
        data-testid="bank-answer-locked"
        className="flex items-start gap-2 rounded-xl border border-dashed border-border p-3 text-sm text-muted"
      >
        <LockKeyhole className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        {t('examGrading.bank.answerLocked')}
      </p>
    );
  }
  if (q.type === 'short_text') {
    const accepted = acceptedAnswers(q);
    return (
      <p className="rounded-xl border-2 border-success bg-success/10 p-3 text-sm break-words text-text">
        <HighlightedText text={accepted.join(' / ')} query={query} />
      </p>
    );
  }
  const ids = new Set(correctOptionIds(q));
  return (
    <ul className="space-y-2">
      {q.options.map((o, i) =>
        ids.has(o.id) ? (
          <li
            key={o.id}
            className="flex items-start gap-3 rounded-xl border-2 border-success bg-success/10 p-3"
          >
            <span
              aria-hidden="true"
              className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-success text-sm font-semibold text-bg"
            >
              {optionLetter(i)}
            </span>
            <span className="min-w-0 flex-1 pt-1">
              <span className="sr-only">{optionLetter(i)}. </span>
              <QuizText md={o.md} query={query} />
            </span>
          </li>
        ) : null,
      )}
    </ul>
  );
}

/** Kho đáp án (L17–L20): thứ tự gốc, không trộn; 3 chế độ; tìm không dấu; Ctrl K. */
export function AnswerBank({
  quiz,
  mode = 'full',
  loading = false,
  sectionTitles,
  display,
  onDisplay,
  query,
  onQuery,
  onBack,
  focusSignal,
}: AnswerBankProps) {
  const index = useMemo(() => buildIndex(quiz), [quiz]);
  const [text, setText] = useState(query);
  const deferred = useDeferredValue(text);
  const inputRef = useRef<HTMLInputElement>(null);
  const [revealed, setRevealed] = useState<ReadonlySet<string>>(() => new Set());

  // Ô tìm giữ state riêng (gõ tiếng Việt bằng bộ gõ không bị giật), ghi lên URL sau khi ngừng gõ.
  const onQueryRef = useRef(onQuery);
  useEffect(() => {
    onQueryRef.current = onQuery;
  });
  useEffect(() => {
    if (text === query) return;
    const id = window.setTimeout(() => onQueryRef.current(text), 300);
    return () => window.clearTimeout(id);
  }, [text, query]);

  useEffect(() => {
    if (focusSignal > 0) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [focusSignal]);

  const needle = normalizeForSearch(deferred);
  const asNumber = parsePositiveInt(deferred);
  const shown = useMemo(
    () =>
      needle === ''
        ? index
        : index.filter((e) => e.q.number === asNumber || e.haystack.includes(needle)),
    [index, needle, asNumber],
  );
  const list = useChunkedList(shown.length, needle, 30);
  const { ensure, limit } = list;
  const stickyRef = useRef<HTMLDivElement>(null);

  // Enter = đi tới câu (L19). Gõ nhanh rồi Enter thì danh sách lọc (useDeferredValue) có thể còn
  // trễ một nhịp, và useChunkedList đặt lại số mục đã vẽ khi nó bắt kịp: ghi lại yêu cầu, chỉ nhảy
  // khi danh sách đã lọc đúng theo chữ lúc bấm Enter và câu đích đã được vẽ.
  const [pendingJump, setPendingJump] = useState<{ text: string } | null>(null);
  // Cùng một số có ở nhiều phần: Enter lần nữa sang câu cùng số kế tiếp.
  const lastJump = useRef<{ text: string; k: number } | null>(null);

  useEffect(() => {
    if (!pendingJump || deferred !== pendingJump.text) return;
    const n = parsePositiveInt(pendingJump.text);
    const matches = n === null ? [] : shown.flatMap((e, i) => (e.q.number === n ? [i] : []));
    const prev = lastJump.current;
    const k =
      matches.length > 0 && prev?.text === pendingJump.text ? (prev.k + 1) % matches.length : 0;
    const at = matches[k] ?? 0;
    const entry = shown[at];
    if (!entry) {
      setPendingJump(null);
      return;
    }
    // Câu đích chưa được vẽ: vẽ thêm, effect chạy lại sau lần vẽ đó.
    if (at >= limit) {
      ensure(at);
      return;
    }
    setPendingJump(null);
    lastJump.current = matches.length > 0 ? { text: pendingJump.text, k } : null;
    const el = document.getElementById(`bank-q-${entry.q.id}`);
    if (!el) return;
    scrollBelowBar(el, stickyRef.current);
    el.focus({ preventScroll: true });
    // Thẻ phía trên dùng content-visibility: vẽ thật xong có thể đổi chiều cao, chỉnh lại một lần.
    // Không huỷ ở cleanup: setPendingJump(null) phía trên làm effect chạy lại ngay trước khung hình.
    window.requestAnimationFrame(() => {
      if (el.isConnected && document.activeElement === el) scrollBelowBar(el, stickyRef.current);
    });
  }, [pendingJump, deferred, shown, limit, ensure]);

  function onSearchKey(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      setPendingJump({ text });
    } else if (e.key === 'Escape') {
      e.preventDefault();
      if (text) changeText('');
      else inputRef.current?.blur();
    }
  }

  function changeText(value: string) {
    lastJump.current = null;
    setPendingJump(null);
    setText(value);
  }

  function toggleReveal(id: string) {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const allRevealed = shown.length > 0 && shown.every((e) => revealed.has(e.q.id));
  const q = needle === '' ? undefined : deferred;
  const visible = shown.slice(0, list.limit);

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
        <h1 className="text-xl font-bold">{t('quiz.bank.title')}</h1>
      </div>

      {mode !== 'full' && (
        <p
          data-testid="bank-mode-note"
          data-mode={mode}
          className="flex items-start gap-2 rounded-xl border border-border bg-surface-2 p-3 text-sm text-muted"
        >
          {loading ? (
            <Spinner size="sm" />
          ) : (
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          )}
          {mode === 'reveals'
            ? t('examGrading.bank.revealsNote')
            : t('examGrading.bank.questionsNote')}
        </p>
      )}

      <div
        ref={stickyRef}
        className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-20 -mx-4 space-y-2 border-b border-border bg-bg/95 px-4 py-2 backdrop-blur sm:mx-0 sm:rounded-xl sm:border sm:px-3"
      >
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="search"
            value={text}
            onChange={(e) => changeText(e.target.value)}
            onKeyDown={onSearchKey}
            aria-label={t('quiz.bank.search')}
            placeholder={t('quiz.bank.searchPlaceholder')}
            className={cx(inputClass, 'sv-search-input h-11 pl-9 pr-12 sm:h-10')}
            autoComplete="off"
            spellCheck={false}
          />
          {text && (
            <div className="absolute inset-y-0 right-0 flex items-center sm:right-1">
              <IconButton
                label={t('quiz.bank.clear')}
                size="sm"
                icon={<X className="size-4" aria-hidden="true" />}
                onClick={() => {
                  changeText('');
                  inputRef.current?.focus();
                }}
              />
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label={t('quiz.bank.displayLabel')}
            className="inline-flex rounded-lg border border-border bg-surface p-0.5"
          >
            {BANK_DISPLAYS.map((d) => (
              <button
                key={d}
                type="button"
                aria-pressed={display === d}
                onClick={() => onDisplay(d)}
                className={cx(
                  'h-11 rounded-md px-3 text-sm font-medium transition-colors sm:h-8',
                  display === d ? 'bg-accent text-accent-fg' : 'text-muted hover:text-text',
                )}
              >
                {t(DISPLAY_KEY[d])}
              </button>
            ))}
          </div>
          {display === 'cards' && shown.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              icon={
                allRevealed ? (
                  <EyeOff className="size-4" aria-hidden="true" />
                ) : (
                  <Eye className="size-4" aria-hidden="true" />
                )
              }
              onClick={() =>
                setRevealed(allRevealed ? new Set() : new Set(shown.map((e) => e.q.id)))
              }
            >
              {allRevealed ? t('quiz.bank.hideAll') : t('quiz.bank.revealAll')}
            </Button>
          )}
          <span className="ml-auto text-sm text-muted" aria-live="polite">
            {needle === ''
              ? t('quiz.bank.count', { n: shown.length })
              : t('quiz.bank.matches', { n: shown.length })}
          </span>
        </div>
        <p className="hidden text-xs text-muted sm:block">{t('quiz.bank.hint')}</p>
      </div>

      {shown.length === 0 ? (
        <EmptyState
          icon={<SearchX className="size-6" aria-hidden="true" />}
          title={t('quiz.bank.empty')}
          body={t('quiz.bank.emptyBody')}
        />
      ) : (
        <ol className="space-y-3">
          {visible.map(({ q: question }, i) => {
            const prevSection = i > 0 ? visible[i - 1]?.q.section_id : null;
            const heading =
              question.section_id !== prevSection ? sectionTitles.get(question.section_id) : null;
            const open = revealed.has(question.id);
            return (
              <li key={question.id} className="space-y-3">
                {heading && (
                  <h2 className="px-1 pt-2 text-sm font-semibold uppercase tracking-wide text-muted">
                    {heading}
                  </h2>
                )}
                <article
                  id={`bank-q-${question.id}`}
                  tabIndex={-1}
                  className="scroll-mt-48 space-y-3 rounded-2xl border border-border bg-surface p-4 outline-none [contain-intrinsic-size:auto_240px] [content-visibility:auto] focus-visible:ring-2 focus-visible:ring-ring sm:p-5"
                >
                  <div className="text-sm font-semibold text-accent">
                    {t('quiz.play.questionNumber', { n: question.number })}
                  </div>
                  <QuizText
                    md={question.stem_md}
                    variant="stem"
                    query={q}
                    className="font-medium"
                  />
                  {display === 'full' &&
                    (question.type === 'short_text' ? (
                      <CorrectOnly q={question} query={q ?? ''} lockedNote={mode === 'reveals'} />
                    ) : (
                      <>
                        <OptionList
                          question={question}
                          options={question.options}
                          selected={[]}
                          reveal
                          interactive={false}
                          query={q}
                        />
                        {!isKeyed(question) && (
                          <CorrectOnly
                            q={question}
                            query={q ?? ''}
                            lockedNote={mode === 'reveals'}
                          />
                        )}
                      </>
                    ))}
                  {display === 'answer' && (
                    <CorrectOnly q={question} query={q ?? ''} lockedNote={mode === 'reveals'} />
                  )}
                  {display === 'cards' && (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        aria-expanded={open}
                        onClick={() => toggleReveal(question.id)}
                        icon={
                          open ? (
                            <EyeOff className="size-4" aria-hidden="true" />
                          ) : (
                            <Eye className="size-4" aria-hidden="true" />
                          )
                        }
                      >
                        {open ? t('quiz.bank.hide') : t('quiz.bank.reveal')}
                      </Button>
                      {open && (
                        <CorrectOnly q={question} query={q ?? ''} lockedNote={mode === 'reveals'} />
                      )}
                    </>
                  )}
                  {question.explanation_md && (display !== 'cards' || open) && (
                    <div className="space-y-1 rounded-xl bg-surface-2 p-3">
                      <h3 className="text-sm font-semibold">{t('quiz.play.explanation')}</h3>
                      <QuizText md={question.explanation_md} query={q} />
                    </div>
                  )}
                </article>
              </li>
            );
          })}
        </ol>
      )}
      {list.hasMore && (
        <div key={list.limit} ref={list.sentinelRef} className="flex justify-center">
          <Button variant="secondary" onClick={list.showMore}>
            {t('quiz.list.more', { n: shown.length - list.limit })}
          </Button>
        </div>
      )}
      <BackToTop />
    </div>
  );
}
