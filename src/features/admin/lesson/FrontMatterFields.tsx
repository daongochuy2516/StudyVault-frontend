import { SVLF_LIMITS, type SvlfLayout } from '../../../formats/svlf';
import { Radio, RadioGroup, TextArea, TextField } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { TagInput } from '../quiz/TagInput';
import type { FieldErrors, LessonFields } from './lessonDraft';

export interface FrontMatterFieldsProps {
  fields: LessonFields;
  onChange: (patch: Partial<LessonFields>) => void;
  errors: FieldErrors;
  /** Hiện lỗi (sau lần bấm Lưu đầu tiên, như trình soạn câu D-29). */
  showErrors: boolean;
  /** Khoá mọi ô (vd. đang hỏi khôi phục bản nháp). */
  disabled?: boolean;
}

/** Front matter SVLF dạng ô nhập: tiêu đề, mô tả, thẻ, kiểu trình bày (ghi qua save_lesson). */
export function FrontMatterFields({
  fields,
  onChange,
  errors,
  showErrors,
  disabled = false,
}: FrontMatterFieldsProps) {
  const err = (key: keyof FieldErrors) => {
    const k = errors[key];
    return showErrors && k ? t(k) : null;
  };
  return (
    <fieldset disabled={disabled} className="grid min-w-0 gap-4 lg:grid-cols-2">
      <div className="flex flex-col gap-4">
        <TextField
          label={t('lessonAdmin.field.title')}
          value={fields.title}
          maxLength={SVLF_LIMITS.title}
          required
          error={err('title')}
          onChange={(e) => onChange({ title: e.target.value })}
        />
        <TagInput
          label={t('lessonAdmin.field.tags')}
          hint={t('lessonAdmin.tagsHint')}
          value={fields.tags}
          onChange={(tags) => onChange({ tags })}
          error={err('tags')}
        />
      </div>
      <div className="flex flex-col gap-4">
        <TextArea
          label={t('lessonAdmin.field.summary')}
          hint={t('lessonAdmin.summaryHint')}
          value={fields.summary}
          rows={3}
          maxLength={SVLF_LIMITS.summary}
          error={err('summary')}
          onChange={(e) => onChange({ summary: e.target.value })}
        />
        <RadioGroup<SvlfLayout>
          label={t('lessonAdmin.field.layout')}
          value={fields.layout}
          onChange={(layout) => onChange({ layout })}
          variant="card"
          orientation="horizontal"
          className="grid gap-2 sm:grid-cols-2"
        >
          <Radio
            value="flow"
            label={t('lessonAdmin.layout.flow')}
            description={t('lessonAdmin.layout.flowHint')}
          />
          <Radio
            value="paged"
            label={t('lessonAdmin.layout.paged')}
            description={t('lessonAdmin.layout.pagedHint')}
          />
        </RadioGroup>
      </div>
    </fieldset>
  );
}
