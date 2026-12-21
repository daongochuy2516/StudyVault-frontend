import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { flushSync } from 'react-dom';
import { ThemeContext, type ThemeContextValue } from './ThemeContext';
import { applyTheme, readThemePref, resolveTheme, writeThemePref, type ThemePref } from './theme';
import { canAnimateTheme, withThemeTransition } from './transition';

const DARK_QUERY = '(prefers-color-scheme: dark)';

function systemPrefersDark(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(DARK_QUERY).matches;
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [pref, setPrefState] = useState<ThemePref>(readThemePref);
  const [systemDark, setSystemDark] = useState(systemPrefersDark);

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return;
    const media = window.matchMedia(DARK_QUERY);
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    media.addEventListener('change', onChange);
    return () => media.removeEventListener('change', onChange);
  }, []);

  const theme = resolveTheme(pref, systemDark);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const setPref = useCallback(
    (next: ThemePref, origin?: Element | null) => {
      writeThemePref(next);
      const nextTheme = resolveTheme(next, systemDark);
      // Màu không đổi (vd. Tối → Theo hệ thống khi hệ thống đang tối) hoặc không chạy hiệu ứng:
      // đổi state bình thường, effect phía trên cập nhật data-theme.
      if (nextTheme === theme || !canAnimateTheme()) {
        setPrefState(next);
        return;
      }
      // Trong view transition, DOM phải đổi xong ngay trong callback để trình duyệt chụp bản mới.
      withThemeTransition(() => {
        flushSync(() => setPrefState(next));
        applyTheme(nextTheme);
      }, origin);
    },
    [systemDark, theme],
  );

  const value = useMemo<ThemeContextValue>(
    () => ({ pref, theme, setPref }),
    [pref, theme, setPref],
  );

  return <ThemeContext value={value}>{children}</ThemeContext>;
}
