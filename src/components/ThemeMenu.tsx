import { Check, Languages, Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { LOCALES, type Locale } from '../i18n/locale';
import type { TranslationKey } from '../i18n/vi';
import { t } from '../i18n/t';
import { useLocale } from '../i18n/useLocale';
import { localeName, useChangeLocale } from './LanguageSwitcher';
import type { ThemePref } from '../theme/theme';
import { useTheme } from '../theme/ThemeContext';

const OPTIONS: { value: ThemePref; key: TranslationKey; icon: LucideIcon }[] = [
  { value: 'light', key: 'theme.light', icon: Sun },
  { value: 'dark', key: 'theme.dark', icon: Moon },
  { value: 'system', key: 'theme.system', icon: Monitor },
];

const itemClass =
  'flex h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm text-text outline-none transition-colors hover:bg-surface-2 focus-visible:bg-surface-2 sm:h-9';

function menuItems(menu: HTMLElement | null): HTMLElement[] {
  return Array.from(menu?.querySelectorAll<HTMLElement>('[role="menuitemradio"]') ?? []);
}

/**
 * Chọn giao diện trên header (L25): Sáng / Tối / Theo hệ thống, cho cả khách lẫn thành viên.
 * `showLanguage` (khách, chưa có menu tài khoản): thêm nhóm Ngôn ngữ ngay trong menu này, thay cho
 * nút ở chân trang cũ (W15). Tài khoản đổi ngôn ngữ trong menu avatar.
 * Mẫu APG "menu button" với menuitemradio: Enter / Space / ↓ mở và focus mục đang chọn, ↑ ↓ Home
 * End di chuyển, Esc đóng và trả focus về nút, Tab đóng.
 */
export function ThemeMenu({ showLanguage = false }: { showLanguage?: boolean }) {
  const { pref, setPref } = useTheme();
  const locale = useLocale();
  // Hộp hỏi "đổi khi chưa lưu" nằm ngoài popover: popover đã đóng lúc hộp mở.
  const [changeLocale, languageDialog] = useChangeLocale();
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const current = OPTIONS.find((o) => o.value === pref) ?? OPTIONS[2];
  const Icon = current?.icon ?? Monitor;

  useEffect(() => {
    if (!open) return;
    const list = menuItems(menuRef.current);
    (list.find((el) => el.getAttribute('aria-checked') === 'true') ?? list[0])?.focus();

    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open]);

  function close(restoreFocus: boolean) {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  }

  function choose(value: ThemePref) {
    close(true);
    // Hiệu ứng lan theme mới từ nút trên header (menu đã đóng).
    setPref(value, buttonRef.current);
  }

  function chooseLocale(next: Locale) {
    // Focus về nút trước khi đổi: LanguageProvider dựng lại cây rồi trả focus theo data-focus-key.
    close(true);
    changeLocale(next);
  }

  function onButtonKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      setOpen(true);
    }
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const list = menuItems(menuRef.current);
    const index = list.indexOf(document.activeElement as HTMLElement);
    const move = (to: number) => {
      event.preventDefault();
      list[(to + list.length) % list.length]?.focus();
    };
    switch (event.key) {
      case 'ArrowDown':
        return move(index + 1);
      case 'ArrowUp':
        return move(index - 1);
      case 'Home':
        return move(0);
      case 'End':
        return move(list.length - 1);
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        return close(true);
      case 'Tab':
        return setOpen(false);
    }
  }

  const label = t('theme.menu', { current: t(current?.key ?? 'theme.system') });

  const themeItems = OPTIONS.map((o) => {
    const checked = o.value === pref;
    const ItemIcon = o.icon;
    return (
      <button
        key={o.value}
        type="button"
        role="menuitemradio"
        aria-checked={checked}
        tabIndex={-1}
        className={itemClass}
        onClick={() => choose(o.value)}
      >
        <ItemIcon className="size-4 text-muted" aria-hidden="true" />
        <span className="flex-1">{t(o.key)}</span>
        {checked && <Check className="size-4 text-accent" aria-hidden="true" />}
      </button>
    );
  });

  return (
    <div ref={rootRef} className="relative">
      {showLanguage && languageDialog}
      <button
        ref={buttonRef}
        data-focus-key="theme-menu"
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={label}
        data-tooltip={label}
        onClick={() => (open ? close(false) : setOpen(true))}
        onKeyDown={onButtonKeyDown}
        className="inline-flex size-11 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-text sm:size-9"
      >
        <Icon className="size-5" aria-hidden="true" />
      </button>

      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          tabIndex={-1}
          aria-label={t('theme.menuLabel')}
          onKeyDown={onMenuKeyDown}
          className="sv-popover absolute right-0 top-full z-50 mt-2 w-52 rounded-xl border border-border bg-surface p-1.5 shadow-lg"
        >
          {showLanguage ? (
            <>
              <MenuGroup label={t('theme.heading')}>{themeItems}</MenuGroup>
              <MenuGroup label={t('language.label')} divided>
                {LOCALES.map((l) => {
                  const checked = l === locale;
                  return (
                    <button
                      key={l}
                      type="button"
                      role="menuitemradio"
                      aria-checked={checked}
                      tabIndex={-1}
                      lang={l}
                      className={itemClass}
                      onClick={() => chooseLocale(l)}
                    >
                      <Languages className="size-4 text-muted" aria-hidden="true" />
                      <span className="flex-1">{localeName(l)}</span>
                      {checked && <Check className="size-4 text-accent" aria-hidden="true" />}
                    </button>
                  );
                })}
              </MenuGroup>
            </>
          ) : (
            themeItems
          )}
        </div>
      )}
    </div>
  );
}

/** Nhóm mục có tiêu đề nhỏ (chỉ khi menu có cả Giao diện lẫn Ngôn ngữ). */
function MenuGroup({
  label,
  divided = false,
  children,
}: {
  label: string;
  divided?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={divided ? 'mt-1.5 border-t border-border pt-1.5' : undefined}
    >
      <p aria-hidden="true" className="px-3 pb-1 pt-1 text-xs text-muted">
        {label}
      </p>
      {children}
    </div>
  );
}
