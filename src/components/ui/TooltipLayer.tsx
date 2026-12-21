import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useMediaQuery } from './useMediaQuery';

const SHOW_DELAY_MS = 400;
const OFFSET = 6;
const MARGIN = 8;

interface ActiveTip {
  key: number;
  text: string;
  target: HTMLElement;
}

function findTarget(node: EventTarget | null): HTMLElement | null {
  if (!(node instanceof Element)) return null;
  const el = node.closest<HTMLElement>('[data-tooltip]');
  return el && el.dataset.tooltip ? el : null;
}

function isFocusVisible(el: Element): boolean {
  try {
    return el.matches(':focus-visible');
  } catch {
    // Trình duyệt / jsdom cũ không hiểu :focus-visible thì coi như focus bằng bàn phím.
    return true;
  }
}

/**
 * Một lớp tooltip duy nhất cho cả app, gắn một lần trong layout. Phần tử chỉ cần
 * `data-tooltip="..."` (không dùng `title`: trình duyệt hiện chậm, không theo theme, không hiện
 * khi focus bằng bàn phím). Tooltip chỉ là trang trí (aria-hidden); nhãn cho trình đọc màn hình
 * phải nằm trên chính phần tử (aria-label). Thiết bị chỉ có cảm ứng không có hover nên bỏ hẳn.
 */
export function TooltipLayer() {
  const canHover = useMediaQuery('(hover: hover)', true);
  const [tip, setTip] = useState<ActiveTip | null>(null);
  const tipRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!canHover) return;
    let timer = 0;
    let current: HTMLElement | null = null;
    let visible = false;
    let counter = 0;

    const show = (el: HTMLElement, delay: number) => {
      window.clearTimeout(timer);
      current = el;
      // Đang hiện một tooltip thì chuyển ngay sang cái mới, không bắt chờ lại (lướt qua thanh công cụ).
      timer = window.setTimeout(
        () => {
          if (current !== el || !el.isConnected) return;
          counter += 1;
          visible = true;
          setTip({ key: counter, text: el.dataset.tooltip ?? '', target: el });
        },
        visible ? 0 : delay,
      );
    };
    const hide = () => {
      window.clearTimeout(timer);
      current = null;
      visible = false;
      setTip(null);
    };

    const onPointerOver = (event: PointerEvent) => {
      if (event.pointerType === 'touch') return;
      const el = findTarget(event.target);
      if (el === current) return;
      if (el) show(el, SHOW_DELAY_MS);
      else hide();
    };
    const onPointerOut = (event: PointerEvent) => {
      // relatedTarget null: con trỏ rời khỏi cửa sổ.
      if (event.relatedTarget === null) hide();
    };
    const onFocusIn = (event: FocusEvent) => {
      const el = findTarget(event.target);
      if (el && isFocusVisible(el)) show(el, 0);
      else if (current) hide();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') hide();
    };

    document.addEventListener('pointerover', onPointerOver);
    document.addEventListener('pointerout', onPointerOut);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('focusout', hide);
    document.addEventListener('pointerdown', hide);
    document.addEventListener('keydown', onKeyDown);
    window.addEventListener('scroll', hide, true);
    window.addEventListener('resize', hide);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('pointerover', onPointerOver);
      document.removeEventListener('pointerout', onPointerOut);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('focusout', hide);
      document.removeEventListener('pointerdown', hide);
      document.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('scroll', hide, true);
      window.removeEventListener('resize', hide);
    };
  }, [canHover]);

  // Đo rồi đặt vị trí trước khi trình duyệt vẽ: ưu tiên phía trên, không đủ chỗ thì lật xuống,
  // và kẹp ngang trong khung nhìn. Ghi thẳng style để khỏi thêm một lượt render.
  useLayoutEffect(() => {
    const node = tipRef.current;
    if (!tip || !node) return;
    const target = tip.target.getBoundingClientRect();
    const box = node.getBoundingClientRect();
    let top = target.top - box.height - OFFSET;
    if (top < MARGIN) top = target.bottom + OFFSET;
    const centered = target.left + target.width / 2 - box.width / 2;
    const left = Math.min(Math.max(centered, MARGIN), window.innerWidth - box.width - MARGIN);
    node.style.top = `${top}px`;
    node.style.left = `${left}px`;
  }, [tip]);

  if (!canHover || !tip) return null;
  return createPortal(
    <div
      key={tip.key}
      ref={tipRef}
      aria-hidden="true"
      style={{ top: -9999, left: -9999 }}
      className="sv-tooltip pointer-events-none fixed z-[80] max-w-xs rounded-md bg-text px-2 py-1 text-xs font-medium text-bg shadow-lg"
    >
      {tip.text}
    </div>,
    document.body,
  );
}
