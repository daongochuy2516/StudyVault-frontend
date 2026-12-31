import { Check, Image, Monitor, Moon, Sun, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { useWallpaperDialog } from '../features/wallpaper/useWallpaperDialog';
import type { TranslationKey } from '../i18n/vi';
import { t } from '../i18n/t';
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
  return Array.from(menu?.querySelectorAll<HTMLElement>('[role^="menuitem"]') ?? []);
}

/**
 * Chọn giao diện trên header (L25): Sáng / Tối / Theo hệ thống, và hình nền (D-78), cho cả khách lẫn
 * thành viên.
 * Mẫu APG "menu button" với menuitemradio: Enter / Space / ↓ mở và focus mục đang chọn, ↑ ↓ Home
 * End di chuyển, Esc đóng và trả focus về nút, Tab đóng.
 */
export function ThemeMenu() {
  const { pref, setPref } = useTheme();
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [openWallpaper, wallpaperDialog] = useWallpaperDialog();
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
      <button
        ref={buttonRef}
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
          {themeItems}
          {/* Đang toàn màn hình (đọc bài): hộp thoại gắn ở body không hiện được, hình nền cũng bị che. */}
          {!document.fullscreenElement && (
            <div role="none" className="mt-1.5 border-t border-border pt-1.5">
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                className={itemClass}
                onClick={() => {
                  close(true);
                  openWallpaper();
                }}
              >
                <Image className="size-4 text-muted" aria-hidden="true" />
                {t('wallpaper.menu')}
              </button>
            </div>
          )}
        </div>
      )}
      {wallpaperDialog}
    </div>
  );
}
