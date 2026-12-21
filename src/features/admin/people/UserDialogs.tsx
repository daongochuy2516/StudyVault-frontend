import { TriangleAlert } from 'lucide-react';
import { useId, useState, type FormEvent, type ReactNode } from 'react';
import { useAdminUserMutations, type AdminUser, type Role } from '../../../api/adminUsers';
import { ApiError, errorMessage } from '../../../api/errors';
import { useAuth } from '../../../auth/AuthContext';
import {
  Button,
  Field,
  Modal,
  Select,
  TextField,
  useNotify,
  type SelectOption,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import { ROLE_LABEL } from './format';
import { CopyRow } from './CopyRow';
import { generatePassword, passwordProblem } from './password';
import { PasswordInput } from './PasswordInput';
import { useCopy } from './useCopy';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

function roleOptions(): SelectOption<Role>[] {
  return [
    { value: 'member', label: t('people.role.member'), description: t('people.role.memberHint') },
    { value: 'editor', label: t('people.role.editor'), description: t('people.role.editorHint') },
    { value: 'admin', label: t('people.role.admin'), description: t('people.role.adminHint') },
  ];
}

function passwordError(value: string): string | null {
  const p = passwordProblem(value);
  if (p === 'short') return t('people.password.short');
  if (p === 'long') return t('people.password.long');
  return null;
}

function codeOf(e: unknown): string | undefined {
  return e instanceof ApiError ? e.code : undefined;
}

/** Khung cảnh báo trong hộp thoại (hạ quyền admin, thao tác lên chính mình). */
export function Warning({ children }: { children: ReactNode }) {
  return (
    <div className="flex gap-2 rounded-lg bg-warning/15 p-3 text-sm text-text">
      <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
      <div>{children}</div>
    </div>
  );
}

interface DialogProps {
  open: boolean;
  onClose: () => void;
}

// ---------------------------------------------------------------------------------------------

export function CreateUserModal({ open, onClose }: DialogProps) {
  const { create } = useAdminUserMutations();
  const notify = useNotify();
  const copy = useCopy();
  const formId = useId();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  // Điền sẵn mật khẩu ngẫu nhiên: đa số admin không muốn tự nghĩ mật khẩu tạm.
  const [password, setPassword] = useState(generatePassword);
  const [role, setRole] = useState<Role>('member');
  const [errors, setErrors] = useState<{ email?: string; name?: string; password?: string }>({});
  const [done, setDone] = useState<{ email: string; name: string; password: string } | null>(null);

  function submit(e: FormEvent) {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    const next: typeof errors = {};
    if (!EMAIL_RE.test(cleanEmail)) next.email = t('people.form.emailInvalid');
    if (cleanName === '' || cleanName.length > 80) next.name = t('people.form.nameRequired');
    const pw = passwordError(password);
    if (pw) next.password = pw;
    setErrors(next);
    if (Object.keys(next).length > 0) return;

    create.mutate(
      { email: cleanEmail, password, display_name: cleanName, role },
      {
        onSuccess: () => {
          notify.success(t('people.create.success', { name: cleanName }));
          setDone({ email: cleanEmail, name: cleanName, password });
        },
        onError: (err) => {
          // Lỗi thuộc về một ô thì hiện tại ô đó; còn lại báo bằng toast.
          const code = codeOf(err);
          if (code === 'email_exists') setErrors({ email: errorMessage(err) });
          else if (code === 'invalid_email') setErrors({ email: t('people.form.emailInvalid') });
          else if (code === 'invalid_name') setErrors({ name: t('people.form.nameRequired') });
          else if (code === 'weak_password') setErrors({ password: t('people.password.short') });
          else notify.error(errorMessage(err));
        },
      },
    );
  }

  if (done) {
    return (
      <Modal
        open={open}
        onClose={onClose}
        title={t('people.create.doneTitle')}
        description={t('people.create.doneBody', { name: done.name })}
        footer={
          <>
            <Button
              variant="secondary"
              onClick={() =>
                void copy(
                  t('people.create.credentials', { email: done.email, password: done.password }),
                )
              }
            >
              {t('people.create.copyAll')}
            </Button>
            <Button onClick={onClose}>{t('people.done')}</Button>
          </>
        }
      >
        <div className="space-y-3">
          <CopyRow label={t('people.create.email')} value={done.email} />
          <CopyRow label={t('people.password.label')} value={done.password} mono />
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('people.create.title')}
      description={t('people.create.description')}
      dismissible={!create.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={create.isPending}>
            {t('ui.cancel')}
          </Button>
          <Button type="submit" form={formId} loading={create.isPending}>
            {t('people.create.submit')}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={submit} className="space-y-4">
        <TextField
          label={t('people.create.email')}
          type="email"
          autoComplete="off"
          inputMode="email"
          autoCapitalize="none"
          spellCheck={false}
          required
          maxLength={254}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          error={errors.email}
        />
        <TextField
          label={t('people.create.name')}
          autoComplete="off"
          required
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
        />
        <PasswordInput value={password} onChange={setPassword} error={errors.password} />
        <Field label={t('people.create.role')}>
          {(c) => (
            <Select
              {...c}
              label={t('people.create.role')}
              options={roleOptions()}
              value={role}
              onChange={setRole}
            />
          )}
        </Field>
      </form>
    </Modal>
  );
}

// ---------------------------------------------------------------------------------------------

export function RoleModal({
  open,
  onClose,
  user,
  isSelf,
}: DialogProps & { user: AdminUser; isSelf: boolean }) {
  const { update } = useAdminUserMutations();
  const { refreshProfile } = useAuth();
  const notify = useNotify();
  const [role, setRole] = useState<Role>(user.role);
  const demoting = user.role === 'admin' && role !== 'admin';

  function save() {
    update.mutate(
      { id: user.id, role },
      {
        onSuccess: () => {
          notify.success(
            t('people.role.success', { name: user.display_name, role: t(ROLE_LABEL[role]) }),
          );
          onClose();
          // Tự hạ quyền mình: đọc lại profile để guard đưa ra khỏi trang admin ngay.
          if (isSelf) void refreshProfile();
        },
        onError: (err) => notify.error(errorMessage(err)),
      },
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={t('people.role.title')}
      description={t('people.role.description', { name: user.display_name })}
      dismissible={!update.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={update.isPending}>
            {t('ui.cancel')}
          </Button>
          <Button
            variant={demoting ? 'danger' : 'primary'}
            disabled={role === user.role}
            loading={update.isPending}
            onClick={save}
          >
            {demoting ? t('people.role.demote') : t('people.role.save')}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label={t('people.create.role')}>
          {(c) => (
            <Select
              {...c}
              label={t('people.create.role')}
              options={roleOptions()}
              value={role}
              onChange={setRole}
            />
          )}
        </Field>
        {demoting && (
          <Warning>
            {isSelf
              ? t('people.role.selfWarning')
              : t('people.role.demoteWarning', { name: user.display_name })}
          </Warning>
        )}
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------------------------------------

export function ResetPasswordModal({ open, onClose, user }: DialogProps & { user: AdminUser }) {
  const { resetPassword } = useAdminUserMutations();
  const notify = useNotify();
  const formId = useId();
  const [password, setPassword] = useState(generatePassword);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  function submit(e: FormEvent) {
    e.preventDefault();
    const problem = passwordError(password);
    setError(problem);
    if (problem) return;
    resetPassword.mutate(
      { id: user.id, password },
      {
        onSuccess: () => {
          notify.success(t('people.reset.success', { name: user.display_name }));
          setDone(true);
        },
        onError: (err) => {
          if (codeOf(err) === 'weak_password') setError(t('people.password.short'));
          else notify.error(errorMessage(err));
        },
      },
    );
  }

  if (done) {
    return (
      <Modal
        open={open}
        onClose={onClose}
        size="sm"
        title={t('people.reset.title')}
        description={t('people.reset.doneBody', { name: user.display_name })}
        footer={<Button onClick={onClose}>{t('people.done')}</Button>}
      >
        <div className="space-y-3">
          {user.email && <CopyRow label={t('people.create.email')} value={user.email} />}
          <CopyRow label={t('people.password.label')} value={password} mono />
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="sm"
      title={t('people.reset.title')}
      description={t('people.reset.description', { name: user.display_name })}
      dismissible={!resetPassword.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={resetPassword.isPending}>
            {t('ui.cancel')}
          </Button>
          <Button type="submit" form={formId} loading={resetPassword.isPending}>
            {t('people.reset.submit')}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={submit}>
        <PasswordInput value={password} onChange={setPassword} error={error} />
      </form>
    </Modal>
  );
}
