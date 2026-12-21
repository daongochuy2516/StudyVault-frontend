import { Eye, EyeOff } from 'lucide-react';
import { useState } from 'react';
import { t } from '../../i18n/t';
import { IconButton } from './IconButton';
import { TextField, type TextFieldProps } from './TextField';

export type PasswordFieldProps = Omit<TextFieldProps, 'type' | 'trailing'>;

export function PasswordField({ autoComplete = 'current-password', ...rest }: PasswordFieldProps) {
  const [visible, setVisible] = useState(false);
  const label = visible ? t('ui.password.hide') : t('ui.password.show');

  return (
    <TextField
      {...rest}
      type={visible ? 'text' : 'password'}
      autoComplete={autoComplete}
      spellCheck={false}
      trailing={
        <IconButton
          size="sm"
          label={label}
          aria-pressed={visible}
          disabled={rest.disabled}
          onClick={() => setVisible((v) => !v)}
          icon={
            visible ? (
              <EyeOff className="size-4" aria-hidden="true" />
            ) : (
              <Eye className="size-4" aria-hidden="true" />
            )
          }
        />
      }
    />
  );
}
