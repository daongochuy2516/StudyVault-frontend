import { ChartNoAxesColumn, Eraser, RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { errorMessage } from '../../api/errors';
import { useDeleteMyProgress } from '../../api/progress';
import { Button, ButtonLink, ConfirmDialog, Modal, useNotify } from '../../components/ui';
import { t } from '../../i18n/t';
import { formatCount } from '../../lib/format';
import { PrivacyNotice } from '../progress/PrivacyNotice';
import { setPrefs } from './engine';
import type { ProgressStore } from './progress/types';
import type { GuestProgressStore } from './storage';

export interface AccountDataDialogProps {
  open: boolean;
  onClose: () => void;
  itemId: string;
  /** Câu sai còn lại của quiz này trên tài khoản (chỉ tính câu còn trong quiz). */
  wrongCount: number;
  progress: ProgressStore;
  /** Tuỳ chọn Thiết lập vẫn lưu trên máy (cả với tài khoản). */
  store: GuestProgressStore;
  /** Tuỳ chọn đã về mặc định: màn Thiết lập lấy lại mặc định của quiz ngay. */
  onPrefsReset: () => void;
}

type Confirm = 'wrong' | 'prefs' | 'quiz' | null;

/**
 * "Dữ liệu của tôi" cho tài khoản (P5-06): câu sai của quiz này lưu trên server, xoá tiến độ quiz,
 * đặt lại tuỳ chọn trên máy, link sang /me và dòng quyền riêng tư (D-20). Khách dùng GuestDataDialog.
 */
export function AccountDataDialog({
  open,
  onClose,
  itemId,
  wrongCount,
  progress,
  store,
  onPrefsReset,
}: AccountDataDialogProps) {
  const notify = useNotify();
  const [confirm, setConfirm] = useState<Confirm>(null);
  const deleteProgress = useDeleteMyProgress();

  return (
    <>
      <Modal
        open={open}
        onClose={onClose}
        title={t('quiz.data.title')}
        description={t('progress.data.description')}
      >
        <div className="space-y-5">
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
                disabled={wrongCount === 0 || !progress.ready}
                onClick={() => setConfirm('wrong')}
                icon={<Eraser className="size-4" aria-hidden="true" />}
              >
                {t('quiz.data.clearWrong')}
              </Button>
              <ButtonLink
                to="/me"
                variant="secondary"
                size="sm"
                icon={<ChartNoAxesColumn className="size-4" aria-hidden="true" />}
              >
                {t('progress.data.openMe')}
              </ButtonLink>
            </div>
          </section>

          <section className="space-y-2">
            <h3 className="text-sm font-semibold">{t('progress.data.prefsHeading')}</h3>
            <p className="text-sm text-muted">{t('progress.data.prefsBody')}</p>
            <Button
              variant="secondary"
              size="sm"
              disabled={store.progress.prefs === null}
              onClick={() => setConfirm('prefs')}
              icon={<RotateCcw className="size-4" aria-hidden="true" />}
            >
              {t('quiz.data.resetPrefs')}
            </Button>
          </section>

          <section className="space-y-2 border-t border-border pt-4">
            <h3 className="text-sm font-semibold text-danger">
              {t('progress.data.dangerHeading')}
            </h3>
            <Button
              variant="danger"
              size="sm"
              onClick={() => setConfirm('quiz')}
              icon={<Trash2 className="size-4" aria-hidden="true" />}
            >
              {t('progress.data.deleteQuiz')}
            </Button>
          </section>

          <PrivacyNotice bordered={false} />
        </div>
      </Modal>

      <ConfirmDialog
        open={confirm === 'wrong'}
        onClose={() => setConfirm(null)}
        title={t('quiz.data.clearWrongTitle')}
        message={t('quiz.data.clearWrongBody', { n: wrongCount })}
        confirmLabel={t('quiz.data.clearWrong')}
        danger
        onConfirm={async () => {
          try {
            await progress.resetWrong();
            notify.success(t('quiz.data.wrongCleared'));
          } catch (e) {
            notify.error(errorMessage(e));
            throw e;
          }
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
        open={confirm === 'quiz'}
        onClose={() => setConfirm(null)}
        title={t('progress.data.deleteQuizTitle')}
        message={t('progress.data.deleteQuizBody')}
        confirmLabel={t('progress.data.deleteQuiz')}
        danger
        onConfirm={async () => {
          try {
            await deleteProgress.mutateAsync(itemId);
            notify.success(t('progress.data.deleted'));
          } catch (e) {
            notify.error(errorMessage(e));
            throw e;
          }
        }}
      />
    </>
  );
}
