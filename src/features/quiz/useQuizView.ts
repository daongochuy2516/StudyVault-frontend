import { useCallback } from 'react';
import { useSearchParams } from 'react-router';

// Trạng thái màn hình của quiz nằm trên URL (P2-41, F-124): tải lại / chia sẻ link giữ đúng màn.
export const QUIZ_VIEWS = ['setup', 'play', 'result', 'review', 'bank', 'history'] as const;
export type QuizView = (typeof QUIZ_VIEWS)[number];

export const REVIEW_FILTERS = ['all', 'wrong', 'blank', 'flagged', 'correct'] as const;
export type ReviewFilter = (typeof REVIEW_FILTERS)[number];

/** Mở màn Xem lại ở bộ lọc hữu ích nhất (L16): Sai → Bỏ trống → Tất cả. */
export function initialReviewFilter(counts: { wrong: number; blank: number }): ReviewFilter {
  if (counts.wrong > 0) return 'wrong';
  if (counts.blank > 0) return 'blank';
  return 'all';
}

export const BANK_DISPLAYS = ['full', 'answer', 'cards'] as const;
export type BankDisplay = (typeof BANK_DISPLAYS)[number];

function pick<T extends string>(values: readonly T[], raw: string | null): T | null {
  return values.find((v) => v === raw) ?? null;
}

export function parseView(raw: string | null): QuizView | null {
  return pick(QUIZ_VIEWS, raw);
}

/**
 * Lối vào có sẵn của màn Thiết lập (P6-12): `?preset=due` (từ thẻ "Hôm nay cần ôn" ở /me) làm nổi
 * thẻ "Ôn tập đến hạn". Giá trị lạ bỏ qua.
 */
export const SETUP_PRESETS = ['due'] as const;
export type SetupPreset = (typeof SETUP_PRESETS)[number];

export function parsePreset(raw: string | null): SetupPreset | null {
  return pick(SETUP_PRESETS, raw);
}

/** Tham số riêng của từng màn: rời màn thì bỏ để URL gọn. */
const VIEW_PARAMS: Record<QuizView, readonly string[]> = {
  setup: ['preset'],
  play: [],
  result: [],
  review: ['filter'],
  bank: ['display', 'q'],
  // Bài đã nộp (D-75): danh sách, thêm `exam=<phiên>` là xem lại một bài (`from=me`: mở từ /me).
  history: ['exam', 'filter', 'from'],
};
const ALL_VIEW_PARAMS = ['filter', 'display', 'q', 'preset', 'exam', 'from'];

export function useQuizParams() {
  const [params, setParams] = useSearchParams();

  const setView = useCallback(
    (view: QuizView, opts: { replace?: boolean; extra?: Record<string, string> } = {}) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          next.set('view', view);
          for (const key of ALL_VIEW_PARAMS) {
            if (!VIEW_PARAMS[view].includes(key)) next.delete(key);
          }
          for (const [k, v] of Object.entries(opts.extra ?? {})) next.set(k, v);
          return next;
        },
        { replace: opts.replace },
      );
    },
    [setParams],
  );

  /** Đổi một tham số của màn hiện tại (lọc, chế độ hiển thị, ô tìm); luôn thay thế lịch sử. */
  const setParam = useCallback(
    (key: string, value: string | null) => {
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev);
          if (value === null || value === '') next.delete(key);
          else next.set(key, value);
          return next;
        },
        { replace: true },
      );
    },
    [setParams],
  );

  return {
    rawView: params.get('view'),
    requestedView: parseView(params.get('view')),
    filter: pick(REVIEW_FILTERS, params.get('filter')) ?? 'all',
    display: pick(BANK_DISPLAYS, params.get('display')) ?? 'full',
    query: params.get('q') ?? '',
    preset: parsePreset(params.get('preset')),
    setView,
    setParam,
  };
}
