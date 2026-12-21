const FOCUSABLE = [
  'a[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  '[tabindex]',
  '[contenteditable="true"]',
].join(',');

/**
 * Các phần tử nhận được Tab trong `root`. Không lọc theo kích thước hiển thị vì jsdom không tính
 * layout; phần tử ẩn trong dự án đều dùng `hidden`/`inert` nên lọc theo đó là đủ.
 */
export function getFocusable(root: HTMLElement): HTMLElement[] {
  return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(
    (el) => el.tabIndex >= 0 && !el.closest('[hidden], [inert]'),
  );
}
