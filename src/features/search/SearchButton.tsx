import { Search } from 'lucide-react';
import { useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { t } from '../../i18n/t';
import { isSearchShortcut, SEARCH_INPUT_ID } from './shortcut';

/**
 * Nút kính lúp trên header (mở /search) + phím tắt "/". File nhẹ (không import api / trang tìm):
 * nằm trong chunk chính cùng AppLayout, trang /search tải lười.
 */
export function SearchButton() {
  const location = useLocation();
  const navigate = useNavigate();
  const onSearchPage = location.pathname === '/search';

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!isSearchShortcut(e, location.search)) return;
      e.preventDefault();
      const input = document.getElementById(SEARCH_INPUT_ID);
      if (onSearchPage && input instanceof HTMLInputElement) {
        input.focus();
        input.select();
      } else {
        void navigate('/search');
      }
    }
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [location.search, navigate, onSearchPage]);

  return (
    <Link
      to="/search"
      aria-label={t('search.open')}
      data-tooltip={t('search.openShortcut')}
      aria-current={onSearchPage ? 'page' : undefined}
      className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-text aria-[current=page]:text-accent sm:size-9"
    >
      <Search className="size-5" aria-hidden="true" />
    </Link>
  );
}
