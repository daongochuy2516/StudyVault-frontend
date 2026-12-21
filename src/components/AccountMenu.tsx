import { useMutation } from '@tanstack/react-query';
import { ChartNoAxesColumn, CircleHelp, Languages, LogOut, Shield, UserRound } from 'lucide-react';
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { signOut } from '../api/auth';
import { errorMessage } from '../api/errors';
import { useAuth } from '../auth/AuthContext';
import { t } from '../i18n/t';
import { useLocale } from '../i18n/useLocale';
import { localeName, otherLocale, useChangeLocale } from './LanguageSwitcher';
import { useNotify } from './ui';

const itemClass =
  'flex h-11 w-full items-center gap-3 rounded-lg px-3 text-left text-sm text-text outline-none transition-colors hover:bg-surface-2 focus-visible:bg-surface-2 sm:h-9';

function menuItems(menu: HTMLElement | null): HTMLElement[] {
  return Array.from(menu?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []);
}

/** Chữ cái đầu cho avatar: tên hiển thị trước, không có thì email. */
function initialOf(name: string | null | undefined, email: string | null | undefined): string {
  const source = (name ?? '').trim() || (email ?? '').trim();
  const first = Array.from(source)[0];
  return first ? first.toLocaleUpperCase('vi-VN') : '?';
}

/**
 * Menu tài khoản theo mẫu APG "menu button": Enter / Space / ↓ mở và focus mục đầu, ↑ mở và focus
 * mục cuối; trong menu ↑ ↓ Home End di chuyển, Esc đóng và trả focus về nút, Tab đóng.
 */
export function AccountMenu() {
  const { profile, user, isAdmin, isEditor } = useAuth();
  const notify = useNotify();
  const navigate = useNavigate();
  const menuId = useId();
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  // Mục cần focus khi menu vừa mở: 'first' hoặc 'last' (mở bằng ↑).
  const [focusOnOpen, setFocusOnOpen] = useState<'first' | 'last'>('first');
  const logout = useMutation({ mutationFn: signOut });
  const locale = useLocale();
  const [changeLocale, languageDialog] = useChangeLocale();
  const nextLocale = otherLocale(locale);

  useEffect(() => {
    if (!open) return;
    const list = menuItems(menuRef.current);
    (focusOnOpen === 'last' ? list[list.length - 1] : list[0])?.focus();

    // Bấm ra ngoài thì đóng. Dùng pointerdown để đóng trước khi phần tử khác nhận click.
    function onPointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [open, focusOnOpen]);

  function openWith(target: 'first' | 'last') {
    setFocusOnOpen(target);
    setOpen(true);
  }

  function close(restoreFocus: boolean) {
    setOpen(false);
    if (restoreFocus) buttonRef.current?.focus();
  }

  function onButtonKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'ArrowDown' || event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      openWith('first');
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      openWith('last');
    }
  }

  function onMenuKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const list = menuItems(menuRef.current);
    const current = list.indexOf(document.activeElement as HTMLElement);
    const move = (index: number) => {
      event.preventDefault();
      list[(index + list.length) % list.length]?.focus();
    };
    switch (event.key) {
      case 'ArrowDown':
        return move(current + 1);
      case 'ArrowUp':
        return move(current - 1);
      case 'Home':
        return move(0);
      case 'End':
        return move(list.length - 1);
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        return close(true);
      case 'Tab':
        // Để Tab đi tiếp tự nhiên, chỉ đóng menu.
        return setOpen(false);
    }
  }

  async function onSignOut() {
    close(true);
    try {
      await logout.mutateAsync();
      // replace: đang ở trang cần tài khoản thì guard đã đẩy sang /login?next=…, ghi đè mục đó.
      void navigate('/', { replace: true });
      notify.success(t('account.signedOut'));
    } catch (e) {
      notify.error(errorMessage(e));
    }
  }

  const name = profile?.display_name ?? '';
  const email = profile?.email ?? user?.email ?? '';

  return (
    <div ref={rootRef} className="relative">
      {languageDialog}
      <button
        ref={buttonRef}
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        aria-label={t('menu.open')}
        data-tooltip={t('menu.open')}
        // Đổi ngôn ngữ từ menu dựng lại cây con: LanguageProvider trả focus về nút này.
        data-focus-key="account-menu"
        onClick={() => (open ? close(false) : openWith('first'))}
        onKeyDown={onButtonKeyDown}
        className="inline-flex size-11 items-center justify-center rounded-full transition-colors hover:bg-surface-2 sm:size-9"
      >
        <span
          aria-hidden="true"
          className="flex size-8 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-fg"
        >
          {initialOf(name, email)}
        </span>
      </button>

      {open && (
        <div
          ref={menuRef}
          id={menuId}
          role="menu"
          tabIndex={-1}
          aria-label={t('menu.label')}
          onKeyDown={onMenuKeyDown}
          className="sv-popover absolute right-0 top-full z-50 mt-2 w-64 rounded-xl border border-border bg-surface p-1.5 shadow-lg"
        >
          <div className="border-b border-border px-3 pb-2 pt-1.5" role="none">
            <p className="truncate text-sm font-medium text-text">{name}</p>
            <p className="truncate text-xs text-muted">{email}</p>
          </div>
          <div className="pt-1.5" role="none">
            <MenuLink
              to="/account"
              icon={<UserRound className="size-4" aria-hidden="true" />}
              onSelect={() => close(false)}
            >
              {t('menu.account')}
            </MenuLink>
            <MenuLink
              to="/me"
              icon={<ChartNoAxesColumn className="size-4" aria-hidden="true" />}
              onSelect={() => close(false)}
            >
              {t('progress.nav')}
            </MenuLink>
            {(isAdmin || isEditor) && (
              // Biên tập viên vào thẳng danh sách không gian (trang Tổng quan chỉ admin, D-36).
              <MenuLink
                to={isAdmin ? '/admin' : '/admin/spaces'}
                icon={<Shield className="size-4" aria-hidden="true" />}
                onSelect={() => close(false)}
              >
                {t(isAdmin ? 'menu.admin' : 'members.nav.editor')}
              </MenuLink>
            )}
            <MenuLink
              to="/help"
              icon={<CircleHelp className="size-4" aria-hidden="true" />}
              onSelect={() => close(false)}
            >
              {t('menu.help')}
            </MenuLink>
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              className={itemClass}
              aria-label={t('language.switchTo', { name: localeName(nextLocale) })}
              onClick={() => {
                close(true);
                changeLocale(nextLocale);
              }}
            >
              <Languages className="size-4 text-muted" aria-hidden="true" />
              <span lang={nextLocale}>{localeName(nextLocale)}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              tabIndex={-1}
              className={itemClass}
              onClick={() => void onSignOut()}
            >
              <LogOut className="size-4 text-muted" aria-hidden="true" />
              {t('menu.signOut')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function MenuLink({
  to,
  icon,
  onSelect,
  children,
}: {
  to: string;
  icon: ReactNode;
  onSelect: () => void;
  children: ReactNode;
}) {
  return (
    <Link to={to} role="menuitem" tabIndex={-1} className={itemClass} onClick={onSelect}>
      <span className="text-muted">{icon}</span>
      {children}
    </Link>
  );
}
