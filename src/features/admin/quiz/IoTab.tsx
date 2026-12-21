import {
  CircleAlert,
  CircleCheck,
  Download,
  FileUp,
  TriangleExclamationPoint,
  WandSparkles,
} from 'lucide-react';
import { useMemo, useRef, useState } from 'react';
import { errorMessage } from '../../../api/errors';
import { useQuizMutations } from '../../../api/quizzes';
import {
  Badge,
  Button,
  ConfirmDialog,
  Radio,
  RadioGroup,
  Spinner,
  useNotify,
} from '../../../components/ui';
import {
  collectWarnings,
  fixDuplicateNumbers,
  fixLockSuggestions,
  fixOptionPrefixes,
  parseQuizInput,
  type FormatIssue,
  type SvqfNote,
  type WarningCode,
} from '../../../formats';
import { t } from '../../../i18n/t';
import { formatBytes, formatCount } from '../../../lib/format';
import type { ImportMode, ImportPayload, ImportResult, QuizData } from '../../quiz/types';
import { ImportHistoryPanel } from './ImportHistoryPanel';
import { groupByCode, issueLocation, issueMessage, warningGroupLabel } from './issueText';
import { exportFileName } from './quizEditorMeta';

/** File lớn hơn thế này gần như chắc không phải quiz (data.js 1149 câu ~ 600 KB). */
const MAX_FILE_BYTES = 10 * 1024 * 1024;
const ERROR_CAP = 30;
const WARNING_CAP = 10;

interface Parsed {
  fileName: string;
  size: number;
  source: 'svqf' | 'legacy';
  errors: FormatIssue[];
  payload: ImportPayload | null;
  warnings: FormatIssue[];
  notes: SvqfNote[];
}

function readText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error ?? new Error('read_failed'));
    reader.readAsText(file);
  });
}

function download(name: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const isDupNumber = (w: FormatIssue) =>
  w.code === 'W_NUMBER_GAP' && w.params?.reason === 'duplicate';

/** Tab Xuất / Nhập file (P2-54). */
export function IoTab({ quiz, slug }: { quiz: QuizData; slug: string }) {
  const notify = useNotify();
  const { exportQuiz, importQuiz } = useQuizMutations(quiz.item_id);
  const inputRef = useRef<HTMLInputElement>(null);
  const [parsing, setParsing] = useState(false);
  const [parsed, setParsed] = useState<Parsed | null>(null);
  const [readError, setReadError] = useState<string | null>(null);
  const [mode, setMode] = useState<ImportMode>('append');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const existingStems = useMemo(() => quiz.questions.map((q) => q.stem_md), [quiz.questions]);

  const onExport = async () => {
    try {
      const data = await exportQuiz.mutateAsync();
      download(exportFileName(slug), data);
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setResult(null);
    setImportError(null);
    setReadError(null);
    setParsed(null);
    if (file.size > MAX_FILE_BYTES) {
      setReadError(t('quizAdmin.io.fileTooLarge', { max: formatBytes(MAX_FILE_BYTES) }));
      return;
    }
    setParsing(true);
    try {
      const text = await readText(file);
      // Nhường một khung hình để spinner kịp hiện trước khi kiểm (1000+ câu mất vài trăm ms).
      await new Promise((r) => window.setTimeout(r, 0));
      const res = parseQuizInput(text, { existingStems });
      setParsed({
        fileName: file.name,
        size: file.size,
        source: res.source,
        errors: res.errors,
        payload: res.data,
        warnings: res.warnings,
        notes: res.notes,
      });
      setMode('append');
    } catch {
      setReadError(t('quizAdmin.io.readFailed'));
    } finally {
      setParsing(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const applyFix = (fn: (p: ImportPayload) => ImportPayload) => {
    if (!parsed?.payload) return;
    const payload = fn(parsed.payload);
    setParsed({ ...parsed, payload, warnings: collectWarnings(payload, { existingStems }) });
  };

  const payload = parsed?.payload ?? null;
  const fileKeys = useMemo(() => new Set(payload?.sections.map((s) => s.key) ?? []), [payload]);
  const totalQuestions = payload?.sections.reduce((n, s) => n + s.questions.length, 0) ?? 0;
  const existingKeys = new Set(quiz.sections.map((s) => s.key));
  const matched = quiz.sections.filter((s) => fileKeys.has(s.key));
  const matchedIds = new Set(matched.map((s) => s.id));
  const matchedQuestions = quiz.questions.filter((q) => matchedIds.has(q.section_id)).length;
  const dropped = quiz.sections.filter((s) => !fileKeys.has(s.key));

  const warnCount = (code: WarningCode) =>
    parsed?.warnings.filter((w) => w.code === code).length ?? 0;
  const dupNumbers = parsed?.warnings.filter(isDupNumber).length ?? 0;

  const runImport = async () => {
    if (!payload) return;
    setImportError(null);
    try {
      const res = await importQuiz.mutateAsync({ payload, mode });
      setResult(res);
      setParsed(null);
      notify.success(t('quizAdmin.io.imported'));
    } catch (err) {
      const message = errorMessage(err);
      setImportError(message);
      notify.error(message);
      throw err;
    }
  };

  const onImportClick = () => {
    if (mode === 'append') void runImport().catch(() => undefined);
    else setConfirmOpen(true);
  };

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <section className="flex flex-col gap-3" aria-labelledby="quiz-export-title">
        <h3 id="quiz-export-title" className="text-base font-semibold text-text">
          {t('quizAdmin.io.exportTitle')}
        </h3>
        <p className="text-sm text-muted">{t('quizAdmin.io.exportHint')}</p>
        <Button
          variant="secondary"
          className="w-fit"
          icon={<Download className="size-4" aria-hidden="true" />}
          loading={exportQuiz.isPending}
          onClick={() => void onExport()}
        >
          {t('quizAdmin.io.export', { file: exportFileName(slug) })}
        </Button>
      </section>

      <section className="flex flex-col gap-4" aria-labelledby="quiz-import-title">
        <div className="flex flex-col gap-1">
          <h3 id="quiz-import-title" className="text-base font-semibold text-text">
            {t('quizAdmin.io.importTitle')}
          </h3>
          <p className="text-sm text-muted">{t('quizAdmin.io.importHint')}</p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <input
            ref={inputRef}
            type="file"
            accept=".json,.js,application/json,text/javascript"
            className="sr-only"
            tabIndex={-1}
            aria-label={t('quizAdmin.io.pickFile')}
            onChange={(e) => void onFile(e.target.files?.[0])}
          />
          <Button
            icon={<FileUp className="size-4" aria-hidden="true" />}
            onClick={() => inputRef.current?.click()}
            loading={parsing}
          >
            {t('quizAdmin.io.pickFile')}
          </Button>
          {parsing && (
            <span className="inline-flex items-center gap-2 text-sm text-muted" role="status">
              <Spinner size="sm" />
              {t('quizAdmin.io.parsing')}
            </span>
          )}
        </div>
        {readError && (
          <p className="text-sm text-danger" role="alert">
            {readError}
          </p>
        )}

        {result && (
          <div
            role="status"
            className="flex items-start gap-2 rounded-xl border border-success bg-surface p-3 text-sm text-text"
          >
            <CircleCheck className="mt-0.5 size-4 shrink-0 text-success" aria-hidden="true" />
            <p>
              {t('quizAdmin.io.result', {
                inserted: formatCount(result.inserted),
                updated: formatCount(result.updated),
                deleted: formatCount(result.deleted),
                sections: formatCount(result.sections_created),
              })}
            </p>
          </div>
        )}

        {parsed && (
          <div className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4">
            <div className="flex flex-wrap items-center gap-2">
              <p className="min-w-0 break-all font-mono text-sm text-text">{parsed.fileName}</p>
              <span className="text-xs text-muted">{formatBytes(parsed.size)}</span>
              <Badge tone="accent">
                {t(
                  parsed.source === 'legacy'
                    ? 'quizAdmin.io.sourceLegacy'
                    : 'quizAdmin.io.sourceSvqf',
                )}
              </Badge>
            </div>

            {parsed.errors.length > 0 && (
              <div className="flex flex-col gap-2">
                <p className="flex items-center gap-2 text-sm font-medium text-danger" role="alert">
                  <CircleAlert className="size-4" aria-hidden="true" />
                  {t('quizAdmin.io.errors', { count: formatCount(parsed.errors.length) })}
                </p>
                <IssueList issues={parsed.errors} cap={ERROR_CAP} tone="danger" />
              </div>
            )}

            {payload && (
              <>
                <div className="flex flex-col gap-2">
                  <p className="text-sm text-text">
                    {t('quizAdmin.io.summary', {
                      sections: formatCount(payload.sections.length),
                      questions: formatCount(totalQuestions),
                    })}
                  </p>
                  <ul className="flex flex-col gap-1 text-sm">
                    {payload.sections.map((s) => (
                      <li key={s.key} className="flex flex-wrap items-center gap-2">
                        <span className="min-w-0 break-words text-text">{s.title}</span>
                        <span className="font-mono text-xs text-muted">{s.key}</span>
                        <span className="text-xs text-muted">
                          {t('quizAdmin.io.sectionCount', {
                            count: formatCount(s.questions.length),
                          })}
                        </span>
                        <Badge tone={existingKeys.has(s.key) ? 'neutral' : 'success'}>
                          {t(
                            existingKeys.has(s.key)
                              ? 'quizAdmin.io.sectionExisting'
                              : 'quizAdmin.io.sectionNew',
                          )}
                        </Badge>
                      </li>
                    ))}
                  </ul>
                </div>

                {parsed.warnings.length > 0 && (
                  <div className="flex flex-col gap-3">
                    <p className="flex items-center gap-2 text-sm font-medium text-warning">
                      <TriangleExclamationPoint className="size-4" aria-hidden="true" />
                      {t('quizAdmin.io.warnings', { count: formatCount(parsed.warnings.length) })}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {warnCount('W_PREFIX') > 0 && (
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<WandSparkles className="size-4" aria-hidden="true" />}
                          onClick={() => applyFix(fixOptionPrefixes)}
                        >
                          {t('quizAdmin.io.fixPrefix', {
                            count: formatCount(warnCount('W_PREFIX')),
                          })}
                        </Button>
                      )}
                      {warnCount('W_LOCK_SUGGEST') > 0 && (
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<WandSparkles className="size-4" aria-hidden="true" />}
                          onClick={() => applyFix(fixLockSuggestions)}
                        >
                          {t('quizAdmin.io.fixLock', {
                            count: formatCount(warnCount('W_LOCK_SUGGEST')),
                          })}
                        </Button>
                      )}
                      {dupNumbers > 0 && (
                        <Button
                          variant="secondary"
                          size="sm"
                          icon={<WandSparkles className="size-4" aria-hidden="true" />}
                          onClick={() => applyFix(fixDuplicateNumbers)}
                        >
                          {t('quizAdmin.io.fixDupNumbers', { count: formatCount(dupNumbers) })}
                        </Button>
                      )}
                    </div>
                    {groupByCode(parsed.warnings).map((g) => (
                      <details key={g.code} className="rounded-lg border border-border">
                        <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-3 text-sm text-text sm:min-h-9">
                          <span className="font-medium">
                            {warningGroupLabel(g.code as WarningCode)}
                          </span>
                          <Badge tone="warning">{formatCount(g.items.length)}</Badge>
                        </summary>
                        <div className="border-t border-border p-3">
                          <IssueList issues={g.items} cap={WARNING_CAP} tone="warning" />
                        </div>
                      </details>
                    ))}
                  </div>
                )}

                {parsed.notes.length > 0 && (
                  <details className="rounded-lg border border-border">
                    <summary className="flex min-h-11 cursor-pointer items-center gap-2 px-3 text-sm font-medium text-text sm:min-h-9">
                      {t('quizAdmin.io.notes', { count: formatCount(parsed.notes.length) })}
                    </summary>
                    <ul className="flex flex-col gap-2 border-t border-border p-3 text-sm">
                      {parsed.notes.slice(0, ERROR_CAP).map((n) => (
                        <li key={n.path} className="flex flex-col">
                          <span className="text-xs text-muted">
                            {issueLocation({ path: n.path, batch: null })}
                          </span>
                          <span className="whitespace-pre-line text-text">{n.text}</span>
                        </li>
                      ))}
                    </ul>
                  </details>
                )}

                <RadioGroup<ImportMode>
                  label={t('quizAdmin.io.mode')}
                  value={mode}
                  onChange={setMode}
                  variant="card"
                  className="gap-2"
                >
                  <Radio
                    value="append"
                    label={t('quizAdmin.io.mode.append')}
                    description={t('quizAdmin.io.mode.appendHint')}
                  />
                  <Radio
                    value="replace_section"
                    label={t('quizAdmin.io.mode.replace_section')}
                    description={t('quizAdmin.io.mode.replace_sectionHint')}
                  />
                  <Radio
                    value="replace_all"
                    label={t('quizAdmin.io.mode.replace_all')}
                    description={t('quizAdmin.io.mode.replace_allHint')}
                  />
                </RadioGroup>

                {importError && (
                  <p className="text-sm text-danger" role="alert">
                    {importError}
                  </p>
                )}
                <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                  <Button
                    variant="secondary"
                    onClick={() => setParsed(null)}
                    disabled={importQuiz.isPending}
                  >
                    {t('admin.action.cancel')}
                  </Button>
                  <Button
                    variant={mode === 'append' ? 'primary' : 'danger'}
                    loading={importQuiz.isPending && !confirmOpen}
                    onClick={onImportClick}
                  >
                    {t('quizAdmin.io.import', { count: formatCount(totalQuestions) })}
                  </Button>
                </div>
              </>
            )}
          </div>
        )}
      </section>

      <ConfirmDialog
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        title={t(
          mode === 'replace_all'
            ? 'quizAdmin.io.confirmAllTitle'
            : 'quizAdmin.io.confirmSectionTitle',
        )}
        message={
          mode === 'replace_all'
            ? t('quizAdmin.io.confirmAll', {
                count: formatCount(quiz.questions.length),
                sections: formatCount(quiz.sections.length),
                dropped: formatCount(dropped.length),
              })
            : t('quizAdmin.io.confirmSection', {
                sections: formatCount(matched.length),
                count: formatCount(matchedQuestions),
              })
        }
        confirmLabel={t('quizAdmin.io.confirmImport')}
        danger
        requireText={mode === 'replace_all' ? slug : undefined}
        onConfirm={runImport}
      />

      <ImportHistoryPanel itemId={quiz.item_id} kind="quiz" />
    </div>
  );
}

function IssueList({
  issues,
  cap,
  tone,
}: {
  issues: readonly FormatIssue[];
  cap: number;
  tone: 'danger' | 'warning';
}) {
  const [limit, setLimit] = useState(cap);
  return (
    <div className="flex flex-col gap-2">
      <ul className="flex flex-col gap-1.5 text-sm">
        {issues.slice(0, limit).map((issue, i) => {
          const loc = issueLocation(issue);
          return (
            // Cùng đường dẫn có thể có nhiều lỗi: ghép chỉ số cho key duy nhất.
            <li key={`${issue.path}|${issue.code}|${i}`} className="flex flex-col">
              {loc && <span className="text-xs font-medium text-muted">{loc}</span>}
              <span className={tone === 'danger' ? 'text-danger' : 'text-text'}>
                {issueMessage(issue)}
              </span>
            </li>
          );
        })}
      </ul>
      {issues.length > limit && (
        <Button
          variant="ghost"
          size="sm"
          className="w-fit"
          onClick={() => setLimit((n) => n + cap * 5)}
        >
          {t('quizAdmin.showMore', { count: formatCount(issues.length - limit) })}
        </Button>
      )}
    </div>
  );
}
