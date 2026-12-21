import { useMemo } from 'react';
import { applyResult, resetWrong, wrongIds } from '../engine';
import type { GuestProgressStore } from '../storage';
import { NO_IDS, type ProgressStore } from './types';

/**
 * Kho tiến độ của khách: tập câu sai trong `sv:progress:v1` (qua useGuestProgress), đúng hành vi
 * Phase 2. Đánh dấu câu chỉ sống trong phiên nên không hỗ trợ cờ lâu dài.
 */
export function useLocalProgressStore(itemId: string, guest: GuestProgressStore): ProgressStore {
  const { progress, update } = guest;
  const wrong = useMemo(() => wrongIds(progress, itemId), [progress, itemId]);

  return useMemo<ProgressStore>(
    () => ({
      kind: 'local',
      ready: true,
      error: null,
      wrongIds: wrong,
      flaggedIds: NO_IDS,
      supportsFlags: false,
      syncState: 'idle',
      reload() {},
      recordGraded(_session, graded) {
        if (graded.correctIds.length === 0 && graded.wrongIds.length === 0) return;
        update((p) => applyResult(p, itemId, graded));
      },
      // Nộp bài ghi lại cả phiên: câu đã ghi lúc luyện tập chạy lại vẫn cho cùng kết quả.
      recordFinished(_session, summary) {
        update((p) => applyResult(p, itemId, summary));
      },
      // Bài thi chấm trên máy chủ: chỉ biết đúng / sai từng câu khi công tắc bật.
      recordExamGraded(_session, summary) {
        if (!summary.detail) return;
        update((p) => applyResult(p, itemId, summary));
      },
      setFlag() {},
      resetWrong() {
        update((p) => resetWrong(p, itemId));
        return Promise.resolve();
      },
    }),
    [wrong, update, itemId],
  );
}
