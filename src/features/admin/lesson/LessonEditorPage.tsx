import { ArrowLeft, FileX } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Link, useParams } from 'react-router';
import { ApiError, errorMessage } from '../../../api/errors';
import { useItem } from '../../../api/items';
import { useLesson } from '../../../api/lessons';
import { useSpaceRights } from '../../../api/spaces';
import { ButtonLink, EmptyState, LoadError, PageSkeleton } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { ImportHistoryPanel } from '../quiz/ImportHistoryPanel';
import { LessonEditor } from './LessonEditor';

/** Trang soạn bài học: /admin/spaces/:spaceId/lesson/:itemId (P4-04, 09-ui-ux §2). */
export default function LessonEditorPage() {
  const { spaceId = '', itemId = '' } = useParams();
  const item = useItem(itemId);
  const lesson = useLesson(itemId);
  // Từ 011 biên tập viên vào được /admin/spaces/…: đọc được mục (không gian công khai của người
  // khác) chưa chắc sửa được. Hỏi thẳng can_edit_space; không sửa được = như không tồn tại.
  const rights = useSpaceRights(spaceId);
  // Tăng khi người soạn chọn "Tải bản mới nhất": dựng lại trình soạn từ bản trên server.
  const [session, setSession] = useState(0);
  const { refetch } = lesson;

  // Đọc lại lỗi thì ném lỗi (đừng trả bản cũ trong cache: ghi đè sẽ dùng mốc cũ).
  const refetchLesson = useCallback(async () => {
    const r = await refetch();
    if (r.error) throw r.error;
    return r.data;
  }, [refetch]);
  const reload = useCallback(async () => {
    const r = await refetch();
    if (r.error) throw r.error;
    setSession((n) => n + 1);
  }, [refetch]);

  const backHref = `/admin/spaces/${spaceId}?tab=items`;
  const back = (
    <Link
      to={backHref}
      className="inline-flex h-11 w-fit items-center gap-1 text-sm text-muted hover:text-text sm:h-auto"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      {t('lessonAdmin.back')}
    </Link>
  );

  const notFound = (
    <EmptyState
      icon={<FileX className="size-6" aria-hidden="true" />}
      title={t('lessonAdmin.notFound')}
      body={t('lessonAdmin.notFoundBody')}
      action={
        <ButtonLink to={backHref} variant="secondary">
          {t('lessonAdmin.back')}
        </ButtonLink>
      }
    />
  );

  let body;
  let history = null;
  if (
    item.isPending ||
    (lesson.isPending && lesson.fetchStatus !== 'idle') ||
    (rights.isPending && rights.fetchStatus !== 'idle')
  ) {
    body = <PageSkeleton variant="detail" />;
  } else if (rights.isError && !rights.data) {
    // Như dưới: đọc lại nền lỗi khi đã có quyền thì giữ trình soạn.
    body =
      rights.error instanceof ApiError && rights.error.code === 'not_found' ? (
        notFound
      ) : (
        <LoadError
          message={errorMessage(rights.error)}
          onRetry={() => void rights.refetch()}
          retrying={rights.isFetching}
        />
      );
  } else if (!rights.data?.canEdit) {
    body = notFound;
  } else if ((item.isError && !item.data) || (lesson.isError && !lesson.data)) {
    // Chỉ chặn khi chưa có dữ liệu. Đọc lại nền lỗi (mạng chập chờn) không được gỡ trình soạn
    // đang mở: mất lịch sử hoàn tác và chữ chưa kịp vào bản nháp.
    const err = (item.data ? null : item.error) ?? lesson.error;
    body =
      err instanceof ApiError && err.code === 'not_found' ? (
        notFound
      ) : (
        <LoadError
          message={errorMessage(err)}
          onRetry={() => {
            void item.refetch();
            void lesson.refetch();
          }}
          retrying={item.isFetching || lesson.isFetching}
        />
      );
  } else if (item.data.type !== 'lesson' || item.data.space_id !== spaceId || !lesson.data) {
    body = notFound;
  } else {
    body = (
      <LessonEditor
        key={`${itemId}:${session}`}
        item={item.data}
        lesson={lesson.data}
        spaceId={spaceId}
        latestUpdatedAt={lesson.data.updated_at}
        refetchLesson={refetchLesson}
        onReload={reload}
        focusOnMount={session > 0}
      />
    );
    history = <ImportHistoryPanel itemId={itemId} kind="lesson" onUndone={reload} />;
  }

  return (
    <div className="flex flex-col gap-4">
      {back}
      {body}
      {history}
    </div>
  );
}
