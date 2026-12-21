import { FileQuestion, FileX } from 'lucide-react';
import { errorMessage } from '../../api/errors';
import { ITEM_FILE_LIMITS, useContentText, useItemFile } from '../../api/itemFiles';
import { HtmlFrame } from '../../components/html/HtmlFrame';
import { EmptyState, LoadError, PageSkeleton } from '../../components/ui';
import { t } from '../../i18n/t';

export interface HtmlItemViewProps {
  itemId: string;
  title: string;
}

/**
 * Mục HTML (P4-16): tải nội dung qua signed URL (phiên hiện tại) rồi đưa vào HtmlFrame (iframe
 * sandbox, không allow-same-origin). File > 10 MB không tải (DB đã chặn khi gắn, đây chỉ là lớp
 * phòng thủ thứ hai).
 */
export default function HtmlItemView({ itemId, title }: HtmlItemViewProps) {
  const file = useItemFile(itemId);
  const tooLarge = (file.data?.size_bytes ?? 0) > ITEM_FILE_LIMITS.html.maxBytes;
  const text = useContentText(file.data?.storage_path, { enabled: !tooLarge });

  if (file.isPending || (file.data && !tooLarge && text.isPending)) {
    return <PageSkeleton variant="detail" />;
  }
  // Chỉ chặn khi chưa có dữ liệu: đọc lại nền lỗi giữ nguyên trang đang xem.
  const fileFailed = file.isError && file.data === undefined;
  const textFailed = text.isError && text.data === undefined;
  if (fileFailed || textFailed) {
    return (
      <LoadError
        message={errorMessage(fileFailed ? file.error : text.error)}
        onRetry={() => void (fileFailed ? file.refetch() : text.refetch())}
        retrying={file.isFetching || text.isFetching}
      />
    );
  }
  if (!file.data) {
    return (
      <EmptyState
        icon={<FileQuestion className="size-6" aria-hidden="true" />}
        title={t('fileView.missing')}
        body={t('fileView.missingBody')}
      />
    );
  }
  if (tooLarge) {
    return <LoadError message={t('reader.html.tooLarge')} />;
  }
  if (text.data == null) {
    return (
      <EmptyState
        icon={<FileX className="size-6" aria-hidden="true" />}
        title={t('fileView.noAccess')}
        body={t('fileView.noAccessBody')}
      />
    );
  }
  return <HtmlFrame html={text.data} title={title} />;
}
