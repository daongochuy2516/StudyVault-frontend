import { CircleAlert, Home, RefreshCw, RotateCw } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useRouteError } from 'react-router';
import { Button, buttonClasses } from '../../components/ui';
import { t } from '../../i18n/t';
import { hardReload, isChunkLoadError, reloadForChunkError } from '../../lib/offline/chunkReload';

/**
 * errorElement của router: thay trang lỗi mặc định của React Router. Lỗi tải chunk (tab mở bản cũ
 * sau deploy) thì tự tải lại một lần; nếu vẫn tới đây, nút "Tải lại" gỡ service worker rồi tải lại.
 */
export function RouteErrorPage() {
  const error = useRouteError();
  const chunk = isChunkLoadError(error);
  const [reloading, setReloading] = useState(false);

  useEffect(() => {
    // Không đặt state: trang sắp tải lại, nút vẫn bấm được nếu lần tải lại bị chặn (60 giây).
    if (chunk) reloadForChunkError(error);
  }, [chunk, error]);

  const Icon = chunk ? RefreshCw : CircleAlert;
  return (
    <section role="alert" className="mx-auto max-w-md space-y-4 px-4 py-12 text-center">
      <Icon
        className={chunk ? 'mx-auto size-10 text-accent' : 'mx-auto size-10 text-danger'}
        aria-hidden="true"
      />
      <h1 className="text-xl font-semibold">
        {chunk ? t('routeError.updateTitle') : t('routeError.title')}
      </h1>
      <p className="text-muted">{chunk ? t('routeError.updateBody') : t('routeError.body')}</p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button
          loading={reloading}
          icon={<RotateCw className="size-4" aria-hidden="true" />}
          onClick={() => {
            setReloading(true);
            void hardReload();
          }}
        >
          {t('routeError.reload')}
        </Button>
        <Link to="/" reloadDocument className={buttonClasses('secondary')}>
          <Home className="size-4" aria-hidden="true" />
          {t('notFound.back')}
        </Link>
      </div>
    </section>
  );
}
