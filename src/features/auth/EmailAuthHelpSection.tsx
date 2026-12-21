import { KeyRound, Mail } from 'lucide-react';
import { useAuth } from '../../auth/AuthContext';
import { ButtonLink } from '../../components/ui';
import { HelpSectionFrame, type HelpSectionProps } from '../help/sections/HelpSectionFrame';
import { t } from '../../i18n/t';
import { isEmailAuthEnabled } from './flag';

/** /help#quen-mat-khau: quên mật khẩu, lời mời qua email (P6-06, D-48). Nội dung theo cờ email. */
export function EmailAuthHelpSection(props: HelpSectionProps) {
  const { isAccount } = useAuth();
  const flag = isEmailAuthEnabled();
  return (
    <HelpSectionFrame
      {...props}
      headingId="help-email-auth"
      icon={<KeyRound className="size-5 text-accent" aria-hidden="true" />}
    >
      <ul className="flex list-disc flex-col gap-2 pl-5 text-sm text-text">
        <li>{t(flag ? 'emailAuth.help.forgotOn' : 'emailAuth.help.forgotOff')}</li>
        {/* Cờ tắt: không có thư, không có "Mời qua email" ở trang Người dùng, nên không nhắc tới. */}
        {flag && <li>{t('emailAuth.help.invite')}</li>}
        {flag && <li>{t('emailAuth.help.safety')}</li>}
      </ul>
      {flag && !isAccount && (
        <ButtonLink
          to="/forgot-password"
          variant="secondary"
          className="w-fit"
          icon={<Mail className="size-4" aria-hidden="true" />}
        >
          {t('emailAuth.help.toForgot')}
        </ButtonLink>
      )}
    </HelpSectionFrame>
  );
}
