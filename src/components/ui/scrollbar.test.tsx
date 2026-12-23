import { act, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ScrollArea } from './ScrollArea';
import { MIN_THUMB, bindScrollbar, dragRatio, thumbMetrics, type ScrollSource } from './scrollbar';

describe('thumbMetrics', () => {
  it('không có gì để cuộn thì trả null', () => {
    expect(thumbMetrics(500, 500, 400, 0)).toBeNull();
    expect(thumbMetrics(500, 500.6, 400, 0)).toBeNull();
    expect(thumbMetrics(500, 1000, 0, 0)).toBeNull();
  });

  it('thanh kéo tỉ lệ với phần đang thấy, vị trí theo phần đã cuộn', () => {
    expect(thumbMetrics(500, 1000, 400, 0)).toEqual({ size: 200, offset: 0 });
    expect(thumbMetrics(500, 1000, 400, 250)).toEqual({ size: 200, offset: 100 });
    expect(thumbMetrics(500, 1000, 400, 500)).toEqual({ size: 200, offset: 200 });
  });

  it('trang rất dài: thanh kéo không ngắn hơn MIN_THUMB và vẫn chạm đáy rãnh', () => {
    const end = thumbMetrics(800, 800_000, 600, 799_200);
    expect(end?.size).toBe(MIN_THUMB);
    expect(end?.offset).toBe(600 - MIN_THUMB);
  });

  it('cuộn quá đà (overscroll Safari) không đẩy thanh ra ngoài rãnh', () => {
    expect(thumbMetrics(500, 1000, 400, -40)?.offset).toBe(0);
    expect(thumbMetrics(500, 1000, 400, 900)?.offset).toBe(200);
  });

  it('dragRatio: kéo hết rãnh = cuộn hết nội dung', () => {
    expect(dragRatio(500, 1000, 400, 200)).toBe(2.5);
  });
});

function fakeSource(state: { viewport: number; content: number; scroll: number }) {
  let onScroll = () => {};
  const source: ScrollSource = {
    measure: () => ({ ...state }),
    scrollTo: vi.fn<ScrollSource['scrollTo']>((pos) => {
      state.scroll = pos;
    }),
    subscribe: (_resize, scroll) => {
      onScroll = scroll;
      return () => {};
    },
  };
  return { source, fireScroll: () => onScroll() };
}

function makeTrack(length: number) {
  const track = document.createElement('div');
  const thumb = document.createElement('div');
  track.append(thumb);
  Object.defineProperty(track, 'clientHeight', { value: length });
  document.body.append(track);
  return { track, thumb };
}

describe('bindScrollbar', () => {
  it('đặt cỡ / vị trí thanh kéo và cờ idle, active', () => {
    vi.useFakeTimers();
    const state = { viewport: 500, content: 1000, scroll: 0 };
    const { source, fireScroll } = fakeSource(state);
    const { track, thumb } = makeTrack(400);
    const unbind = bindScrollbar(track, thumb, 'y', source, { pageOnTrackClick: false });

    expect(track.hasAttribute('data-idle')).toBe(false);
    expect(thumb.style.height).toBe('200px');
    expect(thumb.style.transform).toBe('translateY(0px)');

    state.scroll = 500;
    fireScroll();
    expect(thumb.style.transform).toBe('translateY(200px)');
    expect(track.hasAttribute('data-active')).toBe(true);
    vi.advanceTimersByTime(1000);
    expect(track.hasAttribute('data-active')).toBe(false);

    state.content = 500;
    fireScroll();
    expect(track.hasAttribute('data-idle')).toBe(true);
    unbind();
    vi.useRealTimers();
  });

  it('kéo thanh kéo cuộn nội dung theo tỉ lệ', () => {
    const state = { viewport: 500, content: 1000, scroll: 0 };
    const { source } = fakeSource(state);
    const { track, thumb } = makeTrack(400);
    const unbind = bindScrollbar(track, thumb, 'y', source, { pageOnTrackClick: false });

    thumb.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientY: 10, bubbles: true }));
    expect(track.hasAttribute('data-dragging')).toBe(true);
    expect(document.documentElement.style.userSelect).toBe('none');
    thumb.dispatchEvent(new MouseEvent('pointermove', { clientY: 50 }));
    expect(source.scrollTo).toHaveBeenLastCalledWith(100, false);
    thumb.dispatchEvent(new MouseEvent('pointerup'));
    expect(track.hasAttribute('data-dragging')).toBe(false);
    expect(document.documentElement.style.userSelect).toBe('');
    unbind();
  });

  it('bấm rãnh lật một trang chỉ khi bật pageOnTrackClick', () => {
    const state = { viewport: 500, content: 2000, scroll: 0 };
    const { source } = fakeSource(state);
    const { track, thumb } = makeTrack(400);
    const unbind = bindScrollbar(track, thumb, 'y', source, { pageOnTrackClick: true });
    track.dispatchEvent(new MouseEvent('pointerdown', { button: 0, clientY: 300, bubbles: true }));
    expect(source.scrollTo).toHaveBeenLastCalledWith(450, true);
    unbind();
  });
});

describe('ScrollArea', () => {
  it('khung cuộn giữ thuộc tính, ẩn thanh gốc; rãnh tự vẽ ẩn với trình đọc màn hình', async () => {
    const ref = { current: null as HTMLElement | null };
    const { container } = render(
      <ScrollArea as="nav" axis="x" aria-label="Tabs" viewportRef={ref} className="overflow-x-auto">
        <a href="#a">A</a>
      </ScrollArea>,
    );
    await act(async () => {});
    const nav = screen.getByRole('navigation', { name: 'Tabs' });
    expect(ref.current).toBe(nav);
    expect(nav.className).toContain('scrollbar-none');
    const track = container.querySelector('.sb-track');
    expect(track?.getAttribute('aria-hidden')).toBe('true');
    expect(track?.getAttribute('data-axis')).toBe('x');
    // jsdom không có layout: không có gì để cuộn.
    expect(track?.hasAttribute('data-idle')).toBe(true);
  });
});
