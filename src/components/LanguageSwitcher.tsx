import { useState, type ReactNode } from 'react';
import { t } from '../i18n/t';
import {
  getLocale,
  getPreferredLocale,
  hasUnsavedChanges,
  setLocale,
  type Locale,
} from '../i18n/locale';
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

/** Ngôn ngữ còn lại (chỉ có hai) cho mục "đổi sang …" trong menu tài khoản. */
export function otherLocale(locale: Locale): Locale {
  return locale === 'vi' ? 'en' : 'vi';
}

export function localeName(locale: Locale): string {
  return t(NAME_KEY[locale]);
}
