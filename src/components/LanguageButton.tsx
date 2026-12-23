import { Languages } from 'lucide-react';
import { t } from '../i18n/t';
import { useLocale } from '../i18n/useLocale';
import { localeName, otherLocale, useChangeLocale } from './LanguageSwitcher';

/**
 * Nút đổi ngôn ngữ trên header cho khách (chưa có menu tài khoản): hiện mã ngôn ngữ đang dùng, bấm
 * là đổi ngay sang ngôn ngữ kia (chỉ có hai). Tài khoản đổi trong menu avatar.
 */
export function LanguageButton() {
  const locale = useLocale();
  const [changeLocale, languageDialog] = useChangeLocale();
  const next = otherLocale(locale);
  const label = t('language.switchTo', { name: localeName(next) });
  return (
    <>
      {languageDialog}
      <button
        type="button"
        // Đổi ngôn ngữ dựng lại cây con: LanguageProvider trả focus về nút này.
        data-focus-key="language"
        aria-label={label}
        data-tooltip={label}
        onClick={() => changeLocale(next)}
        className="inline-flex h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-text sm:h-9"
      >
        <Languages className="size-5" aria-hidden="true" />
        <span aria-hidden="true">{locale.toUpperCase()}</span>
      </button>
    </>
  );
}
