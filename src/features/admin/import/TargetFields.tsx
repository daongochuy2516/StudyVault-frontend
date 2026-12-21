import { useAdminSpaces } from '../../../api/spaces';
import { useSpaceItems } from '../../../api/items';
import { Field, Radio, RadioGroup, Select, Spinner, TextField } from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import { slugify } from '../../../lib/text';
import { ITEM_SLUG_MAX, ITEM_TITLE_MAX, slugErrorKey, validateItemSlug } from '../spaces/spaceMeta';
import type { TargetKind, WizardTarget } from './draft';

/** Loại mục đích: quiz (SVQF) hay bài học (SVLF, P4-21). */
export type TargetItemType = 'quiz' | 'lesson';

const LABELS: Record<
  TargetItemType,
  Record<
    'existing' | 'existingHint' | 'new' | 'newHint' | 'item' | 'pick' | 'none' | 'need',
    TranslationKey
  >
> = {
  quiz: {
    existing: 'import.target.existing',
    existingHint: 'import.target.existingHint',
    new: 'import.target.new',
    newHint: 'import.target.newHint',
    item: 'import.target.quiz',
    pick: 'import.target.pickQuiz',
    none: 'import.target.noQuiz',
    need: 'import.target.needQuiz',
  },
  lesson: {
    existing: 'importLesson.target.existing',
    existingHint: 'importLesson.target.existingHint',
    new: 'importLesson.target.new',
    newHint: 'importLesson.target.newHint',
    item: 'importLesson.target.lesson',
    pick: 'importLesson.target.pick',
    none: 'importLesson.target.none',
    need: 'importLesson.target.need',
  },
};

export interface TargetFieldsProps {
  target: WizardTarget;
  onChange: (patch: Partial<WizardTarget>) => void;
  /** Hiện lỗi của ô (sau khi bấm Lưu). */
  showErrors?: boolean;
  /** Đường dẫn vừa bị server từ chối vì trùng. */
  slugTaken?: string | null;
  disabled?: boolean;
  /** Mặc định 'quiz'. */
  itemType?: TargetItemType;
}

/** Lỗi của đích đang chọn (khoá i18n), null = đủ để lưu. */
export function targetError(
  target: WizardTarget,
  itemType: TargetItemType = 'quiz',
): string | null {
  if (!target.spaceId) return t('import.target.needSpace');
  if (target.kind === 'existing') return target.itemId ? null : t(LABELS[itemType].need);
  if (!target.title.trim()) return t('admin.form.titleRequired');
  const slug = validateItemSlug(target.slug);
  return slug ? t(slugErrorKey(slug)) : null;
}

/** Chọn quiz đích: quiz có sẵn, hoặc tạo mục quiz mới trong một không gian (P3-18). */
export function TargetFields({
  target,
  onChange,
  showErrors = false,
  slugTaken = null,
  disabled = false,
  itemType = 'quiz',
}: TargetFieldsProps) {
  const L = LABELS[itemType];
  const spaces = useAdminSpaces();
  const items = useSpaceItems(target.spaceId ?? undefined);
  const quizzes = (items.data ?? []).filter((i) => i.type === itemType);

  const spaceOptions = (spaces.data ?? []).map((s) => ({
    value: s.id,
    label: s.title,
    description: `/s/${s.slug}`,
  }));
  const quizOptions = quizzes.map((i) => ({
    value: i.id,
    label: i.title,
    description:
      itemType === 'quiz'
        ? t('quizAdmin.questionCount', { count: i.quizzes?.question_count ?? 0 })
        : `/${i.slug}`,
  }));

  const titleError = showErrors && !target.title.trim() ? t('admin.form.titleRequired') : null;
  const slugIssue = validateItemSlug(target.slug);
  const slugError =
    slugTaken !== null && slugTaken === target.slug
      ? t('error.slugTaken')
      : showErrors && slugIssue
        ? t(slugErrorKey(slugIssue))
        : null;

  return (
    <div className="flex flex-col gap-4">
      <RadioGroup<TargetKind>
        label={t('import.target.kind')}
        value={target.kind}
        onChange={(kind) => onChange({ kind })}
        variant="card"
        orientation="horizontal"
        disabled={disabled}
        className="grid gap-2 sm:grid-cols-2"
      >
        <Radio value="existing" label={t(L.existing)} description={t(L.existingHint)} />
        <Radio value="new" label={t(L.new)} description={t(L.newHint)} />
      </RadioGroup>

      <Field
        label={t('import.target.space')}
        error={showErrors && !target.spaceId ? t('import.target.needSpace') : null}
      >
        {(c) => (
          <Select<string>
            {...c}
            options={spaceOptions}
            value={target.spaceId}
            onChange={(spaceId) => onChange({ spaceId, itemId: null })}
            placeholder={
              spaces.isPending ? t('import.target.loading') : t('import.target.pickSpace')
            }
            disabled={disabled || spaces.isPending}
          />
        )}
      </Field>

      {target.kind === 'existing' && target.spaceId && (
        <Field
          label={t(L.item)}
          error={showErrors && !target.itemId ? t(L.need) : null}
          hint={!items.isPending && quizzes.length === 0 ? t(L.none) : undefined}
        >
          {(c) =>
            items.isPending ? (
              <span className="inline-flex h-11 items-center gap-2 text-sm text-muted">
                <Spinner size="sm" />
                {t('import.target.loading')}
              </span>
            ) : (
              <Select<string>
                {...c}
                options={quizOptions}
                value={target.itemId}
                onChange={(itemId) => onChange({ itemId })}
                placeholder={t(L.pick)}
                disabled={disabled || quizzes.length === 0}
              />
            )
          }
        </Field>
      )}

      {target.kind === 'new' && (
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t('admin.form.title')}
            value={target.title}
            maxLength={ITEM_TITLE_MAX}
            required
            disabled={disabled}
            error={titleError}
            onChange={(e) => {
              const title = e.target.value;
              // Đường dẫn tự theo tiêu đề cho tới khi người dùng tự sửa.
              const auto =
                target.slug === '' || target.slug === slugify(target.title, ITEM_SLUG_MAX);
              onChange(auto ? { title, slug: slugify(title, ITEM_SLUG_MAX) } : { title });
            }}
          />
          <TextField
            label={t('admin.form.slug')}
            hint={t('admin.link.slugHint')}
            value={target.slug}
            maxLength={ITEM_SLUG_MAX}
            required
            disabled={disabled}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            className="font-mono"
            error={slugError}
            onChange={(e) => onChange({ slug: e.target.value.toLowerCase() })}
          />
        </div>
      )}
    </div>
  );
}
