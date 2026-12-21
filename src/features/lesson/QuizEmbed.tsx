import { CircleCheck, CircleHelp, CircleX, RotateCcw, TriangleAlert } from 'lucide-react';
import { useId, useMemo, useState, type FormEvent, type ReactNode } from 'react';
import { useEmbeddedQuestions } from '../../api/embeds';
import { errorMessage } from '../../api/errors';
import { useLesson } from '../../api/lessons';
import { useSpaceRights } from '../../api/spaces';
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
import type { QuizQuestion } from '../quiz/types';
import { useLessonItem } from './annotations/lessonItemContext';

/*
  Câu hỏi nhúng trong bài học (P6-16, khối `:::quiz` của SVLF v2, D-46). Markdown.tsx đổi khối thành
  <sv-quiz> rồi gọi component này (tải lười) với thuộc tính đã qua sanitize:
    - item + refs: câu của một quiz cùng không gian, tải bằng get_embedded_questions; cần biết bài
      đang đọc (LessonItemContext do trình đọc đặt). Xem trước (trình soạn, wizard) không có bài đang
      đọc → khung giữ chỗ.
    - inline: base64url của JSON một câu SVQF, giải mã + kiểm bằng zod (cùng hàm với trình soạn).
    - error: khối hỏng.
  Chấm ngay trên máy bằng engine/grade.ts (như luyện tập). Đáp án và giải thích có sẵn trong dữ
  liệu (như get_quiz, D-07), chỉ ẩn trên giao diện tới khi trả lời. Không ghi lượt làm.
  Khối hỏng / câu không tìm thấy: người soạn thấy khung báo lỗi, người học không thấy gì.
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

function EmbedProblem({ message }: { message: string }) {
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
        <p className="font-semibold text-text">{t('embeds.problem.title')}</p>
        <p className="text-text">{message}</p>
        <p className="text-muted">{t('embeds.problem.hint')}</p>
      </div>
    </div>
  );
}

// ---- Câu inline ----------------------------------------------------------------------------------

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

// ---- Câu tham chiếu quiz -------------------------------------------------------------------------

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
            message={t('embeds.problem.missing', {
              item: row.ref.item,
              ref: `${row.ref.section}/${row.ref.number}`,
            })}
          />
        ) : (
          <EmbeddedQuestionCard
            key={row.question.id}
            question={row.question}
            label={t('embeds.labelRef', { n: row.question.number, section: row.sectionTitle })}
          />
        ),
      )}
    </div>
  );
}

// ---- Một câu hỏi -------------------------------------------------------------------------------

/** Id phương án đang chọn (cho OptionList). */
function pickedIds(choice: Choice | null): string[] {
  if (choice === null) return [];
  return typeof choice === 'string' ? [choice] : choice;
}

export function EmbeddedQuestionCard({
  question,
  label,
}: {
  question: QuizQuestion;
  label?: string;
}) {
  const stemId = useId();
  const [choice, setChoice] = useState<Choice | null>(null);
  const [checked, setChecked] = useState(false);
  const result = checked ? grade(question, choice) : null;
  const correct = result === 'correct';

  const pick = (id: string) => {
    if (checked) return;
    if (question.type === 'multiple') {
      const current = pickedIds(choice);
      const next = current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
      setChoice(next.length > 0 ? next : null);
      return;
    }
    // Một đáp án: chấm ngay khi chọn (như luyện tập).
    setChoice(id);
    setChecked(true);
  };

  const check = (e?: FormEvent) => {
    e?.preventDefault();
    if (!checked && !isBlank(choice)) setChecked(true);
  };

  const reset = () => {
    setChoice(null);
    setChecked(false);
  };

  const feedback = result === null ? '' : correct ? t('embeds.correct') : t('embeds.wrong');
  const accepted =
    question.type === 'short_text' && Array.isArray(question.answer) ? question.answer : [];

  let control: ReactNode;
  if (question.type === 'short_text') {
    control = (
      <form onSubmit={check} className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <TextField
          label={t('embeds.shortTextLabel')}
          value={typeof choice === 'string' ? choice : ''}
          onChange={(e) => setChoice(e.target.value === '' ? null : e.target.value)}
          disabled={checked}
          autoComplete="off"
          spellCheck={false}
          maxLength={500}
          fieldClassName="min-w-0 flex-1"
          // Markdown bài học đặt [&_input]:mr-2 cho ô tick của danh sách công việc.
          className="mr-0!"
        />
        {!checked && (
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
          question={question}
          options={question.options}
          selected={pickedIds(choice)}
          reveal={checked}
          interactive
          locked={checked}
          onSelect={pick}
          labelledBy={stemId}
        />
        {question.type === 'multiple' && !checked && (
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

  return (
    <section
      aria-labelledby={stemId}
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

      {checked && result !== null && (
        <div
          className={cx(
            'flex flex-col gap-3 rounded-xl border p-4',
            correct ? 'border-success/40 bg-success/10' : 'border-danger/40 bg-danger/10',
          )}
        >
          <p
            aria-hidden="true"
            className={cx(
              'flex items-center gap-2 font-semibold',
              correct ? 'text-success' : 'text-danger',
            )}
          >
            {correct ? (
              <CircleCheck className="size-5 shrink-0" aria-hidden="true" />
            ) : (
              <CircleX className="size-5 shrink-0" aria-hidden="true" />
            )}
            {feedback}
          </p>
          {accepted.length > 0 && (
            <p className="text-sm break-words text-text">
              {t('embeds.acceptedAnswers', { answers: accepted.join(' · ') })}
            </p>
          )}
          {question.explanation_md && (
            <div className="flex flex-col gap-1">
              <p className="text-sm font-semibold text-text">{t('embeds.explanation')}</p>
              <QuizText md={question.explanation_md} />
            </div>
          )}
          <Button
            variant="secondary"
            className="w-fit"
            onClick={reset}
            icon={<RotateCcw className="size-4" aria-hidden="true" />}
          >
            {t('embeds.retry')}
          </Button>
        </div>
      )}
      {/* Vùng thông báo luôn có sẵn trong DOM: vùng aria-live chèn sau thường không được đọc. */}
      <p className="sr-only" aria-live="polite">
        {feedback}
      </p>
    </section>
  );
}
