import { Download, Eraser, RotateCcw, Trash2, Upload } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { clearMyReveals } from '../../api/offline';
import { Button, ConfirmDialog, Modal, useNotify } from '../../components/ui';
import { t } from '../../i18n/t';
import { formatBytes, formatCount } from '../../lib/format';
import {
  clearGuestData,
  estimateBytes,
  exportProgress,
  importProgress,
  resetWrong,
  setPrefs,
  wrongIds,
} from './engine';
import type { StorageLike } from './engine';
import type { GuestProgressStore } from './storage';
import { quizStorage } from './storage';
import { downloadText, localDateStamp } from './util';

export interface GuestDataDialogProps {
  open: boolean;
  onClose: () => void;
  itemId: string;
  /** Số câu sai đã lưu của quiz này (chỉ tính câu còn trong quiz). */
  wrongCount: number;
  store: GuestProgressStore;
  /** Đã xoá toàn bộ dữ liệu (gồm phiên dở): trang quiz bỏ phiên đang giữ trong bộ nhớ. */
  onCleared: () => void;
  /** Tuỳ chọn đã về mặc định (đặt lại / xoá hết): màn Thiết lập lấy lại mặc định của quiz ngay. */
  onPrefsReset: () => void;
  /** Kho lưu; mặc định localStorage của trình duyệt. */
  storage?: StorageLike;
}

type Confirm = 'wrong' | 'prefs' | 'all' | null;

/** Quản lý dữ liệu của khách (L22–L24): dung lượng, câu sai, tuỳ chọn, xoá hết, sao lưu. */
export function GuestDataDialog({
  open,
  onClose,
  itemId,
  wrongCount,
  store,
  onCleared,
  onPrefsReset,
  storage,
}: GuestDataDialogProps) {
  const notify = useNotify();
  const fileRef = useRef<HTMLInputElement>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const { progress } = store;
  // Đọc lại mỗi lần render: dữ liệu đổi ngay trong hộp thoại này (xoá, nhập).
  const bytes = open ? estimateBytes(storage ?? quizStorage()) : 0;

  function onExport() {
    const name = `studyvault-tien-do-${localDateStamp(new Date())}.json`;
    if (downloadText(name, exportProgress(progress))) notify.success(t('quiz.data.exported'));
    else notify.error(t('quiz.data.exportFailed'));
  }

  async function onFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError(null);
    let text: string;
    try {
      text = await file.text();
    } catch {
      setImportError(t('quiz.data.importInvalidJson'));
      return;
    }
    const result = importProgress(progress, text);
    if (!result.ok) {
      setImportError(
        result.error === 'invalid_json'
          ? t('quiz.data.importInvalidJson')
          : t('quiz.data.importInvalidFormat'),
      );
      return;
    }
    store.update(() => result.progress);
    notify.success(t('quiz.data.imported', { n: result.added }));
  }

  return (
    <>
      <Modal
        open={open}
        onClose={() => {
          setImportError(null);
          onClose();
        }}
        title={t('quiz.data.title')}
        description={t('quiz.data.description')}
      >
        <div className="space-y-5">
          <div className="flex items-baseline justify-between gap-3 rounded-xl bg-surface-2 p-3 text-sm">
            <span className="text-muted">{t('quiz.data.storage')}</span>
            <span className="font-semibold tabular-nums" data-testid="quiz-data-bytes">
              {formatBytes(bytes)}
            </span>
          </div>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">{t('quiz.data.wrongHeading')}</h3>
            <p className="text-sm text-muted">
              {wrongCount > 0
                ? t('quiz.data.wrongCount', { n: formatCount(wrongCount) })
                : t('quiz.data.wrongNone')}
            </p>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Button
                variant="secondary"
                size="sm"
                disabled={wrongIds(progress, itemId).length === 0}
                onClick={() => setConfirm('wrong')}
                icon={<Eraser className="size-4" aria-hidden="true" />}
              >
                {t('quiz.data.clearWrong')}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                disabled={progress.prefs === null}
                onClick={() => setConfirm('prefs')}
                icon={<RotateCcw className="size-4" aria-hidden="true" />}
              >
                {t('quiz.data.resetPrefs')}
              </Button>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">{t('quiz.data.backupHeading')}</h3>
            <p className="text-sm text-muted">{t('quiz.data.backupBody')}</p>
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
              <Button
                variant="secondary"
                size="sm"
                onClick={onExport}
                icon={<Download className="size-4" aria-hidden="true" />}
              >
                {t('quiz.data.export')}
              </Button>
              <Button
                variant="secondary"
                size="sm"
                onClick={() => fileRef.current?.click()}
                icon={<Upload className="size-4" aria-hidden="true" />}
              >
                {t('quiz.data.import')}
              </Button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="sr-only"
                tabIndex={-1}
                aria-label={t('quiz.data.import')}
                onChange={(e) => void onFile(e)}
              />
            </div>
            {importError && (
              <p role="alert" className="text-sm text-danger">
                {importError}
              </p>
            )}
          </section>

          <section className="space-y-2 border-t border-border pt-4">
            <h3 className="text-sm font-semibold text-danger">{t('quiz.data.dangerHeading')}</h3>
            <Button
              variant="danger"
              size="sm"
              onClick={() => setConfirm('all')}
              icon={<Trash2 className="size-4" aria-hidden="true" />}
            >
              {t('quiz.data.clearAll')}
            </Button>
          </section>
        </div>
      </Modal>

      <ConfirmDialog
        open={confirm === 'wrong'}
        onClose={() => setConfirm(null)}
        title={t('quiz.data.clearWrongTitle')}
        message={t('quiz.data.clearWrongBody', { n: wrongCount })}
        confirmLabel={t('quiz.data.clearWrong')}
        danger
        onConfirm={() => {
          store.update((p) => resetWrong(p, itemId));
          notify.success(t('quiz.data.wrongCleared'));
        }}
      />
      <ConfirmDialog
        open={confirm === 'prefs'}
        onClose={() => setConfirm(null)}
        title={t('quiz.data.resetPrefsTitle')}
        message={t('quiz.data.resetPrefsBody')}
        confirmLabel={t('quiz.data.resetPrefs')}
        onConfirm={() => {
          store.update((p) => setPrefs(p, null));
          onPrefsReset();
          notify.success(t('quiz.data.prefsReset'));
        }}
      />
      <ConfirmDialog
        open={confirm === 'all'}
        onClose={() => setConfirm(null)}
        title={t('quiz.data.clearAllTitle')}
        message={t('quiz.data.clearAllBody')}
        confirmLabel={t('quiz.data.clearAllConfirm')}
        danger
        onConfirm={() => {
          clearGuestData(storage ?? quizStorage());
          // Đáp án / lời giải đã mở sau khi nộp bài thi (IndexedDB) cũng là dữ liệu làm bài.
          void clearMyReveals();
          store.reload();
          onCleared();
          onPrefsReset();
          notify.success(t('quiz.data.allCleared'));
        }}
      />
    </>
  );
}
