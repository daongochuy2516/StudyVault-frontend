import { useCallback } from 'react';
import { useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { copyText } from './password';

/** Copy kèm toast: thành công báo "Đã copy", hỏng thì nhắc copy tay (clipboard bị chặn). */
export function useCopy() {
  const notify = useNotify();
  return useCallback(
    async (text: string) => {
      if (await copyText(text)) notify.success(t('people.copied'));
      else notify.error(t('people.copyFailed'));
    },
    [notify],
  );
}
