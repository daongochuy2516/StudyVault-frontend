import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { abandonBootLocale, isLocaleReady, subscribeLocale, whenLocaleReady } from './locale';
import { useLocale } from './useLocale';

// Mở trang với lựa chọn tiếng Anh: chờ chunk tối đa chừng này; quá hạn thì cả phiên hiển thị tiếng
// Việt (chunk tới muộn không tự đổi, xem abandonBootLocale).
const BOOT_WAIT_MS = 2500;

/** Khoá `data-focus-key` của phần tử đang focus (nút đổi ngôn ngữ, nút menu tài khoản). */
function focusedKey(): string | null {
  if (typeof document === 'undefined') return null;
  const el = document.activeElement?.closest('[data-focus-key]');
  return el?.getAttribute('data-focus-key') ?? null;
}

/**
 * Dựng lại toàn bộ cây con khi đổi ngôn ngữ (key theo ngôn ngữ): t() là hàm thường nên component
 * không tự biết chuỗi đã đổi. Đổi ngôn ngữ = mount lại cây dưới provider, state cục bộ chưa lưu
 * mất (useChangeLocale hỏi trước nếu trang có chốt "chưa lưu"); URL, cache truy vấn và phiên đăng
 * nhập vẫn giữ. Focus đang ở phần tử có `data-focus-key` thì được trả lại phần tử tương ứng.
 */
export function LanguageProvider({ children }: { children: ReactNode }) {
  const locale = useLocale();
  const [ready, setReady] = useState(isLocaleReady);
  const focusKey = useRef<string | null>(null);
  const shownLocale = useRef(locale);

  useEffect(() => {
    if (ready) return;
    let alive = true;
    const done = () => {
      if (alive) setReady(true);
    };
    const timer = window.setTimeout(() => {
      abandonBootLocale();
      done();
    }, BOOT_WAIT_MS);
    void whenLocaleReady().then(done);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [ready]);

  // Ghi lại focus ngay lúc trạng thái ngôn ngữ đổi (trước khi React gỡ cây cũ).
  useEffect(
    () =>
      subscribeLocale(() => {
        focusKey.current = focusedKey();
      }),
    [],
  );

  useEffect(() => {
    if (shownLocale.current === locale) return;
    shownLocale.current = locale;
    const key = focusKey.current;
    focusKey.current = null;
    if (!key) return;
    // Khoá là hằng trong code (không có dấu nháy), không cần escape.
    document.querySelector<HTMLElement>(`[data-focus-key="${key}"]`)?.focus();
  }, [locale]);

  if (!ready) return null;
  return <Fragment key={locale}>{children}</Fragment>;
}
