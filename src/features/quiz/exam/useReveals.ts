import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  classifyExamError,
  examResultKey,
  getExamReview,
  revealedKey,
  useExamReview,
  useInvalidateAfterGrading,
  useMyRevealedAnswers,
  type ExamResult,
} from '../../../api/exams';
import {
  dropReveal,
  offlineIdentity,
  readQuizReveals,
  readReveal,
  saveReveal,
} from '../../../api/offline';
import type { RevealRecord } from '../../../lib/offline/revealStore';
import type { Session, StorageLike } from '../engine';
import { answerKeyFrom, type AnswerKey } from '../types';
import {
  gradeFromResult,
  isServerExam,
  ownsSavedSession,
  revealedEntries,
  sameGrade,
} from './examSession';

/** Ref ảnh (`name` + `storage_path`) được mở kèm đáp án. */
export interface RevealAsset {
  name: string;
  storage_path: string;
}

export interface RevealedState {
  key: AnswerKey;
  assets: readonly RevealAsset[];
}

const EMPTY: RevealedState = { key: {}, assets: [] };

/**
 * Lưu đáp án được mở của một kết quả vào IndexedDB (để xem lại / kho đáp án khi mất mạng). Trả
 * promise: ai đọc lại ngay sau đó (kho đáp án của khách) phải đợi ghi xong. `identity`: danh tính
 * lúc bắt đầu (phiên đổi giữa chừng thì không ghi, xem saveReveal).
 */
export function storeReveal(
  quizId: string,
  result: ExamResult,
  secret?: string,
  identity?: string | Promise<string>,
): Promise<void> {
  return saveReveal(
    {
      quizId,
      sessionId: result.session_id,
      ...(secret ? { secret, gradedAt: Date.parse(result.submitted_at) } : {}),
      reveal: result.reveal,
      key: revealedEntries(result),
      assets: result.reveal ? result.assets : [],
    },
    identity,
  );
}

function isGoneError(error: unknown): boolean {
  const cls = classifyExamError(error);
  return cls.kind === 'permanent' && cls.code === 'not_found';
}

function stateOf(result: Pick<ExamResult, 'reveal' | 'results' | 'assets'>): RevealedState {
  return { key: examResultKey(result), assets: result.reveal ? result.assets : [] };
}

/**
 * Đáp án được mở của phiên thi hiện tại (màn kết quả / xem lại):
 * - vừa chấm: lấy thẳng từ kết quả (`setResult`);
 * - mở lại trang: đọc IndexedDB, rồi (có mạng) hỏi lại get_exam_review: công tắc đọc lúc xem, người
 *   soạn bật / tắt sau khi nộp thì màn xem lại đổi theo. Kết quả mới ghi lại vào phiên và IndexedDB.
 *   Khách: server báo phiên không còn (not_found: phiên khách bị xoá 12 giờ sau khi tạo) → bỏ bản
 *   trên máy, không báo lỗi (điểm lưu kèm phiên vẫn còn).
 */
export function useSessionReveal(opts: {
  session: Session | null;
  quizId: string;
  storage: StorageLike;
  owner: string;
  /** Màn kết quả / xem lại đang mở: mới hỏi lại server và cập nhật bản lưu. */
  active: boolean;
  commit: (next: Session) => void;
}) {
  const { session, quizId, storage, owner, active, commit } = opts;
  const graded = isServerExam(session) && session.exam.status === 'graded' ? session : null;
  const sessionId = graded?.exam.sessionId ?? graded?.exam.grade?.sessionId ?? null;
  const secret = graded?.exam.secret ?? null;
  // Bản đã lưu trên máy (mở lại trang, offline vẫn xem lại được) và bản vừa chấm.
  const [stored, setStored] = useState<{ id: string; value: RevealedState } | null>(null);
  const [fresh, setFresh] = useState<{ id: string; value: RevealedState } | null>(null);
  // Danh tính lúc mở trang: kết quả chấm / xem lại về sau khi đã đăng xuất (đổi tài khoản) thì
  // không ghi vào IndexedDB của danh tính mới.
  const [identity] = useState(offlineIdentity);
  const invalidateGraded = useInvalidateAfterGrading(quizId);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    void readReveal(quizId, sessionId).then((rec) => {
      if (cancelled || !rec) return;
      setStored({ id: sessionId, value: { key: answerKeyFrom(rec.key), assets: rec.assets } });
    });
    return () => {
      cancelled = true;
    };
  }, [quizId, sessionId]);

  // Vừa chấm trong lần mở trang này thì kết quả đã mới, khỏi hỏi lại.
  const review = useExamReview(sessionId, secret, {
    enabled: active && sessionId !== null && fresh?.id !== sessionId,
  });
  const reviewed = review.data;
  // Phiên khách server báo không còn (hết 12 giờ): bỏ qua và xoá bản đã lưu trên máy.
  const gone = secret !== null && review.error !== null && isGoneError(review.error);
  useEffect(() => {
    if (gone && sessionId) void dropReveal(quizId, sessionId);
  }, [gone, sessionId, quizId]);
  const sessionRef = useRef(session);
  useEffect(() => {
    sessionRef.current = session;
  });
  // Kết quả xem lại (công tắc đọc lúc xem): ghi vào IndexedDB, cập nhật điểm lưu kèm phiên. Màn khác
  // (bài đã nộp) cũng nạp cùng dữ liệu này vào cache, nên phải chờ `active`.
  useEffect(() => {
    if (!active || !reviewed) return;
    void storeReveal(quizId, reviewed, secret ?? undefined, identity);
    const current = sessionRef.current;
    if (!isServerExam(current) || current.exam.status !== 'graded') return;
    const grade = gradeFromResult(reviewed);
    if (current.exam.sessionId !== reviewed.session_id || sameGrade(current.exam.grade, grade)) {
      return;
    }
    if (!ownsSavedSession(storage, current, owner)) return;
    commit({ ...current, exam: { ...current.exam, grade } });
  }, [active, reviewed, quizId, secret, storage, owner, commit, identity]);

  /** Vừa chấm xong: dùng ngay kết quả (không đợi IndexedDB / server). */
  const setResult = useCallback(
    (result: ExamResult, guestSecret?: string) => {
      setFresh({ id: result.session_id, value: stateOf(result) });
      void storeReveal(quizId, result, guestSecret, identity);
      invalidateGraded();
    },
    [quizId, identity, invalidateGraded],
  );

  const fromReview = useMemo(
    () => (reviewed && reviewed.session_id === sessionId ? stateOf(reviewed) : null),
    [reviewed, sessionId],
  );
  const value =
    fromReview ??
    (fresh && fresh.id === sessionId ? fresh.value : null) ??
    (stored && stored.id === sessionId && !gone ? stored.value : null) ??
    EMPTY;
  return { ...value, setResult };
}

/** Số phiên khách tối đa hỏi lại get_exam_review mỗi lần mở kho đáp án. */
const GUEST_REFRESH_MAX = 10;

/**
 * Đáp án cho Kho đáp án ở chế độ `reveals`: chỉ câu đã có trong một lần nộp bài thi của chính mình.
 * Công tắc đọc lúc xem (người soạn tắt thì kho trống), bản lưu trên máy chỉ dùng khi không hỏi
 * được server:
 * - Tài khoản: my_revealed_answers; bản đã lưu chỉ khi server lỗi / mất mạng.
 * - Khách: bản đã lưu của các phiên mình giữ bí mật. Có mạng thì hỏi lại get_exam_review (công tắc
 *   theo quiz nên một câu trả lời là biết trạng thái): công tắc tắt → không hiện bản nào; bật →
 *   làm mới các phiên lưu lúc công tắc tắt. Server báo phiên không còn (not_found: phiên khách bị
 *   xoá 12 giờ sau khi tạo) → bỏ bản trên máy, không báo lỗi.
 */
export function useBankReveals(opts: { quizId: string; isAccount: boolean; enabled: boolean }) {
  const { quizId, isAccount, enabled } = opts;
  const server = useMyRevealedAnswers(quizId, { enabled: enabled && isAccount });
  const [local, setLocal] = useState<RevealRecord[] | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void (async () => {
      const identity = offlineIdentity();
      let records = await readQuizReveals(quizId);
      if (!isAccount && typeof navigator !== 'undefined' && navigator.onLine !== false) {
        let switchOn: boolean | null = null;
        let changed = false;
        for (const rec of records.filter((r) => r.secret).slice(0, GUEST_REFRESH_MAX)) {
          // Đã biết công tắc bật: phiên đã có đáp án khỏi hỏi lại.
          if (switchOn === true && rec.reveal) continue;
          try {
            const result = await getExamReview(rec.sessionId, rec.secret);
            switchOn = result.reveal;
            await storeReveal(quizId, result, rec.secret, identity);
            changed = true;
            if (!result.reveal) break;
          } catch (error) {
            if (isGoneError(error)) {
              // Phiên khách đã bị server xoá (hết 12 giờ): bản trên máy cũng bỏ.
              await dropReveal(quizId, rec.sessionId);
              changed = true;
            }
            /* mất mạng / lỗi khác: giữ bản cũ */
          }
        }
        if (changed) records = await readQuizReveals(quizId);
        if (switchOn === false) {
          records = records.map((r) => ({ ...r, reveal: false, key: [], assets: [] }));
        }
      }
      if (!cancelled) setLocal(records);
    })();
    return () => {
      cancelled = true;
    };
  }, [quizId, isAccount, enabled]);

  return useMemo(() => {
    // Tài khoản có câu trả lời của server: chỉ dùng nó (công tắc tắt → rỗng, kể cả bản trên máy).
    const offlineOnly = local ?? [];
    const usable = isAccount && server.data ? [] : offlineOnly;
    const lists = usable.map((r) => r.key);
    const assets = new Map<string, RevealAsset>();
    for (const r of usable) for (const a of r.assets) assets.set(a.name, a);
    if (server.data) {
      lists.push(Object.values(revealedKey(server.data)));
      for (const a of server.data.reveal ? server.data.assets : []) assets.set(a.name, a);
    }
    return {
      key: answerKeyFrom(...lists),
      assets: [...assets.values()],
      loading:
        enabled &&
        (local === null || (isAccount && server.isPending && server.fetchStatus !== 'idle')),
      /** Phiên mới nhất có bí mật (khách ký ảnh lời giải kèm phiên đó). */
      latest: (local ?? []).find((r) => r.reveal) ?? null,
    };
  }, [local, server.data, server.isPending, server.fetchStatus, enabled, isAccount]);
}
