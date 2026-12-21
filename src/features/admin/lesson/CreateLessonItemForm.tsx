import { useCreateLessonItem } from '../../../api/lessons';
import { t } from '../../../i18n/t';
import { CreateItemForm } from '../spaces/CreateItemForm';

export interface CreateLessonItemFormProps {
  open: boolean;
  onClose: () => void;
  spaceId: string;
  groupLabels: readonly string[];
}

/** Tạo mục bài học (nháp) rồi mở thẳng trình soạn bài học. Cha đổi `key` mỗi lần mở để form sạch. */
export function CreateLessonItemForm({
  open,
  onClose,
  spaceId,
  groupLabels,
}: CreateLessonItemFormProps) {
  const create = useCreateLessonItem(spaceId);
  return (
    <CreateItemForm
      open={open}
      onClose={onClose}
      groupLabels={groupLabels}
      create={create}
      title={t('lessonAdmin.create.title')}
      hint={t('lessonAdmin.create.hint')}
      submitLabel={t('lessonAdmin.create.submit')}
      doneMessage={t('lessonAdmin.create.done')}
      editorHref={(id) => `/admin/spaces/${spaceId}/lesson/${id}`}
    />
  );
}
