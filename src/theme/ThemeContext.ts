import { createContext, useContext } from 'react';
import type { ResolvedTheme, ThemePref } from './theme';

export interface ThemeContextValue {
  pref: ThemePref;
  theme: ResolvedTheme;
  /** Đổi lựa chọn; `origin` là nút vừa bấm (tâm hiệu ứng lan theme mới). */
  setPref: (pref: ThemePref, origin?: Element | null) => void;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme phải nằm trong ThemeProvider');
  return value;
}
