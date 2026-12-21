import { useEffect, useRef } from 'react';
import { env } from '../lib/env';
import { useTheme } from '../theme/ThemeContext';

// Cloudflare Turnstile (P1-24). Supabase Auth kiểm token khi bật CAPTCHA (đăng nhập, đăng ký,
// đăng nhập ẩn danh). Chưa có VITE_TURNSTILE_SITE_KEY thì không hiện gì và token là undefined.
const SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface TurnstileApi {
  render(el: HTMLElement, opts: Record<string, unknown>): string;
  remove(id: string): void;
  reset(id: string): void;
}
declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

// Chỉ nhận đúng API (có hàm render): phần tử có id="turnstile" cũng hiện ra ở window.turnstile
// (named access), không được nhầm nó là thư viện.
export function readTurnstileApi(): TurnstileApi | null {
  const api: unknown = window.turnstile;
  return typeof (api as Partial<TurnstileApi> | undefined)?.render === 'function'
    ? (api as TurnstileApi)
    : null;
}

let scriptPromise: Promise<TurnstileApi> | null = null;
function loadScript(): Promise<TurnstileApi> {
  const ready = readTurnstileApi();
  if (ready) return Promise.resolve(ready);
  scriptPromise ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SCRIPT_SRC;
    s.async = true;
    s.onload = () => {
      const api = readTurnstileApi();
      if (api) resolve(api);
      else reject(new Error('turnstile'));
    };
    s.onerror = () => {
      scriptPromise = null;
      reject(new Error('turnstile'));
    };
    document.head.appendChild(s);
  });
  return scriptPromise;
}

export const isCaptchaEnabled = Boolean(env.VITE_TURNSTILE_SITE_KEY);

export interface TurnstileProps {
  /** Gọi với token mới, hoặc null khi token hết hạn / lỗi. */
  onToken: (token: string | null) => void;
  /** Đổi giá trị này để lấy token mới (token chỉ dùng được một lần). */
  resetKey?: number;
  action?: string;
}

export function Turnstile({ resetKey = 0, ...props }: TurnstileProps) {
  if (!isCaptchaEnabled) return null;
  // resetKey đổi = gắn lại widget để lấy token mới (token Turnstile chỉ dùng được một lần).
  return <TurnstileWidget key={resetKey} {...props} />;
}

function TurnstileWidget({ onToken, action }: Omit<TurnstileProps, 'resetKey'>) {
  const ref = useRef<HTMLDivElement>(null);
  const { theme } = useTheme();
  const onTokenRef = useRef(onToken);
  useEffect(() => {
    onTokenRef.current = onToken;
  }, [onToken]);

  useEffect(() => {
    const siteKey = env.VITE_TURNSTILE_SITE_KEY;
    if (!siteKey || !ref.current) return;
    let id: string | null = null;
    let cancelled = false;
    loadScript()
      .then((api) => {
        if (cancelled || !ref.current) return;
        id = api.render(ref.current, {
          sitekey: siteKey,
          theme: theme === 'dark' ? 'dark' : 'light',
          action,
          appearance: 'interaction-only',
          callback: (token: string) => onTokenRef.current(token),
          'expired-callback': () => onTokenRef.current(null),
          'error-callback': () => onTokenRef.current(null),
        });
      })
      .catch(() => onTokenRef.current(null));
    return () => {
      cancelled = true;
      if (id && window.turnstile) window.turnstile.remove(id);
    };
  }, [theme, action]);

  return <div ref={ref} className="min-h-0" />;
}
