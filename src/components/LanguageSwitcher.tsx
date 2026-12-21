import { Languages } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { t } from '../i18n/t';
import {
  LOCALES,
  getLocale,
  getPreferredLocale,
  hasUnsavedChanges,
  setLocale,
  type Locale,
} from '../i18n/locale';
import { useEnLoading, useLocale, usePreferredLocale } from '../i18n/useLocale';
import type { TranslationKey } from '../i18n/vi';
import { ConfirmDialog, useNotify } from './ui';

const NAME_KEY: Record<Locale, TranslationKey> = { vi: 'language.vi', en: 'language.en' };

/** Bấm vào ngôn ngữ này có làm gì không: không khi nó vừa đang hiển thị vừa đã được lưu. */
export function isLocaleSettled(locale: Locale): boolean {
  return getLocale() === locale && getPreferredLocale() === locale;
}

/**
 * Đổi ngôn ngữ (dựng lại cây con). Trang còn thay đổi chưa lưu (chốt `beforeunload` của trang soạn
 * thảo) → hỏi trước bằng hộp thoại trả về ở phần tử thứ hai, nơi gọi phải render nó. Chunk tiếng
 * Anh không tải được (mất mạng) → toast lỗi.
 */
export function useChangeLocale(): [change: (next: Locale) => void, dialog: ReactNode] {
  const notify = useNotify();
  const [confirming, setConfirming] = useState<Locale | null>(null);

  const apply = (next: Locale) => {
    setLocale(next).catch(() => notify.error(t('language.loadFailed')));
  };
  const change = (next: Locale) => {
    if (isLocaleSettled(next)) return;
    if (hasUnsavedChanges()) setConfirming(next);
    else apply(next);
  };

  const dialog = (
    <ConfirmDialog
      open={confirming !== null}
      onClose={() => setConfirming(null)}
      title={t('language.unsaved.title')}
      message={t('language.unsaved.body')}
      confirmLabel={t('language.unsaved.confirm')}
      cancelLabel={t('language.unsaved.stay')}
      danger
      onConfirm={() => {
        if (confirming) apply(confirming);
      }}
    />
  );
  return [change, dialog];
}

/** Nút chọn ngôn ngữ ở chân trang, dùng được cả khi chưa đăng nhập (W15). */
export function LanguageSwitcher() {
  const active = useLocale();
  const preferred = usePreferredLocale();
  const loading = useEnLoading();
  const [change, dialog] = useChangeLocale();

  return (
    <div role="group" aria-label={t('language.label')} className="flex items-center gap-1">
      {dialog}
      <Languages className="size-4 shrink-0 text-muted" aria-hidden="true" />
      {LOCALES.map((locale) => {
        const pressed = active === locale;
        // Đã chọn nhưng chunk đang tải.
        const pending = preferred === locale && !pressed && loading;
        return (
          <button
            key={locale}
            type="button"
            lang={locale}
            aria-pressed={pressed}
            aria-busy={pending || undefined}
            // Cây con dựng lại sau khi đổi: LanguageProvider trả focus về đúng nút này.
            data-focus-key={`language-${locale}`}
            // Không chặn khi đang "pressed": chunk lỗi lúc mở trang thì tiếng Việt hiển thị mà lựa
            // chọn đã lưu vẫn là en, bấm "Tiếng Việt" phải lưu lại vi (useChangeLocale tự bỏ qua
            // khi không có gì để đổi).
            onClick={() => change(locale)}
            className={
              pressed
                ? 'inline-flex h-11 min-w-11 items-center justify-center rounded-lg bg-surface-2 px-3 text-sm font-medium text-text sm:h-9'
                : 'inline-flex h-11 min-w-11 items-center justify-center rounded-lg px-3 text-sm text-muted transition-colors hover:bg-surface-2 hover:text-text sm:h-9'
            }
          >
            {t(NAME_KEY[locale])}
          </button>
        );
      })}
    </div>
  );
}

/** Ngôn ngữ còn lại (chỉ có hai) cho mục "đổi sang …" trong menu tài khoản. */
export function otherLocale(locale: Locale): Locale {
  return locale === 'vi' ? 'en' : 'vi';
}

export function localeName(locale: Locale): string {
  return t(NAME_KEY[locale]);
}
