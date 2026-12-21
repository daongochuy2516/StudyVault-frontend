import { useMemo, useState } from 'react';

/**
 * Trạng thái một hộp thoại gắn với một đối tượng. `value` vẫn giữ sau khi đóng để nội dung không
 * nháy trống trong lúc chạy hiệu ứng thoát; `key` tăng mỗi lần mở để form bên trong khởi tạo lại.
 */
export function useDialog<T>() {
  const [state, setState] = useState<{ value: T | null; open: boolean; key: number }>({
    value: null,
    open: false,
    key: 0,
  });
  const actions = useMemo(
    () => ({
      show: (value: T) => setState((s) => ({ value, open: true, key: s.key + 1 })),
      hide: () => setState((s) => ({ ...s, open: false })),
    }),
    [],
  );
  return { ...state, ...actions };
}
