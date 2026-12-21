import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { LessonProgress, SaveLessonVars } from '../../api/progress';
import { LESSON_SAVE_INTERVAL_MS, useLessonPositionSync } from './useLessonPositionSync';

const h = vi.hoisted(() => ({
  data: undefined as LessonProgress | null | undefined,
  isError: false,
  queryEnabled: [] as boolean[],
  save: vi.fn<(v: SaveLessonVars) => Promise<unknown>>(),
}));

vi.mock('../../api/progress', () => ({
  useMyLessonProgress: (_id: string, enabled: boolean) => {
    h.queryEnabled.push(enabled);
    return { data: enabled ? h.data : undefined, isError: h.isError };
  },
  useSaveLessonProgress: () => ({ mutateAsync: h.save }),
}));

const saved: LessonProgress = {
  item_id: 'l1',
  position: { heading: 'muc-2', ratio: 0.3 },
  completed_at: null,
  updated_at: '2026-12-20T08:00:00Z',
};

describe('useLessonPositionSync', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    h.data = saved;
    h.isError = false;
    h.queryEnabled = [];
    h.save.mockReset();
    h.save.mockResolvedValue(saved);
  });
  afterEach(() => vi.useRealTimers());

  it('trả vị trí đã lưu; lần báo đầu ghi ngay, sau đó gộp 10 s một lần (ghi bản cuối)', () => {
    const { result } = renderHook(() => useLessonPositionSync('l1', { enabled: true }));
    expect(result.current.ready).toBe(true);
    expect(result.current.initial).toEqual({ heading: 'muc-2', ratio: 0.3 });

    act(() => result.current.report({ ratio: 0.31 }));
    expect(h.save).toHaveBeenCalledTimes(1);
    expect(h.save).toHaveBeenLastCalledWith({ position: { ratio: 0.31 } });

    act(() => {
      vi.advanceTimersByTime(1000);
      result.current.report({ ratio: 0.4 });
      vi.advanceTimersByTime(1000);
      result.current.report({ ratio: 0.5 });
    });
    expect(h.save).toHaveBeenCalledTimes(1);
    act(() => vi.advanceTimersByTime(LESSON_SAVE_INTERVAL_MS));
    expect(h.save).toHaveBeenCalledTimes(2);
    expect(h.save).toHaveBeenLastCalledWith({ position: { ratio: 0.5 } });

    // Không có gì mới: không ghi thêm
    act(() => vi.advanceTimersByTime(LESSON_SAVE_INTERVAL_MS * 3));
    expect(h.save).toHaveBeenCalledTimes(2);
  });

  it('trang bị ẩn / đóng / gỡ component thì ghi nốt phần đang chờ', () => {
    const { result, unmount } = renderHook(() => useLessonPositionSync('l1', { enabled: true }));
    act(() => result.current.report({ ratio: 0.1 }));
    act(() => result.current.report({ ratio: 0.2 }));
    expect(h.save).toHaveBeenCalledTimes(1);

    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    visibility.mockRestore();
    expect(h.save).toHaveBeenCalledTimes(2);
    expect(h.save).toHaveBeenLastCalledWith({ position: { ratio: 0.2 } });

    act(() => result.current.report({ ratio: 0.3 }));
    act(() => {
      window.dispatchEvent(new Event('pagehide'));
    });
    expect(h.save).toHaveBeenCalledTimes(3);

    act(() => result.current.report({ ratio: 0.4 }));
    unmount();
    expect(h.save).toHaveBeenCalledTimes(4);
    expect(h.save).toHaveBeenLastCalledWith({ position: { ratio: 0.4 } });
    // Hẹn giờ cũ đã huỷ: không ghi lần nữa
    vi.advanceTimersByTime(LESSON_SAVE_INTERVAL_MS * 2);
    expect(h.save).toHaveBeenCalledTimes(4);
  });

  it('complete() ghi ngay kèm vị trí đang chờ và completed = true', () => {
    const { result } = renderHook(() => useLessonPositionSync('l1', { enabled: true }));
    act(() => result.current.report({ ratio: 0.9 }));
    act(() => result.current.report({ ratio: 1 }));
    act(() => result.current.complete());
    expect(h.save).toHaveBeenLastCalledWith({ position: { ratio: 1 }, completed: true });
    act(() => vi.advanceTimersByTime(LESSON_SAVE_INTERVAL_MS * 2));
    expect(h.save).toHaveBeenCalledTimes(2);
  });

  it('khách: không đọc, không ghi', () => {
    const { result, unmount } = renderHook(() => useLessonPositionSync('l1', { enabled: false }));
    expect(h.queryEnabled.every((e) => !e)).toBe(true);
    expect(result.current.ready).toBe(true);
    expect(result.current.initial).toBeNull();
    act(() => result.current.report({ ratio: 0.5 }));
    act(() => result.current.complete());
    unmount();
    expect(h.save).not.toHaveBeenCalled();
  });

  it('lỗi mạng khi ghi không văng ra ngoài', async () => {
    h.save.mockRejectedValue(new Error('mạng'));
    const { result } = renderHook(() => useLessonPositionSync('l1', { enabled: true }));
    act(() => result.current.report({ ratio: 0.5 }));
    await act(async () => {
      await Promise.resolve();
    });
    expect(h.save).toHaveBeenCalledTimes(1);
  });

  it('chưa tải xong vị trí đã lưu: bỏ qua report (không ghi đè vị trí cũ bằng "đầu trang")', () => {
    h.data = undefined;
    const { result, rerender, unmount } = renderHook(() =>
      useLessonPositionSync('l1', { enabled: true }),
    );
    expect(result.current.ready).toBe(false);
    expect(result.current.initial).toBeNull();
    act(() => result.current.report({ ratio: 0 }));
    act(() => vi.advanceTimersByTime(LESSON_SAVE_INTERVAL_MS * 2));
    expect(h.save).not.toHaveBeenCalled();

    h.data = saved;
    rerender();
    expect(result.current.ready).toBe(true);
    expect(result.current.initial).toEqual({ heading: 'muc-2', ratio: 0.3 });
    act(() => result.current.report({ ratio: 0.35 }));
    expect(h.save).toHaveBeenCalledTimes(1);
    expect(h.save).toHaveBeenLastCalledWith({ position: { ratio: 0.35 } });
    unmount();
  });

  it('initial chụp một lần: các lần ghi sau (cache đổi) không làm trình đọc nhảy', () => {
    const { result, rerender } = renderHook(() => useLessonPositionSync('l1', { enabled: true }));
    const first = result.current.initial;
    act(() => result.current.report({ ratio: 0.8 }));
    h.data = { ...saved, position: { ratio: 0.8 }, updated_at: '2026-12-21T08:00:00Z' };
    rerender();
    expect(result.current.initial).toBe(first);
    expect(result.current.initial).toEqual({ heading: 'muc-2', ratio: 0.3 });
  });

  it('đổi bài: chụp lại vị trí của bài mới', () => {
    const { result, rerender } = renderHook(
      ({ id }: { id: string }) => useLessonPositionSync(id, { enabled: true }),
      { initialProps: { id: 'l1' } },
    );
    expect(result.current.initial).toEqual({ heading: 'muc-2', ratio: 0.3 });
    h.data = { ...saved, item_id: 'l2', position: { page: 4 } };
    rerender({ id: 'l2' });
    expect(result.current.initial).toEqual({ page: 4 });
  });

  it('tải lỗi: vẫn ready (initial null) và ghi được', () => {
    h.data = undefined;
    h.isError = true;
    const { result } = renderHook(() => useLessonPositionSync('l1', { enabled: true }));
    expect(result.current.ready).toBe(true);
    expect(result.current.initial).toBeNull();
    act(() => result.current.report({ ratio: 0.2 }));
    expect(h.save).toHaveBeenCalledTimes(1);
  });
});
