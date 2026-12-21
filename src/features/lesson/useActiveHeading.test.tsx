import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { useState } from 'react';
import { nextActiveState, useActiveHeading, type ActiveState } from './useActiveHeading';

const ORDER = ['mo-dau', 'than-bai', 'ket-luan'];
const empty: ActiveState = { active: null, inBand: new Set() };

describe('nextActiveState', () => {
  it('heading vào dải đọc → thành mục đang đọc; nhiều heading thì lấy cái sau cùng', () => {
    let s = nextActiveState(empty, ORDER, [{ slug: 'mo-dau', isIntersecting: true, below: false }]);
    expect(s.active).toBe('mo-dau');
    s = nextActiveState(s, ORDER, [{ slug: 'than-bai', isIntersecting: true, below: false }]);
    expect(s.active).toBe('than-bai');
  });

  it('heading rời dải lên trên (cuộn xuống qua nó) → vẫn là mục đang đọc', () => {
    let s = nextActiveState(empty, ORDER, [
      { slug: 'than-bai', isIntersecting: true, below: false },
    ]);
    s = nextActiveState(s, ORDER, [{ slug: 'than-bai', isIntersecting: false, below: false }]);
    expect(s.active).toBe('than-bai');
    expect(s.inBand.size).toBe(0);
  });

  it('heading đang đọc rời dải xuống dưới (cuộn ngược lên) → về heading liền trước', () => {
    let s: ActiveState = { active: 'ket-luan', inBand: new Set(['ket-luan']) };
    s = nextActiveState(s, ORDER, [{ slug: 'ket-luan', isIntersecting: false, below: true }]);
    expect(s.active).toBe('than-bai');
    // Heading đầu tiên rời xuống dưới: chưa tới mục nào.
    s = { active: 'mo-dau', inBand: new Set() };
    s = nextActiveState(s, ORDER, [{ slug: 'mo-dau', isIntersecting: false, below: true }]);
    expect(s.active).toBeNull();
  });

  it('heading khác (không phải mục đang đọc) rời dải xuống dưới thì không đổi', () => {
    const s = nextActiveState({ active: 'mo-dau', inBand: new Set() }, ORDER, [
      { slug: 'ket-luan', isIntersecting: false, below: true },
    ]);
    expect(s.active).toBe('mo-dau');
  });
});

// ---- Hook với IntersectionObserver giả -------------------------------------------------------

type Callback = (entries: IntersectionObserverEntry[]) => void;

class FakeIO {
  static instances: FakeIO[] = [];
  observed = new Set<Element>();
  options: IntersectionObserverInit | undefined;
  cb: Callback;
  constructor(cb: Callback, options?: IntersectionObserverInit) {
    this.cb = cb;
    this.options = options;
    FakeIO.instances.push(this);
  }
  observe(el: Element) {
    this.observed.add(el);
  }
  unobserve(el: Element) {
    this.observed.delete(el);
  }
  disconnect() {
    this.observed.clear();
  }
  takeRecords() {
    return [];
  }
  /** Báo một heading đi qua mép dải (dải: 0–300px của khung 1000px). */
  fire(el: Element, isIntersecting: boolean, top: number) {
    this.cb([
      {
        target: el,
        isIntersecting,
        boundingClientRect: { top } as DOMRectReadOnly,
        rootBounds: { top: 0, bottom: 300 } as DOMRectReadOnly,
      } as IntersectionObserverEntry,
    ]);
  }
}

const originalIO = globalThis.IntersectionObserver;
beforeEach(() => {
  FakeIO.instances = [];
  globalThis.IntersectionObserver = FakeIO as unknown as typeof IntersectionObserver;
});
afterEach(() => {
  globalThis.IntersectionObserver = originalIO;
});

function Harness() {
  const [root, setRoot] = useState<HTMLDivElement | null>(null);
  const active = useActiveHeading(root, ORDER);
  return (
    <div>
      <p data-testid="active">{active ?? '-'}</p>
      <div ref={setRoot}>
        <h2 id="h-mo-dau">Mở đầu</h2>
        <p>…</p>
        <h2 id="h-than-bai">Thân bài</h2>
        <p>…</p>
        <h3 id="h-ket-luan">Kết luận</h3>
      </div>
    </div>
  );
}

describe('useActiveHeading', () => {
  it('theo dõi mọi heading của mục lục với dải đọc 30% trên', () => {
    render(<Harness />);
    const io = FakeIO.instances.at(-1)!;
    expect(io.options?.rootMargin).toBe('0px 0px -70% 0px');
    expect([...io.observed].map((e) => e.id)).toEqual(['h-mo-dau', 'h-than-bai', 'h-ket-luan']);
  });

  it('cuộn xuống rồi cuộn ngược lên: mục đang đọc đổi đúng', () => {
    const { getByTestId, container } = render(<Harness />);
    const io = FakeIO.instances.at(-1)!;
    const h = (id: string) => container.querySelector(`#${id}`)!;
    expect(getByTestId('active')).toHaveTextContent('-');

    act(() => io.fire(h('h-mo-dau'), true, 100));
    expect(getByTestId('active')).toHaveTextContent('mo-dau');
    act(() => io.fire(h('h-mo-dau'), false, -20));
    act(() => io.fire(h('h-than-bai'), true, 250));
    expect(getByTestId('active')).toHaveTextContent('than-bai');
    act(() => io.fire(h('h-than-bai'), false, -40));
    // Đọc giữa mục, không heading nào trong dải: giữ nguyên.
    expect(getByTestId('active')).toHaveTextContent('than-bai');

    // Cuộn ngược lên: "Thân bài" vào lại dải rồi rời xuống dưới.
    act(() => io.fire(h('h-than-bai'), true, 10));
    act(() => io.fire(h('h-than-bai'), false, 320));
    expect(getByTestId('active')).toHaveTextContent('mo-dau');
  });

  it('gỡ component thì ngắt observer', () => {
    const { unmount } = render(<Harness />);
    const io = FakeIO.instances.at(-1)!;
    unmount();
    expect(io.observed.size).toBe(0);
  });
});
