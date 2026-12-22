import { CloudOff } from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, useLocation, useParams } from 'react-router';
import { useSpaceItems } from '../../api/items';
import {
  isUnreachable,
  useOfflineAccess,
  usePurgeOfflineSpaceWhenDenied,
  type OfflineAccess,
} from '../../api/offline';
import { useSpaceAccess, type SpaceAccess } from '../../api/spaces';
import { useRecordView } from '../../api/views';
import { OfflineQuizList } from '../../components/PwaUpdater';
import { LoadError, PageSkeleton } from '../../components/ui';
import { t } from '../../i18n/t';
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
 *
 * Mất mạng (P6-20): space_access không tới được server → dùng kết quả đã lưu cùng quiz đã mở, của
 * cùng danh tính phiên. Bản lưu còn được giữ trong lúc query chạy lại khi có mạng, và GateScreen
 * luôn nằm cùng một chỗ trong cây: có mạng lại không dựng lại trang (trình làm quiz đang mở).
 */
export function SpaceGate({ children }: SpaceGateProps) {
  const { spaceSlug = '' } = useParams();
  // space_access() so khớp lower(btrim(slug)): chuẩn hoá giống vậy để key cache trùng với key mà
  // useUnlockSpace invalidate (theo space.slug).
  const slug = spaceSlug.trim().toLowerCase();
  const query = useSpaceAccess(slug);
  // Online mà không còn quyền xem: xoá quiz đã lưu offline của không gian này (P6-20).
  usePurgeOfflineSpaceWhenDenied(slug, query.data?.reason);

  const unreachable = isUnreachable(query);
  const [fallback, setFallback] = useState<Loaded<OfflineAccess> | null>(null);
  // undefined: chưa đọc xong bản lưu; null: không có.
  const saved = fallback?.key === slug ? fallback.value : undefined;
  const access =
    query.data ?? (saved && (unreachable || query.isPending) ? saved.access : undefined);

  let body: ReactNode;
  if (access) body = <GateScreen access={access}>{children}</GateScreen>;
  else if (unreachable) {
    body =
      saved === undefined ? (
        <PageSkeleton variant="detail" />
      ) : (
        <LoadError message={t('error.network')} onRetry={() => void query.refetch()} />
      );
  } else if (query.isPending) body = <PageSkeleton variant="detail" />;
  else body = <LoadError onRetry={() => void query.refetch()} retrying={query.isFetching} />;

  return (
    <>
      {unreachable && <OfflineAccessLoader slug={slug} onLoad={setFallback} />}
      {body}
    </>
  );
}

interface Loaded<T> {
  key: string;
  value: T | null;
}

/**
 * Đọc space_access đã lưu (IndexedDB) rồi báo lên SpaceGate. Là component con riêng, chỉ gắn khi
 * mất mạng: trang online không chạm tới IndexedDB, và cây của SpaceGate không đổi hình dạng.
 */
function OfflineAccessLoader({
  slug,
  onLoad,
}: {
  slug: string;
  onLoad: (loaded: Loaded<OfflineAccess>) => void;
}) {
  const cached = useOfflineAccess(slug);
  const done = !cached.isPending;
  const value = cached.data ?? null;
  useEffect(() => {
    if (done) onLoad({ key: slug, value });
  }, [done, value, slug, onLoad]);
  return null;
}

/**
 * Trang không gian. Danh sách mục không tới được server (mất mạng) → chỉ liệt kê quiz đã lưu trên
 * máy của danh tính này, thay vì skeleton mãi (SpacePage chờ query đang tạm dừng).
 */
function SpaceHome({ access }: { access: GateAccess }) {
  const items = useSpaceItems(access.space.id);
  // Lượt xem trang không gian (P6-24): một lần mỗi phiên, không tính người sửa được.
  useRecordView(access.space.id, null, access.can_edit !== true);
  if (isUnreachable(items)) {
    return <OfflineSpaceHome access={access} retry={() => void items.refetch()} />;
  }
  return <SpacePage access={access} />;
}

function OfflineSpaceHome({ access, retry }: { access: GateAccess; retry: () => void }) {
  const cached = useOfflineAccess(access.space.slug);
  if (cached.isPending) return <PageSkeleton variant="list" />;
  if (!cached.data || cached.data.items.length === 0) {
    return <LoadError message={t('error.network')} onRetry={retry} />;
  }
  return (
    <article className="space-y-6">
      <header className="space-y-2 rounded-2xl border border-border bg-surface p-5 sm:p-6">
        <h1 className="text-2xl font-semibold break-words sm:text-3xl">{access.space.title}</h1>
        <p className="flex items-start gap-2 text-sm text-muted">
          <CloudOff className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
          <span>{t('pwa.offline.spaceNote')}</span>
        </p>
      </header>
      <OfflineQuizList spaces={[{ access, items: cached.data.items }]} />
    </article>
  );
}

function GateScreen({ access, children }: SpaceGateProps & { access: SpaceAccess }) {
  const { spaceSlug = '' } = useParams();
  const location = useLocation();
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
  return children ? children(gated) : <SpaceHome access={gated} />;
}
