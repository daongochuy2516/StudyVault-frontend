import type { ReactNode } from 'react';
import { Navigate, useLocation, useParams } from 'react-router';
import { useSpaceAccess } from '../../api/spaces';
import { LoadError, PageSkeleton } from '../../components/ui';
import { NotFoundPage } from '../errors/NotFoundPage';
import { LockScreen } from './LockScreen';
import { SpacePage } from './SpacePage';
import type { GateAccess } from './types';

export interface SpaceGateProps {
  /** Nội dung khi được xem (trang mục); bỏ trống thì hiện trang không gian. */
  children?: (access: GateAccess) => ReactNode;
}

/** Đổi đoạn slug không gian trong đường dẫn hiện tại sang slug chuẩn, giữ phần mục phía sau. */
function canonicalPath(pathname: string, slug: string): string {
  const parts = pathname.split('/');
  // ['', 's', '<slug>', ...phần còn lại]
  return ['', 's', encodeURIComponent(slug), ...parts.slice(3)].join('/');
}

/**
 * Cửa vào mọi trang dưới /s/:spaceSlug (P1-21). Quyền quyết định ở Postgres (space_access);
 * ở đây chỉ chọn màn hình: 404 (gồm cả private), trang khoá, hoặc nội dung.
 */
export function SpaceGate({ children }: SpaceGateProps) {
  const { spaceSlug = '' } = useParams();
  const location = useLocation();
  // space_access() so khớp lower(btrim(slug)): chuẩn hoá giống vậy để key cache trùng với key mà
  // useUnlockSpace invalidate (theo space.slug).
  const query = useSpaceAccess(spaceSlug.trim().toLowerCase());

  if (query.isPending) return <PageSkeleton variant="detail" />;
  if (query.isError) {
    return <LoadError onRetry={() => void query.refetch()} retrying={query.isFetching} />;
  }

  const access = query.data;
  if (access.reason === 'not_found' || !access.space) return <NotFoundPage />;
  // /s/Triet-Hoc → /s/triet-hoc: một URL cho một không gian (link "gần đây", đăng nhập quay lại…).
  if (access.space.slug !== spaceSlug) {
    return (
      <Navigate
        replace
        to={{
          pathname: canonicalPath(location.pathname, access.space.slug),
          search: location.search,
          hash: location.hash,
        }}
      />
    );
  }
  const gated: GateAccess = { ...access, space: access.space };
  if (access.reason !== 'ok') return <LockScreen access={gated} />;
  return children ? children(gated) : <SpacePage access={gated} />;
}
