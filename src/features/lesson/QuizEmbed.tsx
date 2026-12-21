import {
  CircleCheck,
  CircleHelp,
  CircleX,
  LoaderCircle,
  RotateCcw,
  TriangleAlert,
  WifiOff,
} from 'lucide-react';
import {
  Fragment,
  useCallback,
  useId,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from 'react';
import { useAssetUrls } from '../../api/assets';
import {
  useCheckEmbeddedAnswer,
  useEmbeddedQuestions,
  type EmbedAsset,
  type EmbedQuestion,
  type EmbeddedQuestion,
} from '../../api/embeds';
import { errorMessage } from '../../api/errors';
import { useLesson } from '../../api/lessons';
import { isBrowserOffline, isNetworkError } from '../../api/offline';
import { useSpaceRights } from '../../api/spaces';
import { MarkdownAssetsProvider, useMarkdownAssets } from '../../components/markdown/assets';
import { Button, TextField, cx } from '../../components/ui';
import {
  decodeBase64Url,
  parseQuizRefList,
  QUIZ_EMBED_MAX_REFS,
  type QuizRef,
} from '../../formats/quizBlocks';
import { parseInlineQuestion } from '../../formats/quizEmbed';
import type { SvlfIssue } from '../../formats/svlf';
import { t } from '../../i18n/t';
import { svlfIssueMessage } from '../admin/lesson/svlfIssueText';
import { grade, isBlank, type Choice } from '../quiz/engine';
import { OptionList } from '../quiz/OptionList';
import { QuizText } from '../quiz/QuizText';
import type { PlayerQuestion, QuizAnswer, QuizQuestion } from '../quiz/types';
import { useLessonItem } from './annotations/lessonItemContext';

/*
  Câu hỏi nhúng trong bài học (P6-16, khối `:::quiz` của SVLF v2, D-46). Markdown.tsx đổi khối thành
  <sv-quiz> rồi gọi component này (tải lười) với thuộc tính đã qua sanitize:
    - item + refs: câu của một quiz cùng không gian, tải bằng get_embedded_questions; cần biết bài
      đang đọc (LessonItemContext do trình đọc đặt). Xem trước (trình soạn, wizard) không có bài đang
      đọc → khung giữ chỗ. Chấm trên máy chủ bằng check_embedded_answers (023, D-51): đáp án và lời
      giải chỉ về sau khi trả lời; mất mạng thì báo cần mạng + Thử lại. Không ghi lượt làm.
    - inline: base64url của JSON một câu SVQF, giải mã + kiểm bằng zod (cùng hàm với trình soạn).
      Chấm ngay trên máy (engine/grade.ts): nội dung câu nằm sẵn trong bài.
    - error: khối hỏng.
  Khối hỏng / câu không tìm thấy: người soạn thấy khung báo lỗi, người học không thấy gì. Câu của quiz
  chỉ cho thi: người học nhận `missing` (không thấy gì), người soạn thấy câu kèm khung nhắc.
*/

export interface QuizEmbedProps {
  item?: string;
  refs?: string;
  inline?: string;
  error?: string;
}

export default function QuizEmbed({ item, refs, inline, error }: QuizEmbedProps) {
  if (error !== undefined) return <EmbedProblem message={syntaxMessage(error)} />;
  if (inline !== undefined) return <InlineEmbed data={inline} />;
  if (item !== undefined && refs !== undefined) return <RefEmbed item={item} refs={refs} />;
  return <EmbedProblem message={syntaxMessage('syntax')} />;
}

function issueText(code: SvlfIssue['code'], params?: SvlfIssue['params']): string {
  return svlfIssueMessage({ code, path: 'body', params });
}

function syntaxMessage(error: string): string {
  return error === 'refs_limit'
    ? issueText('W_QUIZ_REFS', { max: QUIZ_EMBED_MAX_REFS })
    : issueText('W_QUIZ_SYNTAX', { reason: error });
}

// ---- Khối hỏng: chỉ người soạn thấy ------------------------------------------------------------

/**
 * Người xem có sửa được bài không. Ngoài trình đọc (xem trước của trình soạn / wizard: chỉ người
 * soạn mở được) coi như có. Trong trình đọc hỏi can_edit_space của không gian chứa bài.
 */
function useCanEditLesson(): boolean {
  const lesson = useLessonItem();
  const lessonQuery = useLesson(lesson?.itemId, { enabled: lesson !== null });
  const rights = useSpaceRights(lessonQuery.data?.space_id ?? '');
  if (lesson === null) return true;
  return rights.data?.canEdit === true;
}

function EmbedProblem({ message, title }: { message: string; title?: string }) {
  const canEdit = useCanEditLesson();
  if (!canEdit) return null;
  return (
    <div
      role="note"
      data-quiz-embed="error"
      className="flex items-start gap-3 rounded-xl border border-dashed border-warning bg-warning/10 p-4 text-sm"
    >
      <TriangleAlert className="mt-0.5 size-5 shrink-0 text-warning" aria-hidden="true" />
      <div className="min-w-0 space-y-1">
        <p className="font-semibold text-text">{title ?? t('embeds.problem.title')}</p>
        <p className="text-text">{message}</p>
        <p className="text-muted">{t('embeds.problem.hint')}</p>
      </div>
    </div>
  );
}

// ---- Câu inline: chấm trên máy -------------------------------------------------------------------

function InlineEmbed({ data }: { data: string }) {
  const parsed = useMemo(() => {
    const json = decodeBase64Url(data);
    return json === null ? null : parseInlineQuestion(json);
  }, [data]);
  if (parsed === null) return <EmbedProblem message={issueText('W_QUIZ_JSON')} />;
  if (!parsed.ok) {
    if (parsed.kind === 'json') return <EmbedProblem message={issueText('W_QUIZ_JSON')} />;
    const first = parsed.issues[0];
    return (
      <EmbedProblem
        message={issueText('W_QUIZ_QUESTION', {
          ...first?.params,
          field: first?.path ?? '',
          code: first?.code ?? 'E_INVALID',
        })}
      />
    );
  }
  return <EmbeddedQuestionCard question={parsed.question} />;
}

/** Câu có sẵn đáp án (inline): chấm bằng engine/grade.ts ngay khi trả lời. */
export function EmbeddedQuestionCard({
  question,
  label,
}: {
  question: QuizQuestion;
  label?: string;
}) {
  const [choice, setChoice] = useState<Choice | null>(null);
  const [checked, setChecked] = useState(false);
  const state: CheckState = checked
    ? {
        phase: 'graded',
        ok: grade(question, choice) === 'correct',
        answer: question.answer,
        explanation: question.explanation_md,
      }
    : { phase: 'answering' };
  return (
    <QuestionCardView
      question={question}
      label={label}
      choice={choice}
      onChoice={setChoice}
      state={state}
      onCheck={() => setChecked(true)}
      onReset={() => {
        setChoice(null);
        setChecked(false);
      }}
    />
  );
}

// ---- Câu tham chiếu quiz: chấm trên máy chủ ------------------------------------------------------

function RefEmbed({ item, refs }: { item: string; refs: string }) {
  const lesson = useLessonItem();
  const parsed = useMemo(() => parseQuizRefList(refs), [refs]);
  if (!parsed.ok) return <EmbedProblem message={syntaxMessage(parsed.error)} />;
  if (lesson === null) {
    return (
      <div
        data-quiz-embed="preview"
        className="flex items-start gap-3 rounded-xl border border-dashed border-border bg-surface-2 p-4 text-sm"
      >
        <CircleHelp className="mt-0.5 size-5 shrink-0 text-accent" aria-hidden="true" />
        <div className="min-w-0 space-y-1">
          <p className="font-medium break-words text-text">
            {t('embeds.previewRef', {
              item,
              refs: parsed.refs.map((r) => `${r.section}/${r.number}`).join(', '),
            })}
          </p>
          <p className="text-muted">{t('embeds.previewRefBody')}</p>
        </div>
      </div>
    );
  }
  return <RefEmbedLoaded lessonItemId={lesson.itemId} item={item} refs={parsed.refs} />;
}

function refParams(row: EmbeddedQuestion) {
  return { item: row.ref.item, ref: `${row.ref.section}/${row.ref.number}` };
}

function RefEmbedLoaded({
  lessonItemId,
  item,
  refs,
}: {
  lessonItemId: string;
  item: string;
  refs: QuizRef[];
}) {
  const query = useEmbeddedQuestions(lessonItemId, item, refs);
  const canEdit = useCanEditLesson();
  if (query.isPending) {
    return (
      <div
        role="status"
        aria-label={t('embeds.loading')}
        data-quiz-embed="loading"
        className="h-32 animate-pulse rounded-xl border border-border bg-surface-2"
      />
    );
  }
  if (query.isError) {
    return (
      <div
        role="alert"
        data-quiz-embed="load-error"
        className="flex flex-wrap items-center gap-3 rounded-xl border border-border bg-surface p-4 text-sm"
      >
        <TriangleAlert className="size-5 shrink-0 text-danger" aria-hidden="true" />
        <p className="min-w-0 flex-1 text-text">
          {t('embeds.loadError')} {errorMessage(query.error)}
        </p>
        <Button variant="secondary" size="sm" onClick={() => void query.refetch()}>
          {t('embeds.reload')}
        </Button>
      </div>
    );
  }
  // Người học không thấy câu không tìm thấy; hết câu để hiện thì không để lại khung rỗng.
  const rows = canEdit ? query.data : query.data.filter((row) => !row.missing);
  if (rows.length === 0) return null;
  return (
    <div data-quiz-embed="group" className="flex flex-col gap-4">
      {rows.map((row) =>
        row.missing ? (
          <EmbedProblem
            key={`${row.ref.section}/${row.ref.number}`}
            message={t('embeds.problem.missing', refParams(row))}
          />
        ) : (
          <Fragment key={row.question.id}>
            {/* Chỉ người sửa được nhận câu của quiz kín; người học nhận `missing` (đã lọc ở trên). */}
            {canEdit && row.learnerHidden && (
              <EmbedProblem
                title={t('embeds.learnerHidden.title')}
                message={t('embeds.learnerHidden', refParams(row))}
              />
            )}
            <ServerCheckedQuestion
              lessonItemId={lessonItemId}
              question={row.question}
              checkable={row.checkable}
              assets={row.assets}
              label={t('embeds.labelRef', { n: row.question.number, section: row.sectionTitle })}
            />
          </Fragment>
        ),
      )}
    </div>
  );
}

const NO_ASSETS: EmbedAsset[] = [];

/**
 * Ảnh `asset:` của câu nhúng: URL ký từ ảnh đề + phương án mà get_embedded_questions trả, cộng ảnh
 * check_embedded_answers trả (thêm ảnh lời giải của câu chấm được), tên nào không có thì hỏi provider
 * của bài (ảnh của chính bài học / ảnh dùng chung).
 */
function EmbedAssets({ assets, children }: { assets: EmbedAsset[]; children: ReactNode }) {
  const parent = useMarkdownAssets();
  const own = useAssetUrls(assets.length > 0 ? assets : undefined);
  const ownResolve = own.resolve;
  const parentResolve = parent.resolve;
  const resolve = useCallback(
    (name: string) => ownResolve(name) ?? parentResolve?.(name),
    [ownResolve, parentResolve],
  );
  return (
    <MarkdownAssetsProvider resolve={resolve} pending={own.pending || parent.pending === true}>
      {children}
    </MarkdownAssetsProvider>
  );
}

/** Gộp hai danh sách ảnh theo tên (tên trùng: giữ cái đầu). */
function mergeAssets(a: EmbedAsset[], b: EmbedAsset[]): EmbedAsset[] {
  if (b.length === 0) return a;
  if (a.length === 0) return b;
  const known = new Set(a.map((x) => x.name));
  const added = b.filter((x) => !known.has(x.name));
  return added.length === 0 ? a : [...a, ...added];
}

function ServerCheckedQuestion({
  lessonItemId,
  question,
  checkable,
  assets: questionAssets,
  label,
}: {
  lessonItemId: string;
  question: EmbedQuestion;
  /** false: server báo trước là không chấm được (khỏi để người học trả lời rồi mới báo). */
  checkable: boolean;
  /** Ảnh đề + phương án (get_embedded_questions). */
  assets: EmbedAsset[];
  label?: string;
}) {
  const mutation = useCheckEmbeddedAnswer(lessonItemId);
  const [choice, setChoice] = useState<Choice | null>(null);
  // Ảnh từ các lần chấm (thêm ảnh lời giải), giữ qua các lần "Làm lại".
  const [checkedAssets, setCheckedAssets] = useState<EmbedAsset[]>(NO_ASSETS);
  const assets = useMemo(
    () => mergeAssets(questionAssets, checkedAssets),
    [questionAssets, checkedAssets],
  );

  const send = (c: Choice) => {
    mutation.mutate(
      { q: question.id, c },
      {
        onSuccess: (data) => {
          if (data.assets.length > 0) setCheckedAssets((prev) => mergeAssets(prev, data.assets));
        },
      },
    );
  };

  let state: CheckState;
  if (!checkable) state = { phase: 'uncheckable', upfront: true };
  else if (mutation.isPending) state = { phase: 'checking' };
  else if (mutation.isError) {
    const offline = isNetworkError(mutation.error) || isBrowserOffline();
    state = {
      phase: 'failed',
      offline,
      message: offline
        ? t('embeds.check.offline')
        : t('embeds.check.failed', { message: errorMessage(mutation.error) }),
    };
  } else if (mutation.isSuccess) {
    const row = mutation.data.row;
    state = row.checkable
      ? { phase: 'graded', ok: row.ok, answer: row.answer, explanation: row.explanation_md }
      : { phase: 'uncheckable', upfront: false };
  } else state = { phase: 'answering' };

  return (
    <EmbedAssets assets={assets}>
      <QuestionCardView
        question={question}
        label={label}
        choice={choice}
        onChoice={setChoice}
        state={state}
        onCheck={send}
        onRetry={() => {
          const last = mutation.variables;
          if (last && last.c !== null && !isBlank(last.c)) send(last.c);
        }}
        onReset={() => {
          mutation.reset();
          setChoice(null);
        }}
      />
    </EmbedAssets>
  );
}

// ---- Khung một câu hỏi (dùng chung) -------------------------------------------------------------

type CheckState =
  | { phase: 'answering' }
  | { phase: 'checking' }
  | { phase: 'graded'; ok: boolean; answer: QuizAnswer; explanation: string | null }
  /** upfront: biết trước khi trả lời (get_embedded_questions), không có gì để "Làm lại". */
  | { phase: 'uncheckable'; upfront: boolean }
  | { phase: 'failed'; offline: boolean; message: string };

/** Id phương án đang chọn (cho OptionList). */
function pickedIds(choice: Choice | null): string[] {
  if (choice === null) return [];
  return typeof choice === 'string' ? [choice] : choice;
}

function QuestionCardView({
  question,
  label,
  choice,
  onChoice,
  state,
  onCheck,
  onRetry,
  onReset,
}: {
  question: EmbedQuestion;
  label?: string;
  choice: Choice | null;
  onChoice: (choice: Choice | null) => void;
  state: CheckState;
  onCheck: (choice: Choice) => void;
  onRetry?: () => void;
  onReset: () => void;
}) {
  const stemId = useId();
  const locked = state.phase !== 'answering';
  const graded = state.phase === 'graded' ? state : null;

  const pick = (id: string) => {
    if (locked) return;
    if (question.type === 'multiple') {
      const current = pickedIds(choice);
      const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
      onChoice(next.length > 0 ? next : null);
      return;
    }
    // Một đáp án: chấm ngay khi chọn (như luyện tập).
    onChoice(id);
    onCheck(id);
  };

  const check = (e?: FormEvent) => {
    e?.preventDefault();
    if (!locked && choice !== null && !isBlank(choice)) onCheck(choice);
  };

  let live = '';
  if (graded) live = graded.ok ? t('embeds.correct') : t('embeds.wrong');
  else if (state.phase === 'checking') live = t('embeds.checking');
  else if (state.phase === 'failed') live = state.message;
  else if (state.phase === 'uncheckable') {
    live = state.upfront ? t('embeds.uncheckableUpfront') : t('embeds.uncheckable');
  }

  const accepted =
    question.type === 'short_text' && graded && Array.isArray(graded.answer) ? graded.answer : [];
  // OptionList tô đúng / sai theo `answer`: chỉ đưa đáp án sau khi chấm, kể cả khi payload còn đáp
  // án (bước 1) để không lộ gì trước khi trả lời.
  const shown: Pick<PlayerQuestion, 'type' | 'answer'> = {
    type: question.type,
    answer: graded ? graded.answer : null,
  };

  let control: ReactNode;
  if (question.type === 'short_text') {
    control = (
      <form onSubmit={check} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <TextField
          label={t('embeds.shortTextLabel')}
          value={typeof choice === 'string' ? choice : ''}
          onChange={(e) => onChoice(e.target.value === '' ? null : e.target.value)}
          disabled={locked}
          autoComplete="off"
          spellCheck={false}
          maxLength={500}
          fieldClassName="min-w-0 flex-1"
          // Markdown bài học đặt [&_input]:mr-2 cho ô tick của danh sách công việc.
          className="mr-0!"
        />
        {!locked && (
          <Button type="submit" disabled={isBlank(choice)}>
            {t('embeds.check')}
          </Button>
        )}
      </form>
    );
  } else {
    control = (
      <>
        <OptionList
          question={shown}
          options={question.options}
          selected={pickedIds(choice)}
          reveal={graded !== null}
          interactive
          locked={locked}
          onSelect={pick}
          labelledBy={stemId}
        />
        {question.type === 'multiple' && !locked && (
          <div className="flex flex-wrap items-center gap-3">
            <Button onClick={() => check()} disabled={isBlank(choice)}>
              {t('embeds.check')}
            </Button>
            <p className="text-sm text-muted">{t('embeds.multipleHint')}</p>
          </div>
        )}
      </>
    );
  }

  const resetButton = (
    <Button
      variant="secondary"
      className="w-fit"
      onClick={onReset}
      icon={<RotateCcw className="size-4" aria-hidden="true" />}
    >
      {t('embeds.retry')}
    </Button>
  );

  return (
    <section
      aria-labelledby={stemId}
      aria-busy={state.phase === 'checking' || undefined}
      data-quiz-embed="question"
      className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4 sm:p-5 print:break-inside-avoid"
    >
      <p className="flex items-center gap-2 text-sm font-medium text-accent">
        <CircleHelp className="size-4 shrink-0" aria-hidden="true" />
        <span>{t('embeds.label')}</span>
        {label && <span className="min-w-0 truncate font-normal text-muted">· {label}</span>}
      </p>
      <div id={stemId}>
        <QuizText md={question.stem_md} variant="stem" className="font-medium" />
      </div>
      {control}

      {state.phase === 'checking' && (
        <p
          aria-hidden="true"
          data-quiz-embed="checking"
          className="flex items-center gap-2 text-sm text-muted"
        >
          <LoaderCircle className="size-4 shrink-0 animate-spin" aria-hidden="true" />
          {t('embeds.checking')}
        </p>
      )}

      {state.phase === 'failed' && (
        <div
          data-quiz-embed={state.offline ? 'check-offline' : 'check-error'}
          className="flex flex-col gap-3 rounded-xl border border-border bg-surface-2 p-4"
        >
          <p aria-hidden="true" className="flex items-start gap-2 text-sm text-text">
            {state.offline ? (
              <WifiOff className="mt-0.5 size-4 shrink-0 text-muted" aria-hidden="true" />
            ) : (
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden="true" />
            )}
            <span className="min-w-0">{state.message}</span>
          </p>
          <div className="flex flex-wrap gap-2">
            {onRetry && <Button onClick={onRetry}>{t('embeds.reload')}</Button>}
            {resetButton}
          </div>
        </div>
      )}

      {state.phase === 'uncheckable' && (
        <div
          data-quiz-embed="uncheckable"
          className="flex flex-col gap-3 rounded-xl border border-border bg-surface-2 p-4"
        >
          <p aria-hidden="true" className="text-sm text-text">
            {live}
          </p>
          {!state.upfront && resetButton}
        </div>
      )}

      {graded && (
        <div
          className={cx(
            'flex flex-col gap-3 rounded-xl border p-4',
            graded.ok ? 'border-success/40 bg-success/10' : 'border-danger/40 bg-danger/10',
          )}
        >
          <p
            aria-hidden="true"
            className={cx(
              'flex items-center gap-2 font-semibold',
              graded.ok ? 'text-success' : 'text-danger',
            )}
          >
            {graded.ok ? (
              <CircleCheck className="size-5 shrink-0" aria-hidden="true" />
            ) : (
              <CircleX className="size-5 shrink-0" aria-hidden="true" />
            )}
            {live}
          </p>
          {accepted.length > 0 && (
            <p className="text-sm break-words text-text">
              {t('embeds.acceptedAnswers', { answers: accepted.join(' · ') })}
            </p>
          )}
          {graded.explanation && (
            <div className="flex flex-col gap-1">
              <p className="text-sm font-semibold text-text">{t('embeds.explanation')}</p>
              <QuizText md={graded.explanation} />
            </div>
          )}
          {resetButton}
        </div>
      )}
      {/* Vùng thông báo luôn có sẵn trong DOM: vùng aria-live chèn sau thường không được đọc. */}
      <p className="sr-only" aria-live="polite">
        {live}
      </p>
    </section>
  );
}
