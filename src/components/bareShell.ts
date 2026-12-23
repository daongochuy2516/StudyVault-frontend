import { useLayoutEffect, useSyncExternalStore } from 'react';

/*
  Trang chiếm trọn cửa sổ (trình xem PDF, D-65): trang gọi `useBareShell()`, AppLayout bỏ header,
  BottomNav, lề và thanh cuộn trang; `<main>` cao đúng một màn hình. Chỉ trang mới biết mình là loại
  nào (đường dẫn mục PDF giống mọi mục khác) nên không suy ra từ route được.
*/
let requests = 0;
const listeners = new Set<() => void>();

function change(delta: number) {
  requests += delta;
  for (const notify of listeners) notify();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Bỏ khung app chừng nào component còn hiển thị. Chạy trước khi vẽ nên header không nháy. */
export function useBareShell(): void {
  useLayoutEffect(() => {
    change(1);
    return () => change(-1);
  }, []);
}

export function useIsBareShell(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => requests > 0,
    () => false,
  );
}
