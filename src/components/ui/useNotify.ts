import { useContext } from 'react';
import { NotifyContext, type Notify } from './toastContext';

/** Báo kết quả thao tác ghi: thành công → success (đóng form), lỗi → error (giữ form mở). */
export function useNotify(): Notify {
  const notify = useContext(NotifyContext);
  // Ném lỗi thay vì trả hàm rỗng: quên bọc provider mà im lặng thì người dùng mất thông báo lỗi.
  if (!notify) throw new Error('useNotify() phải nằm trong <ToastProvider>.');
  return notify;
}
