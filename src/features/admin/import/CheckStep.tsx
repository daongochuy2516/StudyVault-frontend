import {
  CircleAlert,
  CircleCheck,
  MessageSquareWarning,
  TriangleExclamationPoint,
  WandSparkles,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Asset } from '../../../api/assets';
import type { QuestionInput } from '../../../api/quizzes';
import { Button, Switch, useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatCount } from '../../../lib/format';
import type { ImportQuestion, QuizData } from '../../quiz/types';
import { QuestionEditor } from '../quiz/QuestionEditor';
import type { Analysis, CheckRow } from './analyze';
import { CheckRows, IssueLine } from './CheckRows';
import { ComparePanel } from './ComparePanel';
import type { WizardTarget } from './draft';
import {
  autoFixChanges,
  autoFixCount,
  duplicateNumberCount,
  editorSection,
  inputToImportQuestion,
  rawToQuizQuestion,
  rowToQuizQuestion,
} from './editing';
import { FixPromptModal } from './FixPromptModal';
import { MissingAssetsPanel, payloadAssetRefs, type PendingAssets } from './MissingAssetsPanel';
import type { PreparedAsset } from '../lesson/imageUpload';

/** Ảnh `asset:` của quiz đang nhập so với không gian đích (batch E, D-52). */
export interface QuizAssetsCheck {
  /** Đã biết không gian đích (quiz có sẵn hoặc không gian của quiz mới). */
  hasSpace: boolean;
  loading: boolean;
  /** Ảnh quiz đích dùng được: dùng chung + riêng của quiz đích. */
  usable: readonly Asset[] | undefined;
  /** Mọi tên đã có trong không gian. */
  takenNames: ReadonlySet<string>;
  /** Tệp đã chọn, tải lên ở bước Lưu. */
  pending: PendingAssets;
  onPick: (name: string, prepared: PreparedAsset) => void;
  onRemove: (name: string) => void;
}

export interface CheckStepProps {
  analysis: Analysis;
  problemsOnly: boolean;
  onProblemsOnly: (value: boolean) => void;
  onOverrides: (changes: { qid: string; question: ImportQuestion | null }[]) => void;
  target: WizardTarget;
  onTarget: (patch: Partial<WizardTarget>) => void;
  targetQuiz: QuizData | undefined;
  targetLoading: boolean;
  onGoPaste: () => void;
  /** Có: hiện mục "Ảnh trong quiz" (ảnh còn thiếu, chọn tệp để tải khi lưu). */
  assets?: QuizAssetsCheck;
}

/** Bước 5: bảng kiểm tra, sửa tại chỗ, sửa tự động, prompt sửa lỗi, so với quiz đích (P3-15, P3-16). */
export function CheckStep({
  analysis,
  problemsOnly,
  onProblemsOnly,
  onOverrides,
  target,
  onTarget,
  targetQuiz,
  targetLoading,
  onGoPaste,
  assets,
}: CheckStepProps) {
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
  const duplicateNumbers = duplicateNumberCount(analysis);
  const hasIssues = analysis.errors.length > 0 || analysis.warnings.length > 0;
  const duplicates = analysis.warnings.filter(
    (w) => w.code === 'W_DUP_STEM' && w.params?.existing,
  ).length;
  const tagSuggestions = useMemo(
    () => [...new Set(analysis.rows.flatMap((r) => r.question.tags))].sort(),
    [analysis.rows],
  );

  const openEditor = (row: CheckRow) => {
    setEditing((prev) => ({ row, session: (prev?.session ?? 0) + 1 }));
    setEditorOpen(true);
  };

  const onAutoFix = () => {
    const changes = autoFixChanges(analysis);
    onOverrides(changes);
    notify.success(t('import.check.autoFixed', { count: formatCount(changes.length) }));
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
        {analysis.errorRows.length > 0 && (
          <p className="flex items-start gap-2 text-sm text-danger">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('import.check.errorsBlock')}
          </p>
        )}
        {duplicateNumbers > 0 && (
          <p className="flex items-start gap-2 text-sm text-danger">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('import.check.duplicatesBlock', { count: formatCount(duplicateNumbers) })}
          </p>
        )}
        {analysis.globalWarnings.length > 0 && (
          <div className="flex items-start gap-2">
            <TriangleExclamationPoint
              className="mt-0.5 size-4 shrink-0 text-warning"
              aria-hidden="true"
            />
            <ul className="flex flex-col gap-0.5">
              {analysis.globalWarnings.map((w, i) => (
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
              onClick={onAutoFix}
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

      <ComparePanel
        payload={analysis.payload}
        target={target}
        onTarget={onTarget}
        quiz={targetQuiz}
        quizLoading={targetLoading}
        duplicateCount={duplicates}
      />

      {assets && <QuizAssetsSection payload={analysis.payload} assets={assets} />}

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
          tagSuggestions={tagSuggestions}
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

function QuizAssetsSection({
  payload,
  assets,
}: {
  payload: Analysis['payload'];
  assets: QuizAssetsCheck;
}) {
  const refs = useMemo(() => payloadAssetRefs(payload), [payload]);
  const usableNames = useMemo(() => new Set(assets.usable?.map((a) => a.name)), [assets.usable]);
  if (refs.length === 0) return null;
  const missing = refs.filter((n) => !usableNames.has(n));
  return (
    <section aria-labelledby="quiz-assets-title" className="flex flex-col gap-3">
      <h4 id="quiz-assets-title" className="text-base font-semibold text-text">
        {t('quizMedia.wizard.title')}
      </h4>
      {!assets.hasSpace ? (
        <p className="text-sm text-muted">{t('quizMedia.wizard.noTarget')}</p>
      ) : assets.loading ? (
        <p className="text-sm text-muted" role="status">
          {t('import.target.loading')}
        </p>
      ) : missing.length === 0 && assets.pending.size === 0 ? (
        <p className="flex items-start gap-2 text-sm text-success" role="status">
          <CircleCheck className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('quizMedia.wizard.allPresent', { count: formatCount(refs.length) })}
        </p>
      ) : (
        <MissingAssetsPanel
          mode="deferred"
          missing={missing}
          takenAssetNames={assets.takenNames}
          pending={assets.pending}
          onPick={assets.onPick}
          onRemove={assets.onRemove}
        />
      )}
    </section>
  );
}
