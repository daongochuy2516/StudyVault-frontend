import { useCallback, useEffect, useRef, useState } from 'react';
import {
  useMyLessonProgress,
  useSaveLessonProgress,
  type LessonPosition,
} from '../../api/progress';

/** Ghi vị trí đọc tối đa một lần mỗi 10 giây (P5-08). */
export const LESSON_SAVE_INTERVAL_MS = 10_000;

export interface LessonPositionSync {
  /**
   * Vị trí đã lưu trên tài khoản lúc mở bài (để cuộn tới một lần); null = chưa có / khách. Chụp
   * một lần khi vừa tải xong, không đổi theo các lần ghi sau (trình đọc không bị kéo nhảy).
   */
  initial: LessonPosition | null;
  /** Thời điểm đánh dấu đã đọc xong; null = chưa. */
  completedAt: string | null;
  /** false trong lúc đang tải vị trí đã lưu (khách: luôn true). */
  ready: boolean;
  /**
   * Báo vị trí hiện tại (gọi thoải mái khi cuộn): ghi ngay lần đầu, sau đó gộp lại 10 s một lần.
   * Bỏ qua khi chưa `ready` (chưa tải xong vị trí đã lưu): lần báo "đầu trang" lúc mới mở không
   * được ghi đè vị trí cũ.
   */
  report: (position: LessonPosition) => void;
  /** Đánh dấu đã đọc xong (kèm vị trí đang chờ nếu có), ghi ngay. */
  complete: () => void;
}

/**
 * Đồng bộ vị trí đọc bài học lên tài khoản (lesson_progress qua save_lesson_progress).
 * Giãn nhịp: lần báo đầu tiên ghi ngay, các lần sau trong vòng 10 s gộp thành một lần ghi ở cuối
 * khoảng; trang bị ẩn (visibilitychange), đóng (pagehide) hay component gỡ ra thì ghi nốt phần đang
 * chờ. `enabled` false (khách, phiên ẩn danh) thì không đọc không ghi gì.
 *
 * Trình đọc bài học (Phase 4) gọi: `const sync = useLessonPositionSync(item.id, { enabled: account !== null })`,
 * cuộn tới `sync.initial` khi `sync.ready`, gọi `sync.report({ heading, ratio })` khi cuộn và
 * `sync.complete()` khi đọc tới cuối bài.
 */
export function useLessonPositionSync(
  itemId: string,
  { enabled }: { enabled: boolean },
): LessonPositionSync {
  const query = useMyLessonProgress(itemId, enabled);
  const { mutateAsync } = useSaveLessonProgress(itemId);
  const data = query.data;
  const ready = !enabled || data !== undefined || query.isError;
  // Vị trí chụp một lần khi bài vừa tải xong (theo bài: đổi bài thì chụp lại).
  const [snapshot, setSnapshot] = useState<{
    itemId: string;
    position: LessonPosition | null;
  } | null>(null);
  if (enabled && ready && snapshot?.itemId !== itemId) {
    setSnapshot({ itemId, position: data?.position ?? null });
  }
  // Vị trí đang chờ ghi, kèm mục của nó: đổi bài (cùng component) thì không ghi nhầm sang bài mới.
  const pending = useRef<{ itemId: string; position: LessonPosition } | null>(null);
  const lastSentAt = useRef(Number.NEGATIVE_INFINITY);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Bản mới nhất của hàm ghi / cờ bật, cho các listener và cleanup gắn một lần.
  const sendRef = useRef(mutateAsync);
  const enabledRef = useRef(enabled);
  const readyRef = useRef(ready);
  useEffect(() => {
    sendRef.current = mutateAsync;
    enabledRef.current = enabled;
    readyRef.current = ready;
  });

  const clearTimer = useCallback(() => {
    if (timer.current !== null) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  }, []);

  const send = useCallback((position: LessonPosition | null, completed?: boolean) => {
    lastSentAt.current = Date.now();
    // Lỗi mạng bỏ qua: lần báo sau ghi đè vị trí mới hơn.
    sendRef
      .current({ position, ...(completed === undefined ? {} : { completed }) })
      .catch(() => {});
  }, []);

  /** Lấy (và bỏ khỏi hàng chờ) vị trí đang chờ của bài này. */
  const takePending = useCallback((): LessonPosition | null => {
    const p = pending.current;
    pending.current = null;
    return p !== null && p.itemId === itemId ? p.position : null;
  }, [itemId]);

  const flush = useCallback(() => {
    clearTimer();
    const position = takePending();
    if (position === null || !enabledRef.current) return;
    send(position);
  }, [clearTimer, takePending, send]);

  const report = useCallback(
    (position: LessonPosition) => {
      if (!enabledRef.current || !readyRef.current) return;
      pending.current = { itemId, position };
      const wait = lastSentAt.current + LESSON_SAVE_INTERVAL_MS - Date.now();
      if (wait <= 0) flush();
      else timer.current ??= setTimeout(flush, wait);
    },
    [itemId, flush],
  );

  const complete = useCallback(() => {
    if (!enabledRef.current) return;
    clearTimer();
    send(takePending(), true);
  }, [clearTimer, takePending, send]);

  // Gắn lại khi đổi bài: cleanup chạy trước khi hàm ghi trỏ sang bài mới, nên phần đang chờ của
  // bài cũ được ghi cho đúng bài cũ.
  useEffect(() => {
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
      flush();
    };
  }, [flush]);

  return {
    initial: enabled && snapshot?.itemId === itemId ? snapshot.position : null,
    completedAt: enabled ? (data?.completed_at ?? null) : null,
    ready: !enabled || (ready && snapshot?.itemId === itemId),
    report,
    complete,
  };
}

/** Tên ngắn dùng trong tài liệu kế hoạch (HANDOFF): cùng một hook. */
export const useLessonProgress = useLessonPositionSync;
