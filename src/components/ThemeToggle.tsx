import { Moon, Sun } from 'lucide-react';
import { t } from '../i18n/t';
import { useTheme } from '../theme/ThemeContext';

export function ThemeToggle() {
  const { theme, toggle } = useTheme();
  const Icon = theme === 'dark' ? Sun : Moon;

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={t('theme.toggle')}
      data-tooltip={t('theme.toggle')}
      className="inline-flex size-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-text sm:size-9"
    >
      <Icon className="size-5" aria-hidden="true" />
    </button>
  );
}
