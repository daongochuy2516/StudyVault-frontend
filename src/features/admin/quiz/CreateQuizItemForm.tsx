import { useCreateQuizItem } from '../../../api/quizItems';
import { t } from '../../../i18n/t';
import { CreateItemForm } from '../spaces/CreateItemForm';

export interface CreateQuizItemFormProps {
  open: boolean;
  onClose: () => void;
  spaceId: string;
  groupLabels: readonly string[];
}

/** Tạo mục quiz (nháp) rồi mở thẳng trang soạn. Cha đổi `key` mỗi lần mở để form sạch. */
export function CreateQuizItemForm({
  open,
  onClose,
  spaceId,
  groupLabels,
}: CreateQuizItemFormProps) {
  const create = useCreateQuizItem(spaceId);
  return (
    <CreateItemForm
      open={open}
      onClose={onClose}
      groupLabels={groupLabels}
      create={create}
      title={t('quizAdmin.create.title')}
      hint={t('quizAdmin.create.hint')}
      submitLabel={t('quizAdmin.create.submit')}
      doneMessage={t('quizAdmin.create.done')}
      editorHref={(id) => `/admin/spaces/${spaceId}/quiz/${id}`}
    />
  );
}
