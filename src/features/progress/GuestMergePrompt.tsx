import { useState } from 'react';
import { useImportGuestProgress } from '../../api/progress';
import { useAccountIdentity } from '../../auth/AuthContext';
import { ConfirmDialog, useNotify } from '../../components/ui';
import { t } from '../../i18n/t';
import { formatCount } from '../../lib/format';
import { loadProgress, saveProgress } from '../quiz/engine';
import { notifyGuestProgressChanged, quizStorage } from '../quiz/storage';
import {
  buildGuestImport,
  dismiss,
  dropImportedWrong,
  fingerprint,
  guestWrongCount,
  importedWrongCount,
  isDismissed,
} from './mergeGuest';

interface Pending {
  userId: string;
  count: number;
  print: string;
}

/** Đọc dữ liệu khách hiện có: còn câu sai chưa hỏi (hoặc đã đổi sau lần "Để sau") thì trả về. */
function pendingFor(userId: string): Pending | null {
  const storage = quizStorage();
  const progress = loadProgress(storage);
  const count = guestWrongCount(progress);
  if (count === 0) return null;
  const print = fingerprint(progress);
  if (isDismissed(storage, userId, print)) return null;
  return { userId, count, print };
}

/**
 * P5-05: khách có câu sai trong localStorage rồi đăng nhập → hỏi "Đưa N câu sai lên tài khoản?".
 * Đồng ý: import_guest_progress (theo từng phần ≤ 200 quiz / ≤ 10 000 câu), xong thì xoá câu sai
 * của khách thuộc các quiz server đã nhận (giữ tuỳ chọn, phiên dở và câu sai của quiz tài khoản chưa
 * xem được). "Để sau": nhớ dấu vân tay, chỉ hỏi lại khi dữ liệu khách đổi. Gắn một lần trong
 * AppLayout.
 */
export function GuestMergePrompt() {
  const account = useAccountIdentity();
  const userId = account?.userId ?? null;
  const notify = useNotify();
  const importGuest = useImportGuestProgress();
  // Tính lại mỗi khi đổi tài khoản (đăng nhập / đổi người), không phải mỗi lần render.
  const [checkedFor, setCheckedFor] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  // Đóng riêng thay vì xoá `pending`: lời nhắn giữ đúng số câu trong lúc hộp thoại đang đóng dần.
  const [closed, setClosed] = useState(false);
  if (userId !== checkedFor) {
    setCheckedFor(userId);
    setPending(userId === null ? null : pendingFor(userId));
    setClosed(false);
  }

  const open = !closed && pending !== null && pending.userId === userId;

  async function confirm() {
    if (!pending) return;
    const storage = quizStorage();
    const progress = loadProgress(storage);
    const imported = new Set<string>();
    // Id không còn thuộc quiz (câu đã bị xoá): server bỏ qua, không tính vào số câu đã đưa lên.
    let skippedIds = 0;
    try {
      for (const chunk of buildGuestImport(progress)) {
        const result = await importGuest.mutateAsync(chunk);
        for (const id of result.imported_quiz_ids) imported.add(id);
        skippedIds += result.skipped_ids;
      }
    } catch (e) {
      notify.error(t('progress.merge.failed'));
      throw e; // ConfirmDialog giữ hộp thoại mở để thử lại (server gộp theo câu, gửi lại vô hại).
    }
    // Đọc lại trước khi xoá: giữ tuỳ chọn và phiên dở mới nhất; chỉ bỏ câu sai của quiz đã nhận.
    const next = dropImportedWrong(loadProgress(storage), imported);
    saveProgress(storage, next);
    const kept = guestWrongCount(next);
    // Còn câu giữ lại: nhớ dấu vân tay của phần còn lại, không hỏi lại mỗi lần đăng nhập. Hết: nhớ
    // bản cũ, để trình làm bài đang mở (giữ bản cũ trong bộ nhớ) có ghi đè lại thì cũng không hỏi.
    dismiss(storage, pending.userId, kept > 0 ? fingerprint(next) : pending.print);
    notifyGuestProgressChanged();
    const sent = Math.max(0, importedWrongCount(progress, imported) - skippedIds);
    notify.success(t('progress.merge.done', { n: formatCount(sent) }));
    if (kept > 0) notify.info(t('progress.merge.kept', { n: formatCount(kept) }));
    setClosed(true);
  }

  function later() {
    if (closed) return;
    // ConfirmDialog cũng gọi onClose sau khi đồng ý: dữ liệu khách đã đổi (đã gộp) thì giữ dấu vân
    // tay confirm() vừa ghi, không ghi đè bằng bản cũ.
    const storage = quizStorage();
    if (pending && fingerprint(loadProgress(storage)) === pending.print) {
      dismiss(storage, pending.userId, pending.print);
    }
    setClosed(true);
  }

  return (
    <ConfirmDialog
      open={open}
      onClose={later}
      title={t('progress.merge.title')}
      message={t('progress.merge.body', { n: formatCount(pending?.count ?? 0) })}
      confirmLabel={t('progress.merge.confirm')}
      cancelLabel={t('progress.merge.later')}
      onConfirm={confirm}
    />
  );
}
