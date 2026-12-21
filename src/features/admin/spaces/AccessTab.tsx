import { CircleAlert, KeyRound, Lock, RotateCw, TriangleAlert } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { errorMessage } from '../../../api/errors';
import {
  hasDuplicateToggle,
  spaceAllowsDuplicate,
  useSpaceHasPassword,
  useSpaceMutations,
  useSpaceRights,
  VISIBILITIES,
  type Space,
  type SpacePatch,
  type Visibility,
} from '../../../api/spaces';
import {
  Badge,
  Button,
  ConfirmDialog,
  Field,
  LoadError,
  PasswordField,
  Radio,
  RadioGroup,
  Select,
  Spinner,
  Switch,
  useNotify,
  type SelectOption,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import {
  GRANT_TTL_OPTIONS,
  grantTtlLabelKey,
  isGrantTtl,
  passwordBytes,
  SPACE_PASSWORD_MAX_BYTES,
  SPACE_PASSWORD_MIN,
  SPACE_PASSWORD_RECOMMENDED,
  toStatus,
  toVisibility,
  visibilityHintKey,
  visibilityLabelKey,
} from './spaceMeta';

interface AccessForm {
  visibility: Visibility;
  listed: boolean;
  members_skip_password: boolean;
  grant_ttl: string;
  /** Cho phép người cùng sửa nhân bản (025_fork_toggle, D-55). */
  allow_duplicate: boolean;
}

function toForm(space: Space): AccessForm {
  return {
    visibility: toVisibility(space.visibility),
    listed: space.listed,
    members_skip_password: space.members_skip_password,
    grant_ttl: space.grant_ttl,
    allow_duplicate: spaceAllowsDuplicate(space),
  };
}

function sameForm(a: AccessForm, b: AccessForm) {
  return (
    a.visibility === b.visibility &&
    a.listed === b.listed &&
    a.members_skip_password === b.members_skip_password &&
    a.grant_ttl === b.grant_ttl &&
    a.allow_duplicate === b.allow_duplicate
  );
}

/** Tuỳ chọn thời hạn; giá trị lạ trong DB (đặt bằng SQL) vẫn hiện để không bị ghi đè âm thầm. */
export function grantTtlOptions(current: string): SelectOption<string>[] {
  const options: SelectOption<string>[] = GRANT_TTL_OPTIONS.map((v) => ({
    value: v,
    label: t(grantTtlLabelKey(v)),
  }));
  if (current && !isGrantTtl(current)) options.push({ value: current, label: current });
  return options;
}

export function AccessTab({ space }: { space: Space }) {
  const notify = useNotify();
  const { update } = useSpaceMutations();
  const [form, setForm] = useState<AccessForm>(() => toForm(space));
  const [saved, setSaved] = useState<Space | null>(null);
  const base = saved && saved.updated_at > space.updated_at ? saved : space;
  const baseForm = toForm(base);
  const dirty = !sameForm(form, baseForm);
  const hasPassword = useSpaceHasPassword(space.id);
  // Biên tập viên cùng sửa thấy tab này nhưng không đổi được gì (D-36; trigger chặn ở Postgres).
  // Chưa biết quyền (đang tải) thì cũng khoá, để không gửi thay đổi sẽ bị từ chối.
  const rights = useSpaceRights(space.id);
  const locked = rights.data?.canManage !== true;
  // Dòng chưa có cột allow_duplicate (Postgres chưa chạy 025): không hiện công tắc, không gửi cột.
  const duplicateToggle = hasDuplicateToggle(base);

  const set = <K extends keyof AccessForm>(key: K, value: AccessForm[K]) =>
    setForm((f) => ({ ...f, [key]: value }));

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!dirty || locked) return;
    try {
      const patch: SpacePatch = {
        visibility: form.visibility,
        listed: form.listed,
        members_skip_password: form.members_skip_password,
        grant_ttl: form.grant_ttl,
      };
      // Chỉ gửi khi đổi: check_space_row chặn mọi thay đổi cột này của người không quản lý.
      if (duplicateToggle && form.allow_duplicate !== baseForm.allow_duplicate)
        patch.allow_duplicate = form.allow_duplicate;
      const result = await update.mutateAsync({ id: space.id, patch });
      setSaved(result);
      setForm(toForm(result));
      notify.success(t('admin.saved'));
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };

  const isPassword = form.visibility === 'password';
  const missingPassword = isPassword && hasPassword.data === false;

  // Không hỏi được quyền (mạng hỏng): báo lỗi kèm thử lại thay vì một biểu mẫu khoá không lời giải thích.
  if (rights.isError && rights.data === undefined) {
    return (
      <LoadError
        className="max-w-2xl"
        onRetry={() => void rights.refetch()}
        retrying={rights.isFetching}
      />
    );
  }

  return (
    <div className="flex max-w-2xl flex-col gap-8">
      {locked && rights.data && (
        <p
          role="note"
          className="flex items-start gap-2 rounded-lg border border-border bg-surface-2 p-3 text-sm text-muted"
        >
          <Lock className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('members.access.coEditorHint')}
        </p>
      )}
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <span id="access-visibility" className="text-sm font-medium text-text">
            {t('admin.access.visibility')}
          </span>
          <RadioGroup
            aria-labelledby="access-visibility"
            variant="card"
            value={form.visibility}
            onChange={(v) => set('visibility', v)}
            disabled={locked}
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
          {missingPassword && (
            <p className="flex items-start gap-2 text-sm text-warning" role="status">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
              {t('admin.access.needPassword')}
            </p>
          )}
        </div>

        <Switch
          checked={form.listed}
          onChange={(v) => set('listed', v)}
          disabled={locked}
          label={t('admin.access.listed')}
          description={t('admin.access.listedNote')}
        />

        {duplicateToggle && (
          <Switch
            checked={form.allow_duplicate}
            onChange={(v) => set('allow_duplicate', v)}
            disabled={locked}
            label={t('duplicate.toggle.label')}
            description={t('duplicate.toggle.hint')}
          />
        )}

        {isPassword && (
          <>
            <Switch
              checked={form.members_skip_password}
              onChange={(v) => set('members_skip_password', v)}
              disabled={locked}
              label={t('admin.access.skipPassword')}
              description={t('admin.access.skipPasswordHint')}
            />
            <Field label={t('admin.access.ttl')} hint={t('admin.access.ttlHint')}>
              {(c) => (
                <Select
                  {...c}
                  label={t('admin.access.ttl')}
                  options={grantTtlOptions(form.grant_ttl)}
                  value={form.grant_ttl}
                  onChange={(v) => set('grant_ttl', v)}
                  disabled={locked}
                  className="sm:max-w-xs"
                />
              )}
            </Field>
          </>
        )}

        {!locked && (
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {dirty && (
              <Button variant="ghost" onClick={() => setForm(baseForm)}>
                {t('admin.action.discard')}
              </Button>
            )}
            <Button type="submit" loading={update.isPending} disabled={!dirty}>
              {t('admin.action.save')}
            </Button>
          </div>
        )}
      </form>

      {(isPassword || hasPassword.data === true) && (
        <PasswordSection
          space={base}
          hasPassword={hasPassword.data}
          loading={hasPassword.isPending}
          failed={hasPassword.isError && hasPassword.data === undefined}
          onRetry={() => void hasPassword.refetch()}
          retrying={hasPassword.isFetching}
          locked={locked}
        />
      )}
    </div>
  );
}

function PasswordSection({
  space,
  hasPassword,
  loading,
  failed,
  onRetry,
  retrying,
  locked,
}: {
  space: Space;
  /** undefined = chưa biết (đang tải / tải hỏng): không bao giờ coi là "chưa có mật khẩu". */
  hasPassword: boolean | undefined;
  loading: boolean;
  failed: boolean;
  onRetry: () => void;
  retrying: boolean;
  /** Không có quyền quản lý: chỉ xem trạng thái mật khẩu, không đặt / đổi / gỡ. */
  locked: boolean;
}) {
  const notify = useNotify();
  const { setPassword } = useSpaceMutations();
  const [value, setValue] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const [confirmChange, setConfirmChange] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);

  const length = [...value].length;
  const tooShort = length < SPACE_PASSWORD_MIN;
  const tooLong = passwordBytes(value) > SPACE_PASSWORD_MAX_BYTES;
  const error =
    submitted && tooShort
      ? t('admin.password.tooShort', { min: SPACE_PASSWORD_MIN })
      : tooLong
        ? t('admin.password.tooLong')
        : null;
  const weak = !tooShort && length < SPACE_PASSWORD_RECOMMENDED;
  // Chưa biết đã có mật khẩu chưa thì không cho lưu: coi nhầm là "chưa có" sẽ bỏ qua hộp hỏi
  // "đổi mật khẩu khoá lại mọi người" và báo sai toast.
  const unknown = hasPassword === undefined;
  // Server chặn gỡ mật khẩu khi không gian đang xuất bản ở mức "mật khẩu" (sẽ thành ai cũng vào).
  const removeBlocked =
    toVisibility(space.visibility) === 'password' && toStatus(space.status) === 'published';

  const save = async () => {
    try {
      await setPassword.mutateAsync({ id: space.id, password: value });
    } catch (err) {
      notify.error(errorMessage(err));
      throw err;
    }
    setValue('');
    setSubmitted(false);
    notify.success(t(hasPassword ? 'admin.password.changed' : 'admin.password.set'));
  };

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (unknown) return;
    setSubmitted(true);
    if (tooShort || tooLong) return;
    // Đổi mật khẩu khoá lại mọi người đã mở: hỏi trước. Đặt lần đầu thì không mất gì.
    if (hasPassword) setConfirmChange(true);
    else void save().catch(() => undefined);
  };

  const remove = async () => {
    try {
      await setPassword.mutateAsync({ id: space.id, password: null });
    } catch (err) {
      notify.error(errorMessage(err));
      throw err;
    }
    notify.success(t('admin.password.removed'));
  };

  return (
    <section
      aria-labelledby="password-title"
      className="flex flex-col gap-4 rounded-xl border border-border bg-surface p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="password-title" className="flex items-center gap-2 text-sm font-semibold text-text">
          <KeyRound className="size-4 text-muted" aria-hidden="true" />
          {t('admin.password.title')}
        </h3>
        {hasPassword === true ? (
          <Badge tone="success">{t('admin.password.isSet')}</Badge>
        ) : hasPassword === false ? (
          <Badge tone="warning">{t('admin.password.notSet')}</Badge>
        ) : loading || !failed ? (
          <Spinner size="sm" label={t('admin.password.checking')} />
        ) : null}
      </div>

      {unknown && failed && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-lg border border-danger/40 bg-surface-2 p-3 sm:flex-row sm:items-center"
        >
          <p className="flex flex-1 items-start gap-2 text-sm text-danger">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            {t('admin.password.checkFailed')}
          </p>
          <Button
            variant="secondary"
            size="sm"
            onClick={onRetry}
            loading={retrying}
            icon={<RotateCw className="size-4" aria-hidden="true" />}
          >
            {t('ui.loadError.retry')}
          </Button>
        </div>
      )}

      {!locked && (
        <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
          <PasswordField
            label={t(hasPassword ? 'admin.password.new' : 'admin.password.label')}
            autoComplete="new-password"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            error={error}
            hint={
              weak ? (
                <span className="text-warning">
                  {t('admin.password.weak', { n: SPACE_PASSWORD_RECOMMENDED })}
                </span>
              ) : (
                t('admin.password.hint', { min: SPACE_PASSWORD_MIN, n: SPACE_PASSWORD_RECOMMENDED })
              )
            }
          />
          {hasPassword && <p className="text-xs text-warning">{t('admin.password.changeWarn')}</p>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            {hasPassword && (
              <Button
                variant="ghost"
                disabled={removeBlocked || setPassword.isPending}
                onClick={() => setConfirmRemove(true)}
              >
                {t('admin.password.remove')}
              </Button>
            )}
            <Button
              type="submit"
              variant="secondary"
              loading={setPassword.isPending || (unknown && !failed)}
              disabled={unknown}
            >
              {t(hasPassword ? 'admin.password.change' : 'admin.password.setButton')}
            </Button>
          </div>
          {hasPassword && removeBlocked && (
            <p className="text-xs text-muted">{t('admin.password.removeBlocked')}</p>
          )}
        </form>
      )}

      <ConfirmDialog
        open={confirmChange}
        onClose={() => setConfirmChange(false)}
        title={t('admin.password.changeTitle')}
        message={t('admin.password.changeWarn')}
        confirmLabel={t('admin.password.change')}
        danger
        onConfirm={save}
      />
      <ConfirmDialog
        open={confirmRemove}
        onClose={() => setConfirmRemove(false)}
        title={t('admin.password.removeTitle')}
        message={t('admin.password.removeMessage')}
        confirmLabel={t('admin.password.remove')}
        danger
        onConfirm={remove}
      />
    </section>
  );
}
