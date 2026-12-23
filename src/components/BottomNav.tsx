import { ChartNoAxesColumn, House, LogIn, Shield, UserRound, type LucideIcon } from 'lucide-react';
import { Link, NavLink, useLocation } from 'react-router';
import { useAuth } from '../auth/AuthContext';
import { loginHref } from '../features/auth/loginHref';
import { t } from '../i18n/t';

interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  end?: boolean;
  /** Mục "Đăng nhập": coi là đang chọn khi ở /login hoặc /signup (link có ?next= nên NavLink không tự khớp). */
  activePaths?: readonly string[];
}

const activeClass =
  'flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium text-accent';
const idleClass =
  'flex min-h-14 flex-col items-center justify-center gap-0.5 text-xs font-medium text-muted transition-colors hover:text-text';

/** Thanh điều hướng dưới cùng, chỉ dưới 640px (từ 640px trở lên dùng header). */
export function BottomNav() {
  const { status, isAccount, isAdmin, isEditor } = useAuth();
  const location = useLocation();

  const items: NavItem[] = [{ to: '/', label: t('nav.home'), icon: House, end: true }];
  // Tài khoản: tiến độ đồng bộ là lý do chính để đăng nhập trên điện thoại (M5).
  if (isAccount) items.push({ to: '/me', label: t('nav.progress'), icon: ChartNoAxesColumn });
  if (isAdmin) items.push({ to: '/admin', label: t('nav.admin'), icon: Shield });
  // Biên tập viên: khu quản trị mở thẳng danh sách không gian (D-36).
  else if (isEditor)
    items.push({ to: '/admin/spaces', label: t('members.nav.editor'), icon: Shield });
  // Đang đọc phiên: chưa biết là "Tài khoản" hay "Đăng nhập", để trống ô cuối (giữ bố cục) thay vì nháy sai mục.
  const loading = status === 'loading';
  if (!loading) {
    items.push(
      isAccount
        ? { to: '/account', label: t('nav.account'), icon: UserRound }
        : {
            to: loginHref(location.pathname, location.search),
            label: t('nav.login'),
            icon: LogIn,
            activePaths: ['/login', '/signup'],
          },
    );
  }

  return (
    <nav
      aria-label={t('nav.main')}
      data-scrollbar-avoid="bottom"
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden print:hidden"
    >
      <ul className="flex">
        {items.map(({ to, label, icon: Icon, end, activePaths }) => {
          const content = (
            <>
              <Icon className="size-5" aria-hidden="true" />
              <span>{label}</span>
            </>
          );
          // NavLink tự tính aria-current và ghi đè giá trị truyền vào, nên mục có activePaths dùng Link.
          if (activePaths) {
            const active = activePaths.includes(location.pathname.replace(/\/+$/, ''));
            return (
              <li key={label} className="flex-1">
                <Link
                  to={to}
                  aria-current={active ? 'page' : undefined}
                  className={active ? activeClass : idleClass}
                >
                  {content}
                </Link>
              </li>
            );
          }
          return (
            <li key={label} className="flex-1">
              <NavLink
                to={to}
                end={end}
                className={({ isActive }) => (isActive ? activeClass : idleClass)}
              >
                {content}
              </NavLink>
            </li>
          );
        })}
        {loading && <li aria-hidden="true" className="min-h-14 flex-1" />}
      </ul>
    </nav>
  );
}
