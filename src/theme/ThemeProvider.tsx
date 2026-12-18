import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ThemeContext, type ThemeContextValue } from './ThemeContext';
import { applyTheme, readThemePref, resolveTheme, writeThemePref, type ThemePref } from './theme';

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

  const setPref = useCallback((next: ThemePref) => {
    writeThemePref(next);
    setPrefState(next);
  }, []);

  const toggle = useCallback(() => {
    setPref(theme === 'dark' ? 'light' : 'dark');
  }, [setPref, theme]);

  const value = useMemo<ThemeContextValue>(
    () => ({ pref, theme, setPref, toggle }),
    [pref, theme, setPref, toggle],
  );

  return <ThemeContext value={value}>{children}</ThemeContext>;
}
