import { useSiteSettings } from '../api/settings';
import { t } from '../i18n/t';

/** Tên trang đặt trong /admin/settings; đang tải / trống thì dùng tên mặc định. */
export function useSiteName(): string {
  const settings = useSiteSettings().data;
  return settings?.site_name?.trim() || t('app.name');
}
