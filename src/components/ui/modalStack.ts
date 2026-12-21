// Ngăn xếp hộp thoại đang mở. Modal lồng nhau (ConfirmDialog mở từ một Modal, Select dạng
// bottom sheet trong form) cùng nghe phím trên document; chỉ hộp trên cùng được xử lý Esc / Tab,
// nếu không một lần Esc sẽ đóng hết.
const stack: symbol[] = [];

// Người nghe "có hộp thoại nào đang mở không" (vùng toast dời lên trên khi có bottom sheet).
const listeners = new Set<() => void>();
function emit() {
  for (const listener of listeners) listener();
}

export function pushModal(id: symbol): () => void {
  stack.push(id);
  emit();
  return () => {
    const index = stack.lastIndexOf(id);
    if (index !== -1) {
      stack.splice(index, 1);
      emit();
    }
  };
}

/** Cho useSyncExternalStore: báo khi ngăn xếp đổi. */
export function subscribeModals(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function anyModalOpen(): boolean {
  return stack.length > 0;
}

export function isTopModal(id: symbol): boolean {
  return stack[stack.length - 1] === id;
}

// Đếm số lần khoá vì nhiều Modal có thể mở chồng; chỉ trả lại cuộn khi hộp cuối cùng đóng.
let lockCount = 0;
let saved: { overflow: string; paddingRight: string } | null = null;

export function lockBodyScroll(): () => void {
  if (lockCount === 0) {
    const body = document.body;
    // Bù độ rộng thanh cuộn để nội dung phía sau không giật sang phải khi thanh cuộn biến mất.
    const scrollbar = window.innerWidth - document.documentElement.clientWidth;
    saved = { overflow: body.style.overflow, paddingRight: body.style.paddingRight };
    body.style.overflow = 'hidden';
    if (scrollbar > 0) body.style.paddingRight = `${scrollbar}px`;
  }
  lockCount += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    lockCount -= 1;
    if (lockCount === 0 && saved) {
      document.body.style.overflow = saved.overflow;
      document.body.style.paddingRight = saved.paddingRight;
      saved = null;
    }
  };
}
