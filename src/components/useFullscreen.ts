import { useCallback, useEffect, useState, type RefObject } from 'react';

export interface Fullscreen {
  /** Đang toàn màn hình (thật hoặc lớp phủ). */
  active: boolean;
  /** Toàn màn hình thật (Fullscreen API). */
  native: boolean;
  /** Lớp phủ cố định thay thế khi trình duyệt không cho (iPhone Safari với phần tử thường). */
  pseudo: boolean;
  toggle: () => Promise<void>;
  exitPseudo: () => void;
}

/**
 * Class của lớp phủ thay thế: phủ cả cửa sổ, chừa vùng an toàn (tai thỏ, thanh home của iPhone;
 * index.html dùng viewport-fit=cover). Dùng thay cho khung thường, không nối thêm vào nó.
 */
export const PSEUDO_FULLSCREEN_CLASS =
  'fixed inset-0 z-50 h-dvh pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)]';

/** Toàn màn hình cho một phần tử, lùi về lớp phủ `fixed inset-0` khi API không dùng được. */
export function useFullscreen(ref: RefObject<HTMLElement | null>): Fullscreen {
  const [native, setNative] = useState(false);
  const [pseudo, setPseudo] = useState(false);

  useEffect(() => {
    const onChange = () =>
      setNative(document.fullscreenElement !== null && document.fullscreenElement === ref.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [ref]);

  // Lớp phủ giả không có phím Esc của trình duyệt: tự bắt. Esc đã được xử lý bên trong (đóng ô
  // tìm, hộp thoại… gọi preventDefault) thì không thoát luôn. Trang phía sau không cuộn theo.
  useEffect(() => {
    if (!pseudo) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) setPseudo(false);
    };
    document.addEventListener('keydown', onKey);
    const root = document.documentElement;
    const overflow = root.style.overflow;
    root.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      root.style.overflow = overflow;
    };
  }, [pseudo]);

  const toggle = useCallback(async () => {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => undefined);
      return;
    }
    if (pseudo) {
      setPseudo(false);
      return;
    }
    const el = ref.current;
    if (el && typeof el.requestFullscreen === 'function') {
      try {
        await el.requestFullscreen();
        return;
      } catch {
        // rơi xuống lớp phủ
      }
    }
    setPseudo(true);
  }, [pseudo, ref]);

  const exitPseudo = useCallback(() => setPseudo(false), []);

  return { active: native || pseudo, native, pseudo, toggle, exitPseudo };
}
