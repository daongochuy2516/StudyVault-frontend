import {
  CircleAlert,
  FileText,
  MessageSquareWarning,
  TriangleExclamationPoint,
  WandSparkles,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { QuestionInput } from '../../../api/quizzes';
import { Button, Switch, useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';
import type { ImportQuestion } from '../../quiz/types';
import { QuestionEditor } from '../quiz/QuestionEditor';
import { isInformational, type Analysis, type CheckRow } from '../import/analyze';
import { CheckRows, IssueLine } from '../import/CheckRows';
import {
  autoFixChanges,
  autoFixCount,
  duplicateNumberCount,
  editorSection,
  inputToImportQuestion,
  rawToQuizQuestion,
  rowToQuizQuestion,
} from '../import/editing';
import { FixPromptModal } from '../import/FixPromptModal';
import { AnswerPagesPanel } from './AnswerPagesPanel';
import type { PaperPdf } from './paperPdf';

/** Số câu trùng nhãn trong một phần (W_KEY_LABEL_DUP): chặn bước Lưu. */
export function labelDupCount(analysis: Analysis): number {
  return analysis.warnings.filter((w) => w.code === 'W_KEY_LABEL_DUP').length;
}

export interface PaperCheckStepProps {
  analysis: Analysis;
  pdf: PaperPdf;
  onPdf: (pdf: PaperPdf) => void;
  answerPagesConfirmed: boolean;
  onAnswerPagesConfirmed: (value: boolean) => void;
  problemsOnly: boolean;
  onProblemsOnly: (value: boolean) => void;
  onOverrides: (changes: { qid: string; question: ImportQuestion | null }[]) => void;
  onGoPaste: () => void;
}

/**
 * Bước 5: kiểm bảng đáp án (lỗi, cảnh báo W_KEY_*, sửa tại chỗ, sửa tự động, prompt sửa lỗi), đối chiếu
 * số trang với file PDF và xử lý trang đáp án còn trong file. Số trang ở bước này tính theo file gốc.
 */
export function PaperCheckStep({
  analysis,
  pdf,
  onPdf,
  answerPagesConfirmed,
  onAnswerPagesConfirmed,
  problemsOnly,
  onProblemsOnly,
  onOverrides,
  onGoPaste,
}: PaperCheckStepProps) {
  const notify = useNotify();
  const [editing, setEditing] = useState<{ row: CheckRow; session: number } | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [fixOpen, setFixOpen] = useState(false);
  const [fixSession, setFixSession] = useState(0);

  const allRows = useMemo<CheckRow[]>(
    () => [...analysis.errorRows, ...analysis.rows],
    [analysis.errorRows, analysis.rows],
  );
  const rows = problemsOnly ? allRows.filter((r) => r.status !== 'ok') : allRows;
  const warningRows = analysis.rows.filter((r) => r.status === 'warning').length;
  const okRows = analysis.rows.length - warningRows;
  const fixable = autoFixCount(analysis);
  const duplicates = duplicateNumberCount(analysis);
  const labelDups = labelDupCount(analysis);
  // Cảnh báo chỉ để báo (trang đáp án, LaTeX đã sửa) không có gì để AI sửa.
  const hasIssues =
    analysis.errors.length > 0 || analysis.warnings.some((w) => !isInformational(w));
  // Trang đáp án có mục riêng bên dưới.
  const globalWarnings = analysis.globalWarnings.filter((w) => w.code !== 'W_KEY_ANSWER_PAGES');
  const keyPages = analysis.meta.pages;

  const openEditor = (row: CheckRow) => {
    setEditing((prev) => ({ row, session: (prev?.session ?? 0) + 1 }));
    setEditorOpen(true);
  };

  const row = editing?.row ?? null;
  const editorQuestion = row
    ? row.kind === 'question'
      ? rowToQuizQuestion(row)
      : rawToQuizQuestion(row)
    : null;
  const sectionKey = row ? (row.sectionKey ?? '') : '';
  const sectionTitle = row ? (row.sectionTitle ?? sectionKey) : '';

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4">
        <p className="text-sm text-text" role="status">
          {t('import.check.summary', {
            ok: formatCount(okRows),
            warnings: formatCount(warningRows),
            errors: formatCount(analysis.errorRows.length),
          })}
        </p>
        <p className="flex items-start gap-2 text-sm text-muted">
          <FileText className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {keyPages === null
            ? t('paperImport.check.pdfPages', { pages: formatCount(pdf.originalPages) })
            : t('paperImport.check.pdfPagesKey', {
                pages: formatCount(pdf.originalPages),
                key: formatCount(keyPages),
              })}
        </p>
        {analysis.errorRows.length > 0 && (
          <p className="flex items-start gap-2 text-sm text-danger">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('import.check.errorsBlock')}
          </p>
        )}
        {duplicates > 0 && (
          <p className="flex items-start gap-2 text-sm text-danger">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('paperImport.check.duplicatesBlock', { count: formatCount(duplicates) })}
          </p>
        )}
        {labelDups > 0 && (
          <p className="flex items-start gap-2 text-sm text-danger">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('paperImport.check.labelDupBlock', { count: formatCount(labelDups) })}
          </p>
        )}
        {globalWarnings.length > 0 && (
          <div className="flex items-start gap-2">
            <TriangleExclamationPoint
              className="mt-0.5 size-4 shrink-0 text-warning"
              aria-hidden="true"
            />
            <ul className="flex flex-col gap-0.5">
              {globalWarnings.map((w, i) => (
                <IssueLine key={`${w.code}|${i}`} issue={w} />
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          {fixable > 0 && (
            <Button
              variant="secondary"
              icon={<WandSparkles className="size-4" aria-hidden="true" />}
              onClick={() => {
                const changes = autoFixChanges(analysis);
                onOverrides(changes);
                notify.success(t('import.check.autoFixed', { count: formatCount(changes.length) }));
              }}
            >
              {t('import.check.autoFix', { count: formatCount(fixable) })}
            </Button>
          )}
          {hasIssues && (
            <Button
              variant="secondary"
              icon={<MessageSquareWarning className="size-4" aria-hidden="true" />}
              onClick={() => {
                setFixSession((n) => n + 1);
                setFixOpen(true);
              }}
            >
              {t('import.check.fixPrompt')}
            </Button>
          )}
        </div>
      </div>

      <AnswerPagesPanel
        // Đổi file / bảng đáp án báo trang khác: điền lại ô trang cần bỏ.
        key={`${pdf.original.name}|${pdf.originalPages}|${analysis.meta.answerPages.join(',')}`}
        pdf={pdf}
        onPdf={onPdf}
        answerPages={analysis.meta.answerPages}
        confirmed={answerPagesConfirmed}
        onConfirm={onAnswerPagesConfirmed}
      />

      <div className="flex flex-col gap-3">
        <Switch
          checked={problemsOnly}
          onChange={onProblemsOnly}
          label={t('import.check.problemsOnly')}
          className="max-w-md"
        />
        {rows.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border p-4 text-sm text-muted">
            {problemsOnly ? t('import.check.noProblems') : t('import.check.empty')}
          </p>
        ) : (
          <CheckRows rows={rows} resetKey={problemsOnly ? 'problems' : 'all'} onEdit={openEditor} />
        )}
      </div>

      {editing && editorQuestion && (
        <QuestionEditor
          key={editing.session}
          itemId=""
          sections={[editorSection(sectionKey, sectionTitle)]}
          question={editorQuestion}
          defaultSectionId={sectionKey}
          tagSuggestions={[]}
          variant="modal"
          open={editorOpen}
          onClose={() => setEditorOpen(false)}
          title={
            editorQuestion.number >= 1
              ? t('import.check.editTitle', { section: sectionKey, n: editorQuestion.number })
              : t('import.check.editTitleNoNumber', { section: sectionKey })
          }
          onSave={(input: QuestionInput) => {
            onOverrides([{ qid: editing.row.qid, question: inputToImportQuestion(input) }]);
            notify.success(t('import.check.saved'));
          }}
          onDelete={() => {
            onOverrides([{ qid: editing.row.qid, question: null }]);
            notify.success(t('import.check.deleted'));
          }}
        />
      )}

      <FixPromptModal
        key={fixSession}
        open={fixOpen}
        onClose={() => setFixOpen(false)}
        analysis={analysis}
        onGoPaste={() => {
          setFixOpen(false);
          onGoPaste();
        }}
      />
    </div>
  );
}
