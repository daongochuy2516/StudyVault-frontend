import { Copy, Dices } from 'lucide-react';
import { Button, TextField } from '../../../components/ui';
import { t } from '../../../i18n/t';
import { generatePassword, MAX_PASSWORD } from './password';
import { useCopy } from './useCopy';

/**
 * Ô mật khẩu tạm: hiện rõ chữ (admin cần đọc lại để gửi cho người dùng), có nút tạo ngẫu nhiên
 * và nút copy. Không dùng PasswordField vì ở đây che chữ chỉ gây gõ nhầm.
 */
export function PasswordInput({
  value,
  onChange,
  error,
}: {
  value: string;
  onChange: (v: string) => void;
  error?: string | null;
}) {
  const copy = useCopy();
  return (
    <div className="space-y-2">
      <TextField
        label={t('people.password.label')}
        hint={t('people.password.hint')}
        error={error}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        required
        type="text"
        autoComplete="new-password"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        maxLength={MAX_PASSWORD}
        className="font-mono"
      />
      <div className="flex flex-wrap gap-2">
        <Button
          variant="secondary"
          size="sm"
          icon={<Dices className="size-4" aria-hidden="true" />}
          onClick={() => onChange(generatePassword())}
        >
          {t('people.password.generate')}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          icon={<Copy className="size-4" aria-hidden="true" />}
          disabled={value === ''}
          onClick={() => void copy(value)}
        >
          {t('people.password.copy')}
        </Button>
      </div>
    </div>
  );
}
