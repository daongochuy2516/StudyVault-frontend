import { Eye, FileUp, Sparkles, Trash2, TriangleExclamationPoint } from 'lucide-react';
import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { findTemplate } from '../../../ai';
import { assetsUsableBy, useSpaceAssets } from '../../../api/assets';
import { errorMessage } from '../../../api/errors';
import { useSignedFileUrl } from '../../../api/files';
import { useImportQuizRun, type ImportRunSource } from '../../../api/imports';
import { validateItemFile } from '../../../api/itemFiles';
import type { Item } from '../../../api/items';
import { useQuizPaperMutations } from '../../../api/quizPaper';
import { PdfViewerLazy } from '../../../components/pdf';
import {
  Button,
  ButtonLink,
  Checkbox,
  ConfirmDialog,
  Spinner,
  Switch,
  TextArea,
  useNotify,
} from '../../../components/ui';
import {
  pageFromSourceRef,
  parseAnswerKeyInput,
  type AnswerKeyInputResult,
  type FormatIssue,
} from '../../../formats';
import { t } from '../../../i18n/t';
import { formatBytes, formatCount } from '../../../lib/format';
import type { QuizData } from '../../quiz/types';
import { IssueLine } from '../import/CheckRows';
import { countPdfPages, formatPageList } from './paperPdf';

const ISSUES_SHOWN = 6;
const TEMPLATE_ID = 'pdf-exam-key';

/** Trang lớn nhất mà bảng đáp án đang lưu ghi ("tr. N"); null nếu không câu nào ghi trang. */
export function maxKeyPage(quiz: QuizData): number | null {
  let max: number | null = null;
  for (const q of quiz.questions) {
    const p = pageFromSourceRef(q.source_ref);
    if (p !== null && (max === null || p > max)) max = p;
  }
  return max;
}

/** Trang đáp án bảng đáp án báo mà file đề đã lưu có (`pdfPages` trang; null = không rõ số trang). */
export function keyAnswerPages(res: AnswerKeyInputResult, pdfPages: number | null): number[] {
  return res.meta.answerPages.filter((p) => p >= 1 && (pdfPages === null || p <= pdfPages));
}

/**
 * Lý do chưa thay được bảng đáp án vừa dán (khoá i18n); null = thay được. `pageCount`: bảng đáp án ghi
 * số trang khác file đề đã lưu, thường vì làm từ file gốc chưa cắt trang đáp án, nên mọi "tr. N" sau
 * trang đã cắt lệch đi: phải qua trình nhập đề PDF (cắt trang + đánh lại số trang) thay vì dán ở đây.
 */
export function keyBlocker(
  res: AnswerKeyInputResult | null,
  answerPagesKept: boolean,
  pdfPages: number | null = null,
): 'empty' | 'errors' | 'duplicates' | 'pageCount' | 'answerPages' | null {
  if (!res || (!res.data && res.errors.length === 0)) return 'empty';
  if (res.errors.length > 0 || !res.data) return 'errors';
  const dup = (w: FormatIssue) =>
    (w.code === 'W_NUMBER_GAP' && w.params?.reason === 'duplicate') || w.code === 'W_KEY_LABEL_DUP';
  if (res.warnings.some(dup)) return 'duplicates';
  if (pdfPages !== null && res.meta.pages !== null && res.meta.pages !== pdfPages) {
    return 'pageCount';
  }
  if (keyAnswerPages(res, pdfPages).length > 0 && !answerPagesKept) return 'answerPages';
  return null;
}

const BLOCKER_TEXT = {
  empty: 'paperImport.tab.key.empty',
  errors: 'paperImport.tab.key.errors',
  duplicates: 'paperImport.tab.key.duplicates',
  pageCount: 'paperImport.tab.key.pageCount',
  answerPages: 'paperImport.tab.key.answerPages',
} as const;

export interface PaperTabProps {
  item: Item;
  quiz: QuizData;
  spaceId: string;
}

/**
 * Tab "Đề PDF" của trang soạn quiz (D-53): xem / thay / gỡ file đề, bật nút tải về, dán bảng đáp án
 * mới (thay toàn bộ câu). Chỉ hiện khi quiz đã có đề PDF.
 */
export function PaperTab({ item, quiz, spaceId }: PaperTabProps) {
  const notify = useNotify();
  const paper = quiz.paper ?? null;
  const { replace, remove, setAllowDownload } = useQuizPaperMutations(item.id);
  const importKey = useImportQuizRun();
  const inputRef = useRef<HTMLInputElement>(null);
  const [viewing, setViewing] = useState(false);
  const [checking, setChecking] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [pendingFile, setPendingFile] = useState<{ file: File; pages: number } | null>(null);
  const [removeOpen, setRemoveOpen] = useState(false);
  const [keyText, setKeyText] = useState('');
  const [keyConfirmOpen, setKeyConfirmOpen] = useState(false);
  const [answerPagesKept, setAnswerPagesKept] = useState(false);
  const url = useSignedFileUrl(paper?.storage_path, { enabled: viewing });
  const keyPages = maxKeyPage(quiz);
  // Ảnh trong lời giải: quiz đề PDF luôn kín → ảnh dùng chung báo W_SHARED_EXPLANATION_ASSET (D-52).
  const spaceAssets = useSpaceAssets(spaceId);
  const usableAssets = useMemo(
    () => assetsUsableBy(spaceAssets.data, item.id),
    [spaceAssets.data, item.id],
  );

  const pdfPages = paper?.page_count ?? null;
  const parsed = useMemo(
    () =>
      keyText.trim() === ''
        ? null
        : parseAnswerKeyInput(keyText, {
            ...(pdfPages ? { pdfPages } : {}),
            ...(usableAssets
              ? {
                  assets: usableAssets.map((a) => a.name),
                  secretQuiz: true,
                  sharedAssets: usableAssets.filter((a) => a.item_id === null).map((a) => a.name),
                }
              : {}),
          }),
    [keyText, pdfPages, usableAssets],
  );
  const blocker = keyBlocker(parsed, answerPagesKept, pdfPages);
  const answerPages = parsed ? keyAnswerPages(parsed, pdfPages) : [];
  const keyCount = parsed?.data?.sections.reduce((n, s) => n + s.questions.length, 0) ?? 0;

  if (!paper) return null;

  const doReplace = async (file: File, pages: number) => {
    try {
      await replace.mutateAsync({
        spaceId,
        file,
        originalName: file.name,
        pageCount: pages,
      });
      notify.success(t('paperImport.tab.replaced'));
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };

  const onPick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setFileError(null);
    try {
      validateItemFile('pdf', file, file.name);
    } catch (err) {
      setFileError(errorMessage(err));
      return;
    }
    setChecking(true);
    const pages = await countPdfPages(file);
    setChecking(false);
    if (pages === null) {
      setFileError(t('paperImport.pdf.unreadable'));
      return;
    }
    // Luôn hỏi lại: file mới tải lên nguyên vẹn (không có bước cắt trang đáp án như trình nhập), và
    // có thể ít trang hơn trang bảng đáp án đang trỏ tới.
    setPendingFile({ file, pages });
  };

  const template = findTemplate(TEMPLATE_ID);
  const source: ImportRunSource = {
    via: 'ai-paste',
    template: TEMPLATE_ID,
    ...(template ? { templateVersion: template.version } : {}),
  };

  const replaceKey = async () => {
    if (!parsed?.data) return;
    try {
      const res = await importKey.mutateAsync({
        itemId: item.id,
        payload: parsed.data,
        mode: 'replace_all',
        source,
      });
      notify.success(
        t('importHistory.saved.quiz', {
          inserted: formatCount(res.inserted),
          updated: formatCount(res.updated),
          deleted: formatCount(res.deleted),
        }),
      );
      setKeyText('');
      setAnswerPagesKept(false);
    } catch (err) {
      notify.error(errorMessage(err));
      throw err;
    }
  };

  const issues = parsed ? [...parsed.errors, ...parsed.warnings] : [];

  return (
    <div className="flex max-w-3xl flex-col gap-6">
      <section
        aria-labelledby="paper-file-title"
        className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4"
      >
        <h3 id="paper-file-title" className="text-base font-semibold text-text">
          {t('paperImport.tab.file')}
        </h3>
        <p className="min-w-0 break-all text-sm text-text">
          {t('paperImport.tab.fileInfo', {
            name: paper.original_name ?? t('paperImport.tab.noName'),
            size: formatBytes(paper.size_bytes),
            pages: paper.page_count === null ? '?' : formatCount(paper.page_count),
          })}
        </p>
        {keyPages !== null && paper.page_count !== null && keyPages > paper.page_count && (
          <p className="flex items-start gap-2 text-sm text-warning" role="status">
            <TriangleExclamationPoint className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('paperImport.tab.pageMismatch', {
              key: formatCount(keyPages),
              pages: formatCount(paper.page_count),
            })}
          </p>
        )}
        <Switch
          checked={paper.allow_download}
          onChange={(v) =>
            setAllowDownload.mutate(v, { onError: (err) => notify.error(errorMessage(err)) })
          }
          label={t('paperImport.tab.allowDownload')}
          description={t('paperImport.tab.allowDownloadHint')}
          disabled={setAllowDownload.isPending}
        />
        <input
          ref={inputRef}
          type="file"
          accept="application/pdf,.pdf"
          className="sr-only"
          tabIndex={-1}
          aria-hidden="true"
          data-testid="paper-tab-input"
          onChange={(e) => void onPick(e)}
        />
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            icon={<Eye className="size-4" aria-hidden="true" />}
            onClick={() => setViewing((v) => !v)}
            aria-expanded={viewing}
          >
            {t(viewing ? 'paperImport.tab.hide' : 'paperImport.tab.view')}
          </Button>
          <Button
            variant="secondary"
            icon={<FileUp className="size-4" aria-hidden="true" />}
            loading={checking || replace.isPending}
            onClick={() => inputRef.current?.click()}
          >
            {t('paperImport.tab.replace')}
          </Button>
          <Button
            variant="ghost"
            icon={<Trash2 className="size-4" aria-hidden="true" />}
            onClick={() => setRemoveOpen(true)}
          >
            {t('paperImport.tab.remove')}
          </Button>
        </div>
        {fileError && (
          <p className="text-sm text-danger" role="alert">
            {fileError}
          </p>
        )}
        {viewing &&
          (url.data ? (
            <PdfViewerLazy
              src={url.data}
              title={paper.original_name ?? item.title}
              allowDownload={paper.allow_download}
            />
          ) : url.isPending ? (
            <p className="inline-flex items-center gap-2 text-sm text-muted" role="status">
              <Spinner size="sm" />
              {t('reader.pdf.loading')}
            </p>
          ) : (
            <p className="text-sm text-danger" role="alert">
              {t('paperImport.tab.viewFailed')}
            </p>
          ))}
      </section>

      <section
        aria-labelledby="paper-key-title"
        className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4"
      >
        <h3 id="paper-key-title" className="text-base font-semibold text-text">
          {t('paperImport.tab.key')}
        </h3>
        <p className="text-sm text-muted">{t('paperImport.tab.keyHint')}</p>
        <TextArea
          label={t('paperImport.paste.label')}
          value={keyText}
          onChange={(e) => {
            setKeyText(e.target.value);
            setAnswerPagesKept(false);
          }}
          rows={8}
          className="font-mono text-xs"
        />
        {parsed && (
          <div className="flex flex-col gap-2" role="status">
            <p className="text-sm text-text">
              {t('paperImport.tab.key.parsed', {
                count: formatCount(keyCount),
                errors: formatCount(parsed.errors.length),
                warnings: formatCount(parsed.warnings.length),
              })}
            </p>
            {issues.length > 0 && (
              <ul className="flex flex-col gap-0.5">
                {issues.slice(0, ISSUES_SHOWN).map((issue, i) => (
                  <IssueLine key={`${issue.code}|${issue.path}|${i}`} issue={issue} />
                ))}
                {issues.length > ISSUES_SHOWN && (
                  <li className="text-xs text-muted">
                    {t('import.check.moreIssues', {
                      count: formatCount(issues.length - ISSUES_SHOWN),
                    })}
                  </li>
                )}
              </ul>
            )}
            {answerPages.length > 0 && blocker !== 'pageCount' && (
              <Checkbox
                checked={answerPagesKept}
                onChange={setAnswerPagesKept}
                label={t('paperImport.tab.key.keepPages', {
                  pages: formatPageList(answerPages),
                })}
                description={t('paperImport.tab.key.keepPagesHint')}
              />
            )}
          </div>
        )}
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <ButtonLink
            to={`/admin/import/paper?item=${item.id}`}
            variant="ghost"
            icon={<Sparkles className="size-4" aria-hidden="true" />}
          >
            {t('paperImport.tab.openWizard')}
          </ButtonLink>
          <div className="flex flex-col gap-1 sm:items-end">
            <Button
              variant="danger"
              disabled={blocker !== null}
              aria-describedby={blocker ? 'paper-key-reason' : undefined}
              onClick={() => setKeyConfirmOpen(true)}
            >
              {t('paperImport.tab.key.submit', { count: formatCount(keyCount) })}
            </Button>
            {blocker && blocker !== 'empty' && (
              <p id="paper-key-reason" className="text-sm text-muted">
                {blocker === 'pageCount'
                  ? t(BLOCKER_TEXT.pageCount, {
                      key: formatCount(parsed?.meta.pages ?? 0),
                      pages: formatCount(pdfPages ?? 0),
                    })
                  : t(BLOCKER_TEXT[blocker])}
              </p>
            )}
          </div>
        </div>
      </section>

      <ConfirmDialog
        open={pendingFile !== null}
        onClose={() => setPendingFile(null)}
        title={t('paperImport.tab.replaceTitle')}
        message={
          <span className="flex flex-col gap-2">
            <span>
              {t('paperImport.tab.replaceBody', {
                name: pendingFile?.file.name ?? '',
                pages: formatCount(pendingFile?.pages ?? 0),
              })}
            </span>
            {pendingFile && keyPages !== null && pendingFile.pages < keyPages && (
              <span className="text-warning">
                {t('paperImport.tab.fewerPages', {
                  pages: formatCount(pendingFile.pages),
                  key: formatCount(keyPages),
                })}
              </span>
            )}
          </span>
        }
        confirmLabel={t('paperImport.tab.replace')}
        onConfirm={async () => {
          if (!pendingFile) return;
          await doReplace(pendingFile.file, pendingFile.pages);
          setPendingFile(null);
        }}
      />

      <ConfirmDialog
        open={removeOpen}
        onClose={() => setRemoveOpen(false)}
        title={t('paperImport.tab.removeTitle')}
        message={t('paperImport.tab.removeBody')}
        confirmLabel={t('paperImport.tab.remove')}
        danger
        onConfirm={() =>
          remove.mutateAsync().then(
            () => notify.success(t('paperImport.tab.removed')),
            (err: unknown) => {
              notify.error(errorMessage(err));
              throw err;
            },
          )
        }
      />

      <ConfirmDialog
        open={keyConfirmOpen}
        onClose={() => setKeyConfirmOpen(false)}
        title={t('quizAdmin.io.confirmAllTitle')}
        message={t('paperImport.save.confirm', {
          existing: formatCount(quiz.questions.length),
          count: formatCount(keyCount),
        })}
        confirmLabel={t('quizAdmin.io.confirmImport')}
        danger
        requireText={item.slug}
        onConfirm={replaceKey}
      />
    </div>
  );
}
