import { ArrowLeft } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError, errorMessage } from '../../../api/errors';
import {
  useSpaceMutations,
  VISIBILITIES,
  type SpaceInsert,
  type Visibility,
} from '../../../api/spaces';
import { Button, Radio, RadioGroup, TextField, useNotify } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { slugify } from '../../../lib/text';
import {
  slugErrorKey,
  SPACE_SLUG_MAX,
  SPACE_TITLE_MAX,
  validateSpaceSlug,
  visibilityHintKey,
  visibilityLabelKey,
} from './spaceMeta';

export default function SpaceCreatePage() {
  const navigate = useNavigate();
  const notify = useNotify();
  const { create } = useSpaceMutations();

  const [title, setTitle] = useState('');
  const [slug, setSlug] = useState('');
  // Slug đi theo tiêu đề cho tới khi người dùng tự sửa ô slug.
  const [slugEdited, setSlugEdited] = useState(false);
  const [visibility, setVisibility] = useState<Visibility>('private');
  const [submitted, setSubmitted] = useState(false);
  // Chỉ báo lỗi định dạng sau khi rời ô (hoặc bấm Tạo), không báo khi đang gõ dở "abc-".
  const [slugBlurred, setSlugBlurred] = useState(false);
  const [slugTaken, setSlugTaken] = useState<string | null>(null);

  const trimmedTitle = title.trim();
  const titleError = submitted && !trimmedTitle ? t('admin.form.titleRequired') : null;
  const slugIssue = validateSpaceSlug(slug);
  const slugError =
    slugTaken !== null && slugTaken === slug
      ? t('error.slugTaken')
      : (submitted || slugBlurred) && slugIssue
        ? t(slugErrorKey(slugIssue))
        : null;

  const onTitleChange = (value: string) => {
    setTitle(value);
    if (!slugEdited) setSlug(slugify(value, SPACE_SLUG_MAX));
  };

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (!trimmedTitle || slugIssue) return;
    try {
      // Không gửi grant_ttl: trigger check_space_row lấy site_settings.default_grant_ttl ở server
      // (luôn đúng giá trị mới nhất, kể cả khi cài đặt site chưa tải xong). Kiểu sinh tự động ghi
      // cột này bắt buộc vì nó not null không default, nên phải ép kiểu.
      const space = await create.mutateAsync({
        title: trimmedTitle,
        slug,
        visibility,
      } as SpaceInsert);
      notify.success(t('admin.create.done'));
      navigate(`/admin/spaces/${space.id}`, { replace: true });
    } catch (err) {
      // Trùng slug là lỗi của một ô: hiện ngay dưới ô slug thay vì toast.
      if (err instanceof ApiError && err.code === 'slug_taken') setSlugTaken(slug);
      else notify.error(errorMessage(err));
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link
          to="/admin/spaces"
          className="inline-flex h-11 w-fit items-center gap-1 text-sm text-muted hover:text-text sm:h-auto"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          {t('admin.spaces.back')}
        </Link>
        <h2 className="text-lg font-semibold text-text">{t('admin.create.title')}</h2>
      </div>

      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-5">
        <TextField
          label={t('admin.form.title')}
          value={title}
          onChange={(e) => onTitleChange(e.target.value)}
          maxLength={SPACE_TITLE_MAX}
          required
          error={titleError}
        />
        <TextField
          label={t('admin.form.slug')}
          hint={t('admin.form.slugHint', { url: `/s/${slug || '…'}` })}
          value={slug}
          onChange={(e) => {
            setSlugEdited(true);
            setSlug(e.target.value.toLowerCase());
          }}
          onBlur={() => setSlugBlurred(true)}
          maxLength={SPACE_SLUG_MAX}
          required
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          className="font-mono"
          error={slugError}
        />
        <div className="flex flex-col gap-2">
          <span id="create-visibility" className="text-sm font-medium text-text">
            {t('admin.access.visibility')}
          </span>
          <RadioGroup
            aria-labelledby="create-visibility"
            variant="card"
            value={visibility}
            onChange={setVisibility}
          >
            {VISIBILITIES.map((v) => (
              <Radio
                key={v}
                value={v}
                label={t(visibilityLabelKey(v))}
                description={t(visibilityHintKey(v))}
              />
            ))}
          </RadioGroup>
          <p className="text-xs text-muted">{t('admin.create.visibilityNote')}</p>
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="secondary" onClick={() => navigate('/admin/spaces')}>
            {t('admin.action.cancel')}
          </Button>
          <Button type="submit" loading={create.isPending}>
            {t('admin.create.submit')}
          </Button>
        </div>
      </form>
    </div>
  );
}
