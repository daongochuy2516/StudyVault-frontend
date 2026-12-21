import { BookOpenCheck, LogIn } from 'lucide-react';
import { lazy, Suspense, useEffect } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { useSiteSettings } from '../api/settings';
import { useAccountIdentity, useAuth } from '../auth/AuthContext';
import { loginHref } from '../features/auth/loginHref';
import { SearchButton } from '../features/search/SearchButton';
import { t } from '../i18n/t';
import { AccountMenu } from './AccountMenu';
import { BottomNav } from './BottomNav';
import { LanguageSwitcher } from './LanguageSwitcher';
import { PwaUpdater } from './PwaUpdater';
import { ThemeMenu } from './ThemeMenu';
import { TooltipLayer } from './ui';

/** Khu tài khoản trên header: tài khoản thật → avatar + menu; còn lại (kể cả phiên ẩn danh mở khoá) → nút Đăng nhập. */
function AccountArea() {
  const auth = useAuth();
  const location = useLocation();

  // Đang đọc phiên: giữ chỗ cùng kích thước để header không nhảy khi nút xuất hiện.
  if (auth.status === 'loading') {
    return <span aria-hidden="true" className="block size-11 sm:size-9" />;
  }
  // key theo đường dẫn: đổi trang (kể cả nút Back) thì menu đang mở tự đóng.
  if (auth.isAccount) return <AccountMenu key={location.pathname} />;
  return (
    <Link
      to={loginHref(location.pathname, location.search)}
      className="inline-flex h-11 items-center gap-2 rounded-lg px-3 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-text sm:h-9"
    >
      <LogIn className="size-4" aria-hidden="true" />
      {t('nav.login')}
    </Link>
  );
}

// Hỏi đưa câu sai của khách lên tài khoản (P5-05): chunk riêng, khách không phải tải.
const GuestMergePrompt = lazy(() =>
  import('../features/progress/GuestMergePrompt').then((m) => ({ default: m.GuestMergePrompt })),
);

function MergePromptSlot() {
  const account = useAccountIdentity();
  if (account === null) return null;
  return (
    <Suspense fallback={null}>
      <GuestMergePrompt />
    </Suspense>
  );
}

/** Tên trang đặt trong /admin/settings; đang tải / trống thì dùng tên mặc định. */
function useSiteName(): string {
  const settings = useSiteSettings().data;
  return settings?.site_name?.trim() || t('app.name');
}

export function AppLayout() {
  const siteName = useSiteName();
  useEffect(() => {
    document.title = siteName;
  }, [siteName]);

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:text-text focus:shadow-lg focus:ring-2 focus:ring-accent"
      >
        {t('nav.skipToContent')}
      </a>
      <header className="sticky top-0 z-40 border-b border-border bg-surface/90 pt-[env(safe-area-inset-top)] backdrop-blur print:hidden">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-3 px-4">
          <Link
            to="/"
            className="flex min-h-11 min-w-0 items-center gap-2 font-semibold text-text sm:min-h-0"
          >
            <BookOpenCheck className="size-6 shrink-0 text-accent" aria-hidden="true" />
            {/* Tên site tới 60 ký tự: cắt "…" để header h-14 không vỡ ở 375px. */}
            <span className="truncate">{siteName}</span>
          </Link>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <SearchButton />
            <ThemeMenu />
            <AccountArea />
          </div>
        </div>
      </header>
      <main
        id="main"
        tabIndex={-1}
        className="mx-auto w-full max-w-6xl flex-1 px-4 pb-8 pt-6 outline-none sm:pt-8 print:max-w-none print:p-0"
      >
        <Outlet />
      </main>
      {/* Chân trang: chọn ngôn ngữ cho cả khách (W15). Dưới 640px chừa chỗ cho BottomNav (56px + vùng an toàn). */}
      <footer className="border-t border-border pb-[calc(3.5rem+env(safe-area-inset-bottom))] sm:pb-0 print:hidden">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-2 text-sm text-muted">
          <span className="min-w-0 truncate">{siteName}</span>
          <LanguageSwitcher />
        </div>
      </footer>
      <BottomNav />
      <TooltipLayer />
      <MergePromptSlot />
      <PwaUpdater />
    </div>
  );
}
