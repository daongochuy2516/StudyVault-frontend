import { act, cleanup, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { installFakeSpeech, makeVoice, uninstallFakeSpeech, type FakeSpeech } from './speechMock';
import { speechSupported, useSpeech } from './useSpeech';

let fake: FakeSpeech;

beforeEach(() => {
  fake = installFakeSpeech();
});

afterEach(() => {
  cleanup();
  uninstallFakeSpeech();
});

describe('useSpeech', () => {
  it('không có Web Speech API: supported = false, gọi hàm không làm gì', () => {
    uninstallFakeSpeech();
    expect(speechSupported()).toBe(false);
    const { result } = renderHook(() => useSpeech(1));
    expect(result.current.supported).toBe(false);
    act(() => result.current.start(['a']));
    expect(result.current.status).toBe('idle');
  });

  it('đọc lần lượt từng câu (vi-VN, giọng Việt), hết hàng đợi thì ended', () => {
    const { result } = renderHook(() => useSpeech(1.25));
    act(() => result.current.start(['Một.', 'Hai.', 'Ba.'], 1));
    expect(fake.synth.cancel).toHaveBeenCalled();
    expect(fake.synth.resume).toHaveBeenCalled();
    expect(fake.last()).toMatchObject({ text: 'Hai.', lang: 'vi-VN', rate: 1.25 });
    expect(fake.last()?.voice?.lang).toBe('vi-VN');
    expect(result.current).toMatchObject({ status: 'playing', index: 1, ended: false });
    act(() => fake.finish());
    expect(fake.last()?.text).toBe('Ba.');
    expect(result.current.index).toBe(2);
    act(() => fake.finish());
    expect(result.current).toMatchObject({ status: 'idle', index: -1, ended: true });
    expect(fake.spoken).toHaveLength(2);
  });

  it('tạm dừng / đọc tiếp / dừng; sự kiện của câu cũ sau khi dừng bị bỏ qua', () => {
    const { result } = renderHook(() => useSpeech(1));
    act(() => result.current.start(['Một.', 'Hai.']));
    act(() => result.current.pause());
    expect(fake.synth.pause).toHaveBeenCalled();
    expect(result.current.status).toBe('paused');
    act(() => result.current.resume());
    expect(result.current.status).toBe('playing');
    const first = fake.last()!;
    act(() => result.current.stop());
    expect(result.current).toMatchObject({ status: 'idle', index: -1, ended: false });
    act(() => first.onend?.());
    expect(fake.spoken).toHaveLength(1);
  });

  it('đổi tốc độ khi đang đọc: đọc lại câu hiện tại với tốc độ mới', () => {
    const { result, rerender } = renderHook(({ rate }) => useSpeech(rate), {
      initialProps: { rate: 1 },
    });
    act(() => result.current.start(['Một.', 'Hai.']));
    act(() => fake.finish());
    const old = fake.last()!;
    rerender({ rate: 1.5 });
    expect(fake.last()).not.toBe(old);
    expect(fake.last()).toMatchObject({ text: 'Hai.', rate: 1.5 });
    // onend của utterance cũ (bị cancel) không đẩy sang câu sau.
    act(() => old.onend?.());
    expect(fake.spoken.filter((u) => u.text === 'Hai.')).toHaveLength(2);
    expect(result.current.index).toBe(1);
  });

  it('lỗi interrupted (do cancel) bỏ qua; lỗi khác thì dừng', () => {
    const { result } = renderHook(() => useSpeech(1));
    act(() => result.current.start(['Một.', 'Hai.']));
    act(() => fake.fail('interrupted'));
    expect(result.current.status).toBe('playing');
    act(() => fake.fail('synthesis-failed'));
    expect(result.current).toMatchObject({ status: 'idle', index: -1 });
  });

  it('tab bị ẩn thì dừng; unmount thì cancel', () => {
    const { result, unmount } = renderHook(() => useSpeech(1));
    act(() => result.current.start(['Một.', 'Hai.']));
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(result.current.status).toBe('idle');
    // Khôi phục (thuộc tính riêng của document che getter của Document.prototype).
    delete (document as { visibilityState?: unknown }).visibilityState;
    expect(document.visibilityState).toBe('visible');
    fake.synth.cancel.mockClear();
    unmount();
    expect(fake.synth.cancel).toHaveBeenCalled();
  });

  it('không có giọng tiếng Việt: báo noVietnameseVoice, vẫn đọc (giọng mặc định)', () => {
    fake.setVoices([makeVoice('en-US')]);
    const { result } = renderHook(() => useSpeech(1));
    expect(result.current.noVietnameseVoice).toBe(true);
    act(() => result.current.start(['Xin chào.']));
    expect(fake.last()).toMatchObject({ text: 'Xin chào.', lang: 'vi-VN', voice: null });
    act(() => fake.setVoices([makeVoice('vi-VN')]));
    expect(result.current.noVietnameseVoice).toBe(false);
  });

  it('dừng giữa chừng (dừng tay / ẩn tab / lỗi) nhớ câu đang đọc ở stoppedAt; start xoá', () => {
    const { result } = renderHook(() => useSpeech(1));
    act(() => result.current.start(['Một.', 'Hai.', 'Ba.']));
    act(() => fake.finish());
    act(() => result.current.stop());
    expect(result.current).toMatchObject({ status: 'idle', index: -1, stoppedAt: 1, ended: false });
    act(() => result.current.start(['Một.', 'Hai.', 'Ba.'], 1));
    expect(result.current).toMatchObject({ status: 'playing', index: 1, stoppedAt: -1 });
    act(() => fake.fail('synthesis-failed'));
    expect(result.current).toMatchObject({ status: 'idle', stoppedAt: 1 });
    act(() => result.current.start(['Một.', 'Hai.', 'Ba.'], 2));
    act(() => fake.finish());
    expect(result.current).toMatchObject({ ended: true, stoppedAt: -1 });
  });

  it('resume khi không tạm dừng (đã dừng hẳn) không làm gì', () => {
    const { result } = renderHook(() => useSpeech(1));
    act(() => result.current.start(['Một.']));
    act(() => result.current.stop());
    fake.synth.resume.mockClear();
    act(() => result.current.resume());
    expect(result.current.status).toBe('idle');
    expect(fake.synth.resume).not.toHaveBeenCalled();
  });

  it('đổi tốc độ lúc tạm dừng: vẫn tạm dừng, không đọc; đọc tiếp thì đọc lại câu với tốc độ mới', () => {
    const { result, rerender } = renderHook(({ rate }) => useSpeech(rate), {
      initialProps: { rate: 1 },
    });
    act(() => result.current.start(['Một.', 'Hai.']));
    act(() => result.current.pause());
    const spoken = fake.spoken.length;
    fake.synth.cancel.mockClear();
    rerender({ rate: 2 });
    expect(result.current.status).toBe('paused');
    expect(fake.spoken).toHaveLength(spoken);
    expect(fake.synth.cancel).not.toHaveBeenCalled();
    act(() => result.current.resume());
    expect(fake.synth.cancel).toHaveBeenCalled();
    expect(fake.synth.resume).toHaveBeenCalled();
    expect(fake.spoken).toHaveLength(spoken + 1);
    expect(fake.last()).toMatchObject({ text: 'Một.', rate: 2 });
    expect(result.current.status).toBe('playing');
  });
});
