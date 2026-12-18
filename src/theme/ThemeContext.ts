import { createContext, useContext } from 'react';
import type { ResolvedTheme, ThemePref } from './theme';

export interface ThemeContextValue {
  pref: ThemePref;
  theme: ResolvedTheme;
  setPref: (pref: ThemePref) => void;
  toggle: () => void;
}

export const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext);
  if (!value) throw new Error('useTheme phải nằm trong ThemeProvider');
  return value;
}
