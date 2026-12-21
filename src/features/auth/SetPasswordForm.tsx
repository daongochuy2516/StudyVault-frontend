import { useMutation } from '@tanstack/react-query';
import { KeyRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { setNewPassword } from '../../api/auth';
import { ApiError, errorMessage } from '../../api/errors';
import { Button, PasswordField, useNotify } from '../../components/ui';
import { t } from '../../i18n/t';

type FieldErrors = Partial<Record<'password' | 'confirm', string>>;

/** Lỗi của ô mật khẩu mới (giới hạn của GoTrue: 8 tới 72 ký tự). */
export function newPasswordProblem(password: string, confirm: string): FieldErrors {
  const found: FieldErrors = {};
  if (password.length < 8) found.password = t('emailAuth.password.short');
  else if (password.length > 72) found.password = t('emailAuth.password.long');
  if (!found.password && confirm !== password) found.confirm = t('emailAuth.password.mismatch');
  return found;
}

/** Form đặt mật khẩu mới cho phiên vừa có từ link email (/welcome, /reset-password). */
export function SetPasswordForm({
  email,
  submitLabel,
  onDone,
}: {
  /** Email của tài khoản: ô ẩn `autocomplete="username"` để trình quản lý mật khẩu lưu kèm email. */
  email?: string | null;
  submitLabel: string;
  onDone: () => void;
}) {
  const notify = useNotify();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});
  const save = useMutation({ mutationFn: setNewPassword });

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const found = newPasswordProblem(password, confirm);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    save.mutate(password, {
      onSuccess: onDone,
      onError: (error) => {
        const message = errorMessage(error);
        if (
          error instanceof ApiError &&
          (error.code === 'weak_password' || error.code === 'same_password')
        ) {
          setErrors({ password: message });
        }
        notify.error(message);
      },
    });
  }

  return (
    <form noValidate onSubmit={onSubmit} className="space-y-4">
      {email && (
        <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      )}
      <PasswordField
        label={t('emailAuth.password.new')}
        name="new-password"
        autoComplete="new-password"
        required
        maxLength={72}
        value={password}
        hint={t('emailAuth.password.hint')}
        error={errors.password}
        onChange={(e) => {
          setPassword(e.target.value);
          if (errors.password) setErrors((prev) => ({ ...prev, password: undefined }));
        }}
      />
      <PasswordField
        label={t('emailAuth.password.confirm')}
        name="confirm-password"
        autoComplete="new-password"
        required
        maxLength={72}
        value={confirm}
        error={errors.confirm}
        onChange={(e) => {
          setConfirm(e.target.value);
          if (errors.confirm) setErrors((prev) => ({ ...prev, confirm: undefined }));
        }}
      />
      <Button
        type="submit"
        className="w-full"
        loading={save.isPending}
        icon={<KeyRound className="size-4" aria-hidden="true" />}
      >
        {submitLabel}
      </Button>
    </form>
  );
}
