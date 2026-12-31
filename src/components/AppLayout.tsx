import { BookOpenCheck, LogIn } from 'lucide-react';
import { lazy, Suspense, useEffect } from 'react';
import { Link, Outlet, useLocation, useMatch } from 'react-router';
import { useAccountIdentity, useAuth } from '../auth/AuthContext';
import { loginHref } from '../features/auth/loginHref';
import { SearchButton } from '../features/search/SearchButton';
import { WallpaperLayer } from '../features/wallpaper/WallpaperLayer';
import { t } from '../i18n/t';
import { AccountMenu } from './AccountMenu';
import { useIsBareShell } from './bareShell';
import { BottomNav } from './BottomNav';
import { LanguageButton } from './LanguageButton';
import { PwaUpdater } from './PwaUpdater';
import { ThemeMenu } from './ThemeMenu';
import { PageScrollbar, TooltipLayer } from './ui';
import { useSiteName } from './useSiteName';

/** Khu tài khoản trên header: tài khoản thật → avatar + menu; còn lại (kể cả phiên ẩn danh mở khoá) → nút đổi ngôn ngữ và nút Đăng nhập. */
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
    <>
      <LanguageButton />
      <Link
        to={loginHref(location.pathname, location.search)}
        className="inline-flex h-11 min-w-11 items-center justify-center gap-2 rounded-lg px-3 text-sm font-medium text-muted transition-colors hover:bg-surface-2 hover:text-text sm:h-9"
      >
        <LogIn className="size-5 sm:size-4" aria-hidden="true" />
        {/* Dưới 640px chỉ còn icon, nhường chỗ cho tên site: BottomNav đã có mục Đăng nhập có chữ. */}
        <span className="max-sm:sr-only">{t('nav.login')}</span>
      </Link>
    </>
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

/**
 * Khu quản trị có khung riêng (AdminLayout: menu trái, thanh trên, <main>, thanh cuộn; D-62). Người
 * không có quyền vào /admin gặp trang 404 trong khung thường.
 */
function useOpsShell(): boolean {
  const { isAdmin, isEditor } = useAuth();
  const inAdmin = useMatch('/admin/*') !== null;
  return inAdmin && (isAdmin || isEditor);
}

export function AppLayout() {
  const siteName = useSiteName();
  const ops = useOpsShell();
  const bare = useIsBareShell();
  useEffect(() => {
    document.title = siteName;
  }, [siteName]);

  return (
    <div className="flex min-h-dvh flex-col">
      <WallpaperLayer />
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-2 focus:text-text focus:shadow-lg focus:ring-2 focus:ring-accent"
      >
        {t('nav.skipToContent')}
      </a>
      {ops ? (
        <Outlet />
      ) : (
        <>
          {!bare && (
            <header
              data-scrollbar-avoid="top"
              className="sticky top-0 z-40 border-b border-border bg-surface/90 pt-[env(safe-area-inset-top)] backdrop-blur print:hidden"
            >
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
          )}
          <main
            id="main"
            tabIndex={-1}
            // Dưới 640px chừa chỗ cho BottomNav cố định (56px + vùng an toàn) ngoài 32px đệm thường.
            className={
              bare
                ? 'flex h-dvh flex-col bg-surface pt-[env(safe-area-inset-top)] pr-[env(safe-area-inset-right)] pb-[env(safe-area-inset-bottom)] pl-[env(safe-area-inset-left)] outline-none'
                : 'mx-auto w-full max-w-6xl flex-1 px-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] pt-6 outline-none sm:pb-8 sm:pt-8 print:max-w-none print:p-0'
            }
          >
            <Outlet />
          </main>
          {!bare && <PageScrollbar />}
        </>
      )}
      {!bare && <BottomNav />}
      <TooltipLayer />
      <MergePromptSlot />
      <PwaUpdater />
    </div>
  );
}
