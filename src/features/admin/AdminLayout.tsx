import { NavLink, Outlet } from 'react-router';
import { useAuth } from '../../auth/AuthContext';
import { ScrollArea, cx } from '../../components/ui';
import { t } from '../../i18n/t';
import { ADMIN_NAV, visibleNav } from './nav';

export default function AdminLayout() {
  const { isAdmin, isEditor } = useAuth();
  const tabs = visibleNav(ADMIN_NAV, { isAdmin, isEditor });
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h1 className="text-xl font-semibold text-text sm:text-2xl">{t('admin.title')}</h1>
        {/* Cuộn ngang trên điện thoại thay vì xuống dòng: giữ thanh tab một hàng, dễ quét mắt.
            -mx-4 px-4 cho tab tràn sát mép màn hình khi cuộn. */}
        <ScrollArea
          as="nav"
          axis="x"
          aria-label={t('admin.nav.label')}
          rootClassName="-mx-4"
          className="overflow-x-auto px-4"
        >
          <ul className="flex min-w-max gap-1 border-b border-border">
            {tabs.map((tab) => (
              <li key={tab.id}>
                <NavLink
                  to={tab.to}
                  end={tab.end}
                  className={({ isActive }) =>
                    cx(
                      '-mb-px inline-flex h-11 items-center gap-2 whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors sm:h-10',
                      isActive
                        ? 'border-accent text-text'
                        : 'border-transparent text-muted hover:text-text',
                    )
                  }
                >
                  <tab.icon className="size-4" aria-hidden="true" />
                  {t(tab.labelKey)}
                </NavLink>
              </li>
            ))}
          </ul>
        </ScrollArea>
      </div>
      <Outlet />
    </div>
  );
}
