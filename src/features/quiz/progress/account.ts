import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { queryKeys } from '../../../api/keys';
import {
  useMyQuizSummary,
  useResetMyWrong,
  useSetQuestionFlag,
  useSubmitAttempt,
  type AttemptPayload,
  type QuizSummary,
} from '../../../api/progress';
import { useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { Session } from '../engine';
import { quizStorage } from '../storage';
import { flushOutbox, isPermanentError, pushOutbox } from './outbox';
import { buildAttemptPayload } from './payload';
import { NO_IDS, type GradedIds, type ProgressStore, type SyncState } from './types';

/** Cùng luật với applyResult của khách: đúng thì bỏ khỏi tập sai, sai thì thêm, trống giữ nguyên. */
export function applyGradedIds(ids: readonly string[], graded: GradedIds): readonly string[] {
  if (graded.correctIds.length === 0 && graded.wrongIds.length === 0) return ids;
  const drop = new Set(graded.correctIds);
  const kept = ids.filter((id) => !drop.has(id));
  return [...new Set([...kept, ...graded.wrongIds])];
}

/** Ghi từng câu xong thì đợi ngần này rồi tải lại số liệu từ server (gộp nhiều câu liền nhau). */
export const GRADED_REFRESH_MS = 1500;

function payloadOf(session: Session, final: boolean, questionIds?: readonly string[]) {
  if (!session.attemptId) return null;
  return buildAttemptPayload(session, { final, questionIds });
}

/**
 * Kho tiến độ của tài khoản: đọc câu sai / đánh dấu từ my_quiz_summary, ghi qua submit_attempt
 * (server chấm lại, idempotent theo Session.attemptId). Cập nhật lạc quan cache tóm tắt để màn
 * Thiết lập đổi ngay, không đợi mạng. `account` null thì không truy vấn gì.
 */
export function useAccountProgressStore(
  itemId: string,
  account: { userId: string } | null,
): ProgressStore {
  const userId = account?.userId ?? null;
  const queryClient = useQueryClient();
  const notify = useNotify();
  const summary = useMyQuizSummary(itemId, userId !== null);
  const { mutateAsync: sendAttempt } = useSubmitAttempt();
  const { mutateAsync: sendFlag } = useSetQuestionFlag(itemId);
  const { mutateAsync: sendReset } = useResetMyWrong();
  const [syncState, setSyncState] = useState<SyncState>('idle');
  // client_id của lượt nộp gần nhất: hàng chờ gửi được lượt đó thì báo "Đã lưu".
  const lastFinished = useRef<string | null>(null);
  // Ghi từng câu (luyện tập): số lần gửi đang chạy và hẹn giờ tải lại khi đã gửi xong hết.
  const gradedInFlight = useRef(0);
  const refreshTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (refreshTimer.current !== null) clearTimeout(refreshTimer.current);
    },
    [],
  );

  const patchSummary = useCallback(
    (fn: (old: QuizSummary) => QuizSummary) =>
      queryClient.setQueryData<QuizSummary>(queryKeys.progress.quiz(itemId), (old) =>
        old ? fn(old) : old,
      ),
    [queryClient, itemId],
  );

  const patchWrong = useCallback(
    (graded: GradedIds) =>
      patchSummary((old) => {
        const next = applyGradedIds(old.wrong_ids, graded);
        return next === old.wrong_ids ? old : { ...old, wrong_ids: [...next] };
      }),
    [patchSummary],
  );

  // Lượt nộp lúc mất mạng: gửi lại khi mở trang quiz và khi có mạng trở lại.
  useEffect(() => {
    if (userId === null) return;
    const storage = quizStorage();
    const run = () => {
      void flushOutbox(storage, userId, sendAttempt).then((sent) => {
        if (sent.length === 0) return;
        if (lastFinished.current !== null && sent.includes(lastFinished.current)) {
          setSyncState('saved');
        }
        void queryClient.invalidateQueries({ queryKey: queryKeys.progress.all });
      });
    };
    run();
    window.addEventListener('online', run);
    return () => window.removeEventListener('online', run);
  }, [userId, sendAttempt, queryClient]);

  const recordGraded = useCallback(
    (session: Session, graded: GradedIds) => {
      if (userId === null) return;
      const ids = [...graded.correctIds, ...graded.wrongIds];
      if (ids.length === 0) return;
      patchWrong(graded);
      const payload = payloadOf(session, false, ids);
      if (!payload) return;
      gradedInFlight.current += 1;
      // Lỗi bỏ qua: lúc nộp bài gửi lại mọi câu, server ghi mỗi câu một lần theo client_id.
      // Gửi xong (đúng hay lỗi) thì khi không còn lần gửi nào đang chạy, tải lại tóm tắt quiz,
      // huy hiệu trên trang không gian và /me: lấy số liệu thật thay cho bản lạc quan (một lần
      // tải giữa chừng có thể đã ghi đè bản lạc quan bằng số liệu cũ).
      sendAttempt(payload)
        .catch(() => {})
        .finally(() => {
          gradedInFlight.current -= 1;
          if (refreshTimer.current !== null) clearTimeout(refreshTimer.current);
          refreshTimer.current = setTimeout(() => {
            refreshTimer.current = null;
            if (gradedInFlight.current > 0) return;
            void queryClient.invalidateQueries({ queryKey: queryKeys.progress.quiz(itemId) });
            void queryClient.invalidateQueries({ queryKey: queryKeys.progress.spaceAll });
            void queryClient.invalidateQueries({ queryKey: queryKeys.progress.mine });
            // Lịch ôn (013_srs) đổi theo từng câu vừa chấm.
            void queryClient.invalidateQueries({ queryKey: queryKeys.progress.srsAll });
          }, GRADED_REFRESH_MS);
        });
    },
    [userId, patchWrong, sendAttempt, queryClient, itemId],
  );

  const recordFinished = useCallback(
    (session: Session, result: GradedIds) => {
      // Bài thi chấm trên máy chủ không bao giờ gửi submit_attempt (D-51).
      if (userId === null || session.exam) return;
      patchWrong(result);
      const payload: AttemptPayload | null = payloadOf(session, true);
      if (!payload) return;
      lastFinished.current = payload.client_id;
      setSyncState('saving');
      sendAttempt(payload).then(
        () => {
          if (lastFinished.current === payload.client_id) setSyncState('saved');
          void queryClient.invalidateQueries({ queryKey: queryKeys.progress.all });
        },
        (error: unknown) => {
          const permanent = isPermanentError(error);
          if (lastFinished.current === payload.client_id) {
            setSyncState(permanent ? 'rejected' : 'error');
          }
          if (permanent) {
            // Server từ chối hẳn (không gửi lại): bỏ phần cập nhật lạc quan, lấy lại số liệu thật.
            void queryClient.invalidateQueries({ queryKey: queryKeys.progress.quiz(itemId) });
          } else {
            pushOutbox(quizStorage(), userId, payload);
          }
        },
      );
    },
    [userId, patchWrong, sendAttempt, queryClient, itemId],
  );

  // Bài thi đã được submit_exam chấm và ghi lượt làm: chỉ tải lại số liệu (tóm tắt, /me, lịch ôn,
  // kho đáp án).
  const recordExamGraded = useCallback(
    (_session: Session, _summary: GradedIds) => {
      if (userId === null) return;
      setSyncState('saved');
      void queryClient.invalidateQueries({ queryKey: queryKeys.progress.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.exams.reveals(itemId) });
    },
    [userId, queryClient, itemId],
  );

  const setFlag = useCallback(
    (questionId: string, flagged: boolean) => {
      if (userId === null) return;
      sendFlag({ questionId, flagged }).catch(() => notify.error(t('progress.flag.failed')));
    },
    [userId, sendFlag, notify],
  );

  const resetWrong = useCallback(async () => {
    if (userId === null) return;
    patchSummary((old) => (old.wrong_ids.length === 0 ? old : { ...old, wrong_ids: [] }));
    await sendReset(itemId);
  }, [userId, patchSummary, sendReset, itemId]);

  const { refetch } = summary;
  const reload = useCallback(() => void refetch(), [refetch]);

  const data = summary.data;
  return useMemo<ProgressStore>(
    () => ({
      kind: 'account',
      ready: data !== undefined,
      error: summary.error ?? null,
      reload,
      wrongIds: data?.wrong_ids ?? NO_IDS,
      flaggedIds: data?.flagged_ids ?? NO_IDS,
      supportsFlags: true,
      syncState,
      recordGraded,
      recordFinished,
      recordExamGraded,
      setFlag,
      resetWrong,
    }),
    [
      data,
      summary.error,
      reload,
      syncState,
      recordGraded,
      recordFinished,
      recordExamGraded,
      setFlag,
      resetWrong,
    ],
  );
}
