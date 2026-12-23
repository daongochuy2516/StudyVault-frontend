import { BookOpenCheck, ChevronRight, Menu, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useLayoutEffect, useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { AccountMenu } from '../../components/AccountMenu';
import { ThemeMenu } from '../../components/ThemeMenu';
import {
  IconButton,
  Modal,
  PageScrollbar,
  ScrollArea,
  cx,
  useMediaQuery,
} from '../../components/ui';
import { useSiteName } from '../../components/useSiteName';
import { t } from '../../i18n/t';
import { SearchButton } from '../search/SearchButton';
import { ADMIN_NAV, NAV_GROUPS, currentEntry, visibleNav, type AdminNavEntry } from './nav';
import { OpsNav } from './OpsNav';
import { readNavMode, writeNavMode, type NavMode } from './opsPrefs';

/**
 * Khung khu quản trị kiểu bảng vận hành (D-62): menu trái chia nhóm, thanh trên có breadcrumb, nội
 * dung rộng hết màn hình. AppLayout không vẽ header ở đây. Dưới 1024px menu trái ẩn, mở bằng nút
 * trên thanh trên. `data-shell="ops"` trên <html> đổi token (bo góc, chiều cao ô, nền) cho cả các
 * hộp thoại / danh sách gắn vào body.
 */
export default function AdminLayout() {
  const { isAdmin, isEditor } = useAuth();
  const { pathname } = useLocation();
  const siteName = useSiteName();
  const wide = useMediaQuery('(min-width: 80rem)', true);
  const [mode, setMode] = useState<NavMode>(readNavMode);
  const [menuOpen, setMenuOpen] = useState(false);

  const entries = visibleNav(ADMIN_NAV, { isAdmin, isEditor });
  const current = currentEntry(entries, pathname);
  // Dưới 1280px luôn thu gọn: trình soạn quiz ba cột cần đủ bề ngang.
  const rail = !wide || mode === 'rail';

  useLayoutEffect(() => {
    const root = document.documentElement;
    root.dataset.shell = 'ops';
    return () => {
      delete root.dataset.shell;
    };
  }, []);

  const toggleRail = () => {
    const next: NavMode = rail ? 'open' : 'rail';
    setMode(next);
    writeNavMode(next);
  };

  return (
    <>
      <div
        className={cx(
          'fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-border bg-surface lg:flex print:hidden',
          rail ? 'w-14' : 'w-56',
        )}
      >
        <Link
          to="/"
          aria-label={rail ? siteName : undefined}
          data-tooltip={rail ? siteName : undefined}
          className={cx(
            'box-content flex h-12 shrink-0 items-center gap-2 border-b border-border text-sm font-semibold text-text transition-colors hover:bg-surface-2',
            rail ? 'justify-center' : 'px-4',
          )}
        >
          <BookOpenCheck className="size-5 shrink-0 text-accent" aria-hidden="true" />
          {!rail && <span className="truncate">{siteName}</span>}
        </Link>
        <ScrollArea
          as="nav"
          aria-label={t('admin.nav.label')}
          rootClassName="flex min-h-0 flex-1 flex-col"
          className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        >
          <OpsNav entries={entries} current={current} rail={rail} />
        </ScrollArea>
      </div>

      <div
        className={cx('flex min-w-0 flex-1 flex-col print:pl-0', rail ? 'lg:pl-14' : 'lg:pl-56')}
      >
        <header
          data-scrollbar-avoid="top"
          className="sticky top-0 z-30 border-b border-border bg-surface pt-[env(safe-area-inset-top)] print:hidden"
        >
          <div className="flex h-12 items-center gap-1 px-2 lg:px-3">
            <IconButton
              className="lg:hidden"
              label={t('admin.shell.openMenu')}
              icon={<Menu className="size-5" aria-hidden="true" />}
              onClick={() => setMenuOpen(true)}
            />
            <span className="hidden xl:inline-flex">
              <IconButton
                size="sm"
                label={t(rail ? 'admin.shell.expand' : 'admin.shell.collapse')}
                icon={
                  rail ? (
                    <PanelLeftOpen className="size-4" aria-hidden="true" />
                  ) : (
                    <PanelLeftClose className="size-4" aria-hidden="true" />
                  )
                }
                onClick={toggleRail}
              />
            </span>
            <Breadcrumb entry={current} pathname={pathname} />
            <div className="ml-auto flex shrink-0 items-center gap-1">
              <SearchButton />
              <ThemeMenu />
              <AccountMenu key={pathname} />
            </div>
          </div>
        </header>
        <main
          id="main"
          tabIndex={-1}
          // Đáy trang chừa chỗ cho BottomNav (dưới 640px) và cho toast ở góc phải (từ 640px), để cuộn
          // hết trang thì nút cuối trang không bị che.
          className="flex w-full flex-1 flex-col gap-4 p-4 pb-[calc(5.5rem+env(safe-area-inset-bottom))] outline-none sm:pb-24 print:p-0"
        >
          {/* Thanh trên đã cho biết đang ở đâu; h1 giữ cho trình đọc màn hình, tiêu đề trang là h2. */}
          <h1 className="sr-only">{t('admin.title')}</h1>
          <Outlet />
        </main>
      </div>

      <Modal open={menuOpen} onClose={() => setMenuOpen(false)} title={t('admin.title')} size="sm">
        <nav aria-label={t('admin.nav.label')} className="-mx-3">
          <OpsNav entries={entries} current={current} onNavigate={() => setMenuOpen(false)} />
        </nav>
      </Modal>
      <PageScrollbar />
    </>
  );
}

/** "Nhóm › Mục". Ở trang con (sửa không gian, soạn quiz…) mục là link quay về danh sách. */
function Breadcrumb({ entry, pathname }: { entry: AdminNavEntry | undefined; pathname: string }) {
  if (!entry) return null;
  const group = NAV_GROUPS.find((g) => g.id === entry.group);
  const exact = pathname.replace(/\/+$/, '') === entry.to;
  return (
    <nav aria-label={t('admin.shell.breadcrumb')} className="min-w-0 px-1 text-sm">
      <ol className="flex min-w-0 items-center gap-1.5">
        {group && (
          <li className="hidden shrink-0 items-center gap-1.5 text-muted sm:flex">
            {t(group.labelKey)}
            <ChevronRight className="size-3.5" aria-hidden="true" />
          </li>
        )}
        <li className="min-w-0 truncate font-medium text-text">
          {exact ? (
            <span aria-current="page">{t(entry.labelKey)}</span>
          ) : (
            <Link to={entry.to} className="hover:text-accent hover:underline">
              {t(entry.labelKey)}
            </Link>
          )}
        </li>
      </ol>
    </nav>
  );
}
