import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { HtmlFrame } from './HtmlFrame';

const SANDBOX = 'https://stvsandbox.example';

function frameOf(container: HTMLElement): HTMLIFrameElement {
  const frame = container.querySelector('iframe');
  if (!frame) throw new Error('no iframe');
  return frame;
}

/** Nonce trong tin init đầu tiên app gửi cho loader. */
function nonceOf(spy: { mock: { calls: unknown[][] } }): string {
  const first = spy.mock.calls[0]?.[0] as { nonce?: unknown } | undefined;
  return typeof first?.nonce === 'string' ? first.nonce : '';
}

function post(source: unknown, data: unknown, origin = 'null') {
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { data, origin, source: source as Window }));
  });
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('HtmlFrame với origin sandbox', () => {
  function setup(html = '<p>Đề 1</p><script>chay()</script>') {
    const utils = render(<HtmlFrame html={html} title="Đề thi mẫu" sandboxOrigin={SANDBOX} />);
    const frame = frameOf(utils.container);
    const win = frame.contentWindow;
    if (!win) throw new Error('no contentWindow');
    const postMessage = vi.spyOn(win, 'postMessage').mockImplementation(() => undefined);
    return { ...utils, frame, win, postMessage };
  }

  it('iframe trỏ tới loader, sandbox không allow-same-origin', () => {
    const { frame } = setup();
    expect(frame.getAttribute('src')).toBe(`${SANDBOX}/loader`);
    expect(frame.getAttribute('sandbox')).toBe(
      'allow-scripts allow-popups allow-modals allow-forms',
    );
    expect(frame.getAttribute('sandbox')).not.toContain('allow-same-origin');
    expect(frame.getAttribute('referrerpolicy')).toBe('origin');
    expect(frame.title).toBe('Đề thi mẫu');
    expect(screen.getByRole('status')).toHaveTextContent('Đang mở trang…');
  });

  it('bắt tay: load → init{nonce}, ready đúng nonce → render{html}, rendered → hiện', () => {
    const { frame, win, postMessage } = setup();
    fireEvent.load(frame);
    expect(postMessage).toHaveBeenCalledTimes(1);
    const [init, target] = postMessage.mock.calls[0] ?? [];
    expect(target).toBe('*');
    expect(init).toMatchObject({ channel: 'studyvault-sandbox', v: 1, type: 'init' });
    const nonce = nonceOf(postMessage);
    expect(nonce).toMatch(/^[0-9a-f]{32}$/);

    post(win, { channel: 'studyvault-sandbox', v: 1, type: 'ready', nonce });
    expect(postMessage).toHaveBeenLastCalledWith(
      {
        channel: 'studyvault-sandbox',
        v: 1,
        type: 'render',
        nonce,
        html: '<p>Đề 1</p><script>chay()</script>',
        title: 'Đề thi mẫu',
      },
      '*',
    );
    // ready lặp lại không gửi HTML lần hai.
    post(win, { channel: 'studyvault-sandbox', v: 1, type: 'ready', nonce });
    expect(postMessage).toHaveBeenCalledTimes(2);

    post(win, { channel: 'studyvault-sandbox', v: 1, type: 'rendered', nonce });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('tin giả (sai nguồn, sai nonce, origin lạ) không nhận được HTML', () => {
    const { frame, win, postMessage } = setup();
    fireEvent.load(frame);
    const nonce = nonceOf(postMessage);
    post(window, { channel: 'studyvault-sandbox', v: 1, type: 'ready', nonce });
    post(win, { channel: 'studyvault-sandbox', v: 1, type: 'ready', nonce: 'e'.repeat(32) });
    post(
      win,
      { channel: 'studyvault-sandbox', v: 1, type: 'ready', nonce },
      'https://evil.example',
    );
    expect(postMessage).toHaveBeenCalledTimes(1);
  });

  it('loader báo too_large → thông báo lỗi', () => {
    const { frame, win, postMessage } = setup();
    fireEvent.load(frame);
    const nonce = nonceOf(postMessage);
    post(win, { channel: 'studyvault-sandbox', v: 1, type: 'error', code: 'too_large', nonce });
    expect(screen.getByText('Trang quá lớn (tối đa 10 MB).')).toBeInTheDocument();
  });

  it('loader không trả lời → lỗi có nút thử lại (iframe mới, nonce mới)', () => {
    vi.useFakeTimers();
    const { container, postMessage, frame } = setup();
    fireEvent.load(frame);
    const firstNonce = nonceOf(postMessage);
    act(() => {
      vi.advanceTimersByTime(15_000);
    });
    expect(
      screen.getByText('Không mở được trang trong khung cách ly. Thử lại sau ít phút.'),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    const again = frameOf(container);
    const spy = vi
      .spyOn(again.contentWindow as Window, 'postMessage')
      .mockImplementation(() => undefined);
    fireEvent.load(again);
    const secondNonce = nonceOf(spy);
    expect(secondNonce).not.toBe(firstNonce);
  });
});

describe('HtmlFrame dự phòng', () => {
  it.each([
    ['không cấu hình', ''],
    ['origin không hợp lệ', 'http://stvsandbox.example'],
    ['trùng origin app', window.location.origin],
  ])('%s → srcdoc kèm thông báo', (_name, origin) => {
    const { container } = render(<HtmlFrame html="<p>x</p>" title="T" sandboxOrigin={origin} />);
    const frame = frameOf(container);
    expect(frame.getAttribute('srcdoc')).toBe('<p>x</p>');
    expect(frame.hasAttribute('src')).toBe(false);
    expect(frame.getAttribute('sandbox')).toBe(
      'allow-scripts allow-popups allow-modals allow-forms',
    );
    expect(screen.getByRole('note')).toHaveTextContent('script viết trong trang có thể không chạy');
  });

  it('HTML quá 10 MB không được nạp', () => {
    const { container } = render(
      <HtmlFrame html={'x'.repeat(10 * 1024 * 1024 + 1)} title="T" sandboxOrigin={SANDBOX} />,
    );
    expect(container.querySelector('iframe')).toBeNull();
    expect(screen.getByText('Trang quá lớn (tối đa 10 MB).')).toBeInTheDocument();
  });

  it('nút toàn màn hình (lớp phủ khi không có Fullscreen API)', () => {
    render(<HtmlFrame html="<p>x</p>" title="T" sandboxOrigin="" />);
    const region = screen.getByRole('region', { name: 'Trang HTML: T' });
    fireEvent.click(screen.getByRole('button', { name: 'Toàn màn hình' }));
    return vi.waitFor(() => expect(region.className).toContain('fixed'));
  });
});
