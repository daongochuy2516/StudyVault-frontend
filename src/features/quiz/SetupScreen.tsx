import {
  ArrowRight,
  BookOpenText,
  Check,
  CircleAlert,
  CircleCheck,
  CloudAlert,
  Database,
  Flag,
  GraduationCap,
  History,
  Hourglass,
  LockKeyhole,
  RotateCw,
  Server,
  Timer,
  Undo2,
} from 'lucide-react';
import { useMemo, useState, type ReactNode } from 'react';
import { Badge, Button, Radio, RadioGroup, Switch, TextField, cx } from '../../components/ui';
import { t } from '../../i18n/t';
import type { TranslationKey } from '../../i18n/vi';
import { formatCount } from '../../lib/format';
import { DueReviewCard, type DueReviewInfo } from './DueReviewCard';
import { plannedCount } from './engine';
import { FixedTime } from './FixedTime';
import {
  allowedModes,
  countChoices,
  draftToConfig,
  fixedTimeMin,
  quizHasDifficulty,
  quizTags,
  rangeSectionId,
  timeChoices,
  toggleSection,
  toggleValue,
  type ModeRights,
  type SetupDraft,
} from './setup';
import type { PlayerQuiz, QuizMode } from './types';
import { parsePositiveInt } from './util';

export interface ResumeInfo {
  mode: QuizMode;
  answered: number;
  total: number;
  /** Bài thi cố định thời gian: giờ vẫn chạy trên server, không bỏ được. */
  strict?: boolean;
}

/** Bài thi chấm trên máy chủ đã nộp mà người học chưa xem điểm (FA review #1). */
export type SubmittedExamState = 'pending' | 'failed' | 'graded';

const SUBMITTED_COPY: Record<
  SubmittedExamState,
  { title: TranslationKey; body: TranslationKey; action: TranslationKey }
> = {
  pending: {
    title: 'examGrading.setup.pendingTitle',
    body: 'examGrading.setup.pendingBody',
    action: 'examGrading.setup.openPending',
  },
  failed: {
    title: 'examGrading.setup.failedTitle',
    body: 'examGrading.setup.failedBody',
    action: 'examGrading.setup.openPending',
  },
  graded: {
    title: 'examGrading.setup.gradedTitle',
    body: 'examGrading.setup.gradedBody',
    action: 'examGrading.setup.openResult',
  },
};

function SubmittedExamCard({ state, onOpen }: { state: SubmittedExamState; onOpen: () => void }) {
  const copy = SUBMITTED_COPY[state];
  const Icon = state === 'failed' ? CircleAlert : state === 'graded' ? CircleCheck : Hourglass;
  return (
    <section
      aria-labelledby="quiz-submitted-exam-title"
      data-testid="submitted-exam"
      data-state={state}
      className={cx(
        'flex flex-col gap-3 rounded-2xl border p-4 sm:flex-row sm:items-center',
        state === 'failed' ? 'border-danger bg-surface' : 'border-accent bg-accent-soft',
      )}
    >
      <Icon
        className={cx(
          'hidden size-6 shrink-0 sm:block',
          state === 'failed' ? 'text-danger' : 'text-accent',
        )}
        aria-hidden="true"
      />
      <div className="min-w-0 flex-1">
        <h2 id="quiz-submitted-exam-title" className="font-semibold">
          {t(copy.title)}
        </h2>
        <p className="text-sm text-muted">{t(copy.body)}</p>
      </div>
      <Button size="sm" onClick={onOpen}>
        {t(copy.action)}
      </Button>
    </section>
  );
}

export interface SetupScreenProps {
  quiz: PlayerQuiz;
  title: string;
  summary: string | null;
  isDraft: boolean;
  draft: SetupDraft;
  onDraft: (draft: SetupDraft) => void;
  onStart: () => void;
  /** Chế độ người xem được dùng (quizPolicy); không truyền = theo cài đặt của quiz. */
  modes?: ModeRights;
  /** Bài thi chấm trên máy chủ (trang người học): nhắc cần mạng khi nộp. */
  serverGraded?: boolean;
  /** Khách gặp quiz chỉ cho tài khoản thi: thẻ Thi thử bị khoá, báo cần đăng nhập. */
  examAccountsOnly?: boolean;
  /** Đang mở phiên thi trên máy chủ (start_exam). */
  starting?: boolean;
  /** Chưa bắt đầu được vì mất mạng: hiện ngay cạnh nút Bắt đầu. */
  startError?: string | null;
  /** Số câu sai đã lưu của quiz này (lối tắt "Làm lại N câu sai"). */
  wrongCount: number;
  onRetrySaved: () => void;
  /** Câu sai tính trên mọi thiết bị (tài khoản); khách: chỉ trình duyệt này. */
  wrongSynced?: boolean;
  /** Số câu đã đánh dấu lưu lâu dài (chỉ tài khoản; khách luôn 0). */
  flaggedCount?: number;
  onRetryFlagged?: () => void;
  /** false khi tài khoản chưa tải xong tiến độ: chưa hiện lối tắt câu sai / đánh dấu. */
  progressReady?: boolean;
  /** true khi tải tiến độ của tài khoản thất bại: hiện một dòng báo lỗi kèm nút thử lại. */
  progressFailed?: boolean;
  onRetryProgress?: () => void;
  resume: ResumeInfo | null;
  onResume: () => void;
  /** Bài thi đã nộp chưa có điểm / vừa có điểm: thẻ dẫn tới màn kết quả. */
  submittedExam?: SubmittedExamState | null;
  onOpenSubmitted?: () => void;
  onDiscard: () => void;
  /** Không truyền = quiz không có Kho đáp án (chỉ thi, D-73): không hiện nút. */
  onOpenBank?: () => void;
  onOpenData: () => void;
  /** Nút "Bài đã nộp" (PastExamsButton), chỉ tài khoản. */
  history?: ReactNode;
  /** Tài khoản: ôn tập đến hạn (P6-12). Khách / xem trước: không truyền. */
  dueReview?: DueReviewInfo;
}

const DIFFICULTIES: readonly (1 | 2 | 3)[] = [1, 2, 3];
const DIFFICULTY_LABEL: Record<1 | 2 | 3, TranslationKey> = {
  1: 'quizAdmin.difficulty.1',
  2: 'quizAdmin.difficulty.2',
  3: 'quizAdmin.difficulty.3',
};

function Chip({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cx(
        'inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-4 text-sm font-medium transition-colors sm:min-h-9',
        pressed
          ? 'border-accent bg-accent-soft text-accent'
          : 'border-border bg-surface text-text hover:bg-surface-2',
      )}
    >
      {pressed && <Check className="size-4" aria-hidden="true" />}
      {children}
    </button>
  );
}

/** Chip số câu có sẵn, kèm ô nhập số khác. */
function CountPicker({
  choices,
  fallback,
  count,
  onCount,
}: {
  choices: (number | null)[];
  /** Số câu dùng lại khi xoá trống ô nhập. */
  fallback: number | null;
  count: number | null;
  onCount: (count: number | null) => void;
}) {
  // Giữ chữ đang gõ để gõ "50" không bị xoá ô khi số trùng một chip.
  const [text, setText] = useState('');
  const typing = text !== '' && parsePositiveInt(text) === count;
  const custom = typing || !choices.includes(count);
  const value = typing ? text : custom ? String(count) : '';

  return (
    <div role="group" aria-labelledby="quiz-count-label" className="flex flex-wrap gap-2">
      {choices.map((c) => (
        <Chip
          key={c ?? 'all'}
          pressed={!custom && count === c}
          onClick={() => {
            setText('');
            onCount(c);
          }}
        >
          {c === null ? t('quiz.setup.countAll') : c}
        </Chip>
      ))}
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={t('quiz.setup.countCustomLabel')}
        placeholder={t('quiz.setup.countCustom')}
        value={value}
        onChange={(e) => {
          // Chỉ nhận chữ số, không bắt đầu bằng 0: ô luôn trống hoặc là số câu hợp lệ.
          const next = e.target.value.replace(/\D/g, '').replace(/^0+/, '').slice(0, 5);
          setText(next);
          onCount(parsePositiveInt(next) ?? fallback);
        }}
        className={cx(
          'min-h-11 w-28 rounded-lg border px-3 text-center text-base font-medium tabular-nums transition-colors placeholder:font-normal placeholder:text-muted sm:min-h-9 sm:text-sm',
          custom
            ? 'border-accent bg-accent-soft text-accent'
            : 'border-border bg-surface text-text hover:border-muted',
        )}
      />
    </div>
  );
}

function StepHeading({ n, id, children }: { n: number; id: string; children: ReactNode }) {
  return (
    <h2 id={id} className="flex items-center gap-2 font-semibold">
      <span
        aria-hidden="true"
        className="flex size-6 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-fg"
      >
        {n}
      </span>
      {children}
    </h2>
  );
}

/** Màn Thiết lập (L1, L4–L7). */
export function SetupScreen({
  quiz,
  title,
  summary,
  isDraft,
  draft,
  onDraft,
  onStart,
  modes: rights,
  serverGraded = false,
  examAccountsOnly = false,
  starting = false,
  startError = null,
  wrongCount,
  onRetrySaved,
  wrongSynced = false,
  flaggedCount = 0,
  onRetryFlagged,
  progressReady = true,
  progressFailed = false,
  onRetryProgress,
  resume,
  onResume,
  submittedExam = null,
  onOpenSubmitted,
  onDiscard,
  onOpenBank,
  onOpenData,
  history,
  dueReview,
}: SetupScreenProps) {
  const sections = useMemo(
    () => [...quiz.sections].sort((a, b) => a.sort_order - b.sort_order),
    [quiz.sections],
  );
  const perSection = useMemo(() => {
    const m = new Map<string, number>();
    for (const q of quiz.questions) m.set(q.section_id, (m.get(q.section_id) ?? 0) + 1);
    return m;
  }, [quiz.questions]);
  const sectionIds = sections.filter((s) => (perSection.get(s.id) ?? 0) > 0).map((s) => s.id);
  const tags = useMemo(() => quizTags(quiz), [quiz]);
  const hasDifficulty = useMemo(() => quizHasDifficulty(quiz), [quiz]);
  const modes = allowedModes(quiz, rights);
  const fixedMin = fixedTimeMin(quiz.settings);
  const config = draftToConfig(draft, quiz);
  const planned = plannedCount(quiz, config);
  // Khoảng số câu chỉ khi đúng một phần (số câu đánh lại từ 1 trong từng phần, L5).
  const rangeSection = rangeSectionId(quiz, draft.sectionIds);
  const numberSpan = useMemo(() => {
    if (rangeSection === null) return null;
    let min = Infinity;
    let max = -Infinity;
    for (const q of quiz.questions) {
      if (q.section_id !== rangeSection) continue;
      min = Math.min(min, q.number);
      max = Math.max(max, q.number);
    }
    return Number.isFinite(min) ? { min, max } : null;
  }, [quiz.questions, rangeSection]);

  // Công tắc showExplanationInExam tắt: sau khi nộp chỉ có điểm, đừng hứa đáp án.
  const examDesc = quiz.settings.showExplanationInExam
    ? t('quiz.mode.examDesc')
    : t('quiz.mode.examDescScoreOnly');

  const set = (patch: Partial<SetupDraft>) => onDraft({ ...draft, ...patch });
  // Đổi phần đang chọn: khoảng cũ thuộc phần khác, xoá đi (như trietgk1).
  const setSections = (ids: string[]) => set({ sectionIds: ids, rangeFrom: '', rangeTo: '' });

  return (
    <div className="mx-auto max-w-3xl space-y-5 pb-24 sm:pb-0">
      <header className="space-y-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold break-words sm:text-3xl">{title}</h1>
          {isDraft && <Badge tone="warning">{t('space.draft')}</Badge>}
        </div>
        {summary && <p className="text-muted">{summary}</p>}
        <p className="text-sm text-muted">
          {t('quiz.setup.meta', {
            n: formatCount(quiz.questions.length),
            sections: sectionIds.length,
          })}
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          {onOpenBank && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onOpenBank}
              icon={<BookOpenText className="size-4" aria-hidden="true" />}
            >
              {t('quiz.setup.bank')}
            </Button>
          )}
          {history}
          <Button
            variant="ghost"
            size="sm"
            onClick={onOpenData}
            icon={<Database className="size-4" aria-hidden="true" />}
          >
            {t('quiz.setup.myData')}
          </Button>
        </div>
      </header>

      {resume && (
        <section
          aria-labelledby="quiz-resume-title"
          className="flex flex-col gap-3 rounded-2xl border border-accent bg-accent-soft p-4 sm:flex-row sm:items-center"
        >
          <History className="hidden size-6 shrink-0 text-accent sm:block" aria-hidden="true" />
          <div className="min-w-0 flex-1">
            <h2 id="quiz-resume-title" className="font-semibold">
              {t('quiz.resume.title')}
            </h2>
            <p className="text-sm text-muted">
              {t('quiz.resume.body', {
                mode: resume.mode === 'exam' ? t('quiz.mode.exam') : t('quiz.mode.practice'),
                answered: resume.answered,
                total: resume.total,
              })}
              {resume.strict && ` ${t('examGrading.fixed.resumeNote')}`}
            </p>
          </div>
          <div className="flex gap-2">
            {!resume.strict && (
              <Button variant="ghost" size="sm" onClick={onDiscard}>
                {t('quiz.resume.discard')}
              </Button>
            )}
            <Button size="sm" onClick={onResume}>
              {t('quiz.resume.continue')}
            </Button>
          </div>
        </section>
      )}

      {submittedExam && onOpenSubmitted && (
        <SubmittedExamCard state={submittedExam} onOpen={onOpenSubmitted} />
      )}

      {dueReview && <DueReviewCard {...dueReview} />}

      {progressFailed && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-2xl border border-border bg-surface p-4 text-sm sm:flex-row sm:items-center"
        >
          <p className="flex min-w-0 flex-1 items-start gap-2 text-warning">
            <CloudAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <span>{t('progress.summaryFailed')}</span>
          </p>
          {onRetryProgress && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onRetryProgress}
              icon={<RotateCw className="size-4" aria-hidden="true" />}
            >
              {t('progress.summaryRetry')}
            </Button>
          )}
        </div>
      )}

      {progressReady && (wrongCount > 0 || (flaggedCount > 0 && onRetryFlagged)) && (
        <section className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 sm:flex-row sm:items-center">
          <div className="min-w-0 flex-1 space-y-1 text-sm text-muted">
            {wrongCount > 0 && (
              <p>
                {t(wrongSynced ? 'quiz.setup.wrongSavedSynced' : 'quiz.setup.wrongSaved', {
                  n: formatCount(wrongCount),
                })}
              </p>
            )}
            {flaggedCount > 0 && onRetryFlagged && (
              <p>{t('quiz.setup.flaggedSaved', { n: formatCount(flaggedCount) })}</p>
            )}
          </div>
          <div className="flex flex-col gap-2 sm:items-end">
            {wrongCount > 0 && (
              <Button
                variant="secondary"
                size="sm"
                onClick={onRetrySaved}
                icon={<Undo2 className="size-4" aria-hidden="true" />}
              >
                {t(wrongSynced ? 'quiz.setup.retryWrongSynced' : 'quiz.setup.retryWrong', {
                  n: formatCount(wrongCount),
                })}
              </Button>
            )}
            {flaggedCount > 0 && onRetryFlagged && (
              <Button
                variant="secondary"
                size="sm"
                onClick={onRetryFlagged}
                icon={<Flag className="size-4" aria-hidden="true" />}
              >
                {t('quiz.setup.retryFlagged', { n: formatCount(flaggedCount) })}
              </Button>
            )}
          </div>
        </section>
      )}

      {sectionIds.length > 1 && (
        <section
          aria-labelledby="quiz-step-sections"
          className="space-y-3 rounded-2xl border border-border bg-surface p-4 sm:p-5"
        >
          <StepHeading n={1} id="quiz-step-sections">
            {t('quiz.setup.sections')}
          </StepHeading>
          <div role="group" aria-labelledby="quiz-step-sections" className="flex flex-wrap gap-2">
            <Chip pressed={draft.sectionIds.length === 0} onClick={() => setSections([])}>
              {t('quiz.setup.allSections')}
              <span className="tabular-nums opacity-70">{quiz.questions.length}</span>
            </Chip>
            {sections
              .filter((s) => sectionIds.includes(s.id))
              .map((s) => (
                <Chip
                  key={s.id}
                  pressed={draft.sectionIds.includes(s.id)}
                  onClick={() => setSections(toggleSection(draft.sectionIds, s.id, sectionIds))}
                >
                  {s.title || t('quiz.untitledSection')}
                  <span className="tabular-nums opacity-70">{perSection.get(s.id) ?? 0}</span>
                </Chip>
              ))}
          </div>
        </section>
      )}

      <section
        aria-labelledby="quiz-step-mode"
        className="space-y-3 rounded-2xl border border-border bg-surface p-4 sm:p-5"
      >
        <StepHeading n={sectionIds.length > 1 ? 2 : 1} id="quiz-step-mode">
          {t('quiz.setup.mode')}
        </StepHeading>
        <RadioGroup
          value={draft.mode}
          onChange={(mode: QuizMode) => set({ mode })}
          aria-labelledby="quiz-step-mode"
          variant="card"
          className="sm:grid sm:grid-cols-2"
        >
          {modes.includes('practice') && (
            <Radio
              value="practice"
              label={
                <span className="flex items-center gap-2">
                  <GraduationCap className="size-5 text-accent" aria-hidden="true" />
                  {t('quiz.mode.practice')}
                </span>
              }
              description={t('quiz.mode.practiceDesc')}
            />
          )}
          {modes.includes('exam') && (
            <Radio
              value="exam"
              label={
                <span className="flex items-center gap-2">
                  <Timer className="size-5 text-accent" aria-hidden="true" />
                  {t('quiz.mode.exam')}
                </span>
              }
              description={
                serverGraded ? (
                  <>
                    {examDesc}
                    <span className="mt-1 flex items-start gap-1.5" data-testid="exam-server-hint">
                      <Server className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
                      {t(
                        quiz.paper_hidden
                          ? 'examGrading.paper.setupHint'
                          : 'examGrading.setup.serverHint',
                      )}
                    </span>
                  </>
                ) : (
                  examDesc
                )
              }
            />
          )}
          {examAccountsOnly && (
            // Thẻ giữ nguyên chỗ, chỉ khoá. Không mờ cả thẻ (opacity) để lý do bị khoá vẫn đọc rõ.
            <Radio
              value="exam"
              disabled
              className="bg-surface-2! disabled:opacity-100!"
              label={
                <span className="flex items-center gap-2 text-muted">
                  <Timer className="size-5" aria-hidden="true" />
                  {t('quiz.mode.exam')}
                </span>
              }
              description={
                <span className="flex items-start gap-1.5" data-testid="exam-accounts-only">
                  <LockKeyhole className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                  {t('examGrading.setup.accountsOnly')}
                </span>
              }
            />
          )}
        </RadioGroup>
      </section>

      <section
        aria-labelledby="quiz-step-options"
        className="space-y-5 rounded-2xl border border-border bg-surface p-4 sm:p-5"
      >
        <StepHeading n={sectionIds.length > 1 ? 3 : 2} id="quiz-step-options">
          {t('quiz.setup.options')}
        </StepHeading>

        <div className="space-y-2">
          <h3 id="quiz-count-label" className="text-sm font-medium">
            {t('quiz.setup.count')}
          </h3>
          <CountPicker
            choices={countChoices(quiz)}
            fallback={quiz.settings.defaultCount}
            count={draft.count}
            onCount={(count) => set({ count })}
          />
        </div>

        {tags.length > 0 && (
          <div className="space-y-2">
            <h3 id="quiz-tags-label" className="text-sm font-medium">
              {t('quiz.setup.tags')}
            </h3>
            <div role="group" aria-labelledby="quiz-tags-label" className="flex flex-wrap gap-2">
              <Chip pressed={draft.tags.length === 0} onClick={() => set({ tags: [] })}>
                {t('quiz.setup.allTags')}
              </Chip>
              {tags.map((tag) => (
                <Chip
                  key={tag}
                  pressed={draft.tags.includes(tag)}
                  onClick={() => set({ tags: toggleValue(draft.tags, tag) })}
                >
                  {tag}
                </Chip>
              ))}
            </div>
          </div>
        )}

        {hasDifficulty && (
          <div className="space-y-2">
            <h3 id="quiz-difficulty-label" className="text-sm font-medium">
              {t('quiz.setup.difficulty')}
            </h3>
            <div
              role="group"
              aria-labelledby="quiz-difficulty-label"
              className="flex flex-wrap gap-2"
            >
              <Chip
                pressed={draft.difficulties.length === 0}
                onClick={() => set({ difficulties: [] })}
              >
                {t('quiz.setup.allDifficulties')}
              </Chip>
              {DIFFICULTIES.map((level) => (
                <Chip
                  key={level}
                  pressed={draft.difficulties.includes(level)}
                  onClick={() => set({ difficulties: toggleValue(draft.difficulties, level) })}
                >
                  {t(DIFFICULTY_LABEL[level])}
                </Chip>
              ))}
            </div>
          </div>
        )}

        {numberSpan ? (
          <div className="space-y-2">
            <div className="grid grid-cols-2 gap-3">
              <TextField
                label={t('quiz.setup.rangeFrom')}
                type="number"
                inputMode="numeric"
                min={1}
                value={draft.rangeFrom}
                placeholder={String(numberSpan.min)}
                onChange={(e) => set({ rangeFrom: e.target.value })}
              />
              <TextField
                label={t('quiz.setup.rangeTo')}
                type="number"
                inputMode="numeric"
                min={1}
                value={draft.rangeTo}
                placeholder={String(numberSpan.max)}
                onChange={(e) => set({ rangeTo: e.target.value })}
              />
            </div>
            <p className="text-sm text-muted">
              {t('quiz.setup.rangeHint', { min: numberSpan.min, max: numberSpan.max })}
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted">{t('quiz.setup.rangeNeedsOne')}</p>
        )}

        {draft.mode === 'exam' && (
          <div className="space-y-2">
            <h3 id="quiz-time-label" className="text-sm font-medium">
              {t('quiz.setup.time')}
            </h3>
            {fixedMin !== null ? (
              <FixedTime minutes={fixedMin} />
            ) : (
              <div role="group" aria-labelledby="quiz-time-label" className="flex flex-wrap gap-2">
                {timeChoices(quiz).map((m) => (
                  <Chip
                    key={m ?? 'none'}
                    pressed={draft.timeMin === m}
                    onClick={() => set({ timeMin: m })}
                  >
                    {m === null ? t('quiz.setup.timeNone') : t('quiz.setup.timeMin', { n: m })}
                  </Chip>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="divide-y divide-border">
          <Switch
            label={t('quiz.setup.shuffleQuestions')}
            checked={draft.shuffleQuestions}
            onChange={(v) => set({ shuffleQuestions: v })}
            className="py-1"
          />
          <Switch
            label={t('quiz.setup.shuffleOptions')}
            description={t('quiz.setup.shuffleOptionsHint')}
            checked={draft.shuffleOptions}
            onChange={(v) => set({ shuffleOptions: v })}
            className="py-1"
          />
        </div>
      </section>

      {/* Dưới 640px nút Bắt đầu nằm cố định trên BottomNav để khỏi phải cuộn. */}
      <div className="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 flex flex-wrap items-center gap-3 border-t border-border bg-bg/95 px-4 py-2 backdrop-blur sm:static sm:rounded-2xl sm:border sm:bg-surface sm:p-4 sm:backdrop-blur-none">
        {startError && (
          <p role="alert" className="w-full text-sm text-danger">
            {startError}
          </p>
        )}
        <p className="min-w-0 flex-1 text-sm" aria-live="polite">
          {planned > 0 ? (
            <>
              <span className="font-semibold tabular-nums">{formatCount(planned)}</span>{' '}
              <span className="text-muted">{t('quiz.setup.plannedSuffix')}</span>
            </>
          ) : (
            <span className="text-danger">{t('quiz.setup.plannedNone')}</span>
          )}
        </p>
        <Button
          onClick={onStart}
          disabled={planned === 0 || !modes.includes(draft.mode)}
          loading={starting}
        >
          {t('quiz.setup.start')}
          {!starting && <ArrowRight className="size-4" aria-hidden="true" />}
        </Button>
      </div>
    </div>
  );
}
