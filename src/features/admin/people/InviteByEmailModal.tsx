import { useId, useState, type FormEvent } from 'react';
import {
  useAdminCapabilities,
  useAdminUserMutations,
  type InviteResult,
  type LinkDelivery,
  type SendLinkResult,
} from '../../../api/adminUsers';
import { ApiError, errorMessage } from '../../../api/errors';
import { useAdminSpaces } from '../../../api/spaces';
import {
  Button,
  Field,
  Modal,
  Radio,
  RadioGroup,
  Select,
  TextField,
  useNotify,
  type SelectOption,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import { CopyRow } from './CopyRow';
import { Warning } from './UserDialogs';

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const NO_SPACE = '';
type InviteRole = 'member' | 'editor';

interface Done {
  email: string;
  name: string;
  result: InviteResult | SendLinkResult;
}

function codeOf(e: unknown): string | undefined {
  return e instanceof ApiError ? e.code : undefined;
}

/**
 * Mời qua email (P6-06, D-48): admin-users `invite` tạo tài khoản theo đường "admin cấp" rồi gửi
 * liên kết đặt mật khẩu (về /welcome), hoặc trả liên kết để admin tự gửi khi server chưa có SMTP.
 * Email đã có tài khoản thì cho gửi lại liên kết (`send-link`) thay vì báo lỗi suông.
 */
export function InviteByEmailModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { invite, sendLink } = useAdminUserMutations();
  const capabilities = useAdminCapabilities(open);
  const spaces = useAdminSpaces();
  const notify = useNotify();
  const formId = useId();
  const deliveryLabelId = useId();
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [role, setRole] = useState<InviteRole>('member');
  const [spaceId, setSpaceId] = useState<string>(NO_SPACE);
  // null = theo server: có SMTP thì gửi email, chưa có thì lấy liên kết.
  const [picked, setPicked] = useState<LinkDelivery | null>(null);
  const [errors, setErrors] = useState<{ email?: string; name?: string }>({});
  const [exists, setExists] = useState<string | null>(null);
  const [done, setDone] = useState<Done | null>(null);

  const smtp = capabilities.data?.smtp === true;
  const delivery: LinkDelivery = picked ?? (smtp ? 'email' : 'link');
  const busy = invite.isPending || sendLink.isPending;

  const roleOptions: SelectOption<InviteRole>[] = [
    { value: 'member', label: t('people.role.member'), description: t('people.role.memberHint') },
    { value: 'editor', label: t('people.role.editor'), description: t('people.role.editorHint') },
  ];
  const spaceOptions: SelectOption<string>[] = [
    { value: NO_SPACE, label: t('emailAuth.invite.spaceNone') },
    ...(spaces.data ?? []).map((s) => ({
      value: s.id,
      label: s.title,
      description: `/s/${s.slug}`,
    })),
  ];

  function resend(target: { email: string; name: string }, how: LinkDelivery) {
    sendLink.mutate(
      { email: target.email, delivery: how },
      {
        onSuccess: (result) => {
          if (result.delivery === 'email') notify.success(t('emailAuth.invite.resent'));
          setExists(null);
          setDone({ ...target, result });
        },
        onError: (err) => notify.error(errorMessage(err)),
      },
    );
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanName = name.trim();
    const next: typeof errors = {};
    if (!EMAIL_RE.test(cleanEmail)) next.email = t('people.form.emailInvalid');
    if (cleanName === '' || cleanName.length > 80) next.name = t('people.form.nameRequired');
    setErrors(next);
    setExists(null);
    if (Object.keys(next).length > 0) return;

    invite.mutate(
      {
        email: cleanEmail,
        display_name: cleanName,
        role,
        space_id: spaceId === NO_SPACE ? null : spaceId,
        delivery,
      },
      {
        onSuccess: (result) => {
          notify.success(t('emailAuth.invite.created', { name: cleanName }));
          setDone({ email: cleanEmail, name: cleanName, result });
        },
        onError: (err) => {
          const code = codeOf(err);
          if (code === 'email_exists') {
            setErrors({ email: t('emailAuth.invite.exists') });
            setExists(cleanEmail);
          } else if (code === 'invalid_email') setErrors({ email: t('people.form.emailInvalid') });
          else if (code === 'invalid_name') setErrors({ name: t('people.form.nameRequired') });
          else notify.error(errorMessage(err));
        },
      },
    );
  }

  if (done) {
    const { result } = done;
    const emailError = 'email_error' in result ? result.email_error : undefined;
    return (
      <Modal
        open={open}
        onClose={onClose}
        dismissible={!busy}
        title={t(
          result.delivery === 'email' ? 'emailAuth.invite.sentTitle' : 'emailAuth.invite.linkTitle',
        )}
        description={
          result.delivery === 'email'
            ? t('emailAuth.invite.sentBody', { email: done.email })
            : t('emailAuth.invite.linkBody', { email: done.email })
        }
        footer={
          <>
            <Button
              variant="secondary"
              loading={sendLink.isPending}
              onClick={() => resend(done, result.delivery)}
            >
              {t(
                result.delivery === 'email'
                  ? 'emailAuth.invite.resendEmail'
                  : 'emailAuth.invite.newLink',
              )}
            </Button>
            <Button onClick={onClose} disabled={busy}>
              {t('people.done')}
            </Button>
          </>
        }
      >
        {result.delivery === 'link' && (
          <div className="space-y-3">
            {emailError && (
              <Warning>
                {t('emailAuth.invite.emailFailed', {
                  reason: errorMessage(new ApiError(emailError)),
                })}
              </Warning>
            )}
            <CopyRow label={t('emailAuth.invite.linkLabel')} value={result.link} mono />
            <Warning>{t('emailAuth.invite.linkWarning')}</Warning>
          </div>
        )}
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('emailAuth.invite.title')}
      description={t('emailAuth.invite.description')}
      dismissible={!busy}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            {t('ui.cancel')}
          </Button>
          <Button
            type="submit"
            form={formId}
            loading={invite.isPending}
            disabled={sendLink.isPending}
          >
            {t('emailAuth.invite.submit')}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={submit} className="space-y-4">
        <div className="space-y-2">
          <TextField
            label={t('emailAuth.invite.email')}
            type="email"
            autoComplete="off"
            inputMode="email"
            autoCapitalize="none"
            spellCheck={false}
            required
            maxLength={254}
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (exists) setExists(null);
            }}
            error={errors.email}
          />
          {exists && (
            <Button
              variant="secondary"
              size="sm"
              loading={sendLink.isPending}
              onClick={() => resend({ email: exists, name: name.trim() || exists }, delivery)}
            >
              {t('emailAuth.invite.resendExisting')}
            </Button>
          )}
        </div>
        <TextField
          label={t('emailAuth.invite.name')}
          autoComplete="off"
          required
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
          error={errors.name}
        />
        <Field label={t('emailAuth.invite.role')} hint={t('emailAuth.invite.roleHint')}>
          {(c) => (
            <Select
              {...c}
              label={t('emailAuth.invite.role')}
              options={roleOptions}
              value={role}
              onChange={setRole}
            />
          )}
        </Field>
        <Field
          label={t('emailAuth.invite.space')}
          hint={
            spaces.isPending ? t('emailAuth.invite.spaceLoading') : t('emailAuth.invite.spaceHint')
          }
        >
          {(c) => (
            <Select
              {...c}
              label={t('emailAuth.invite.space')}
              options={spaceOptions}
              value={spaceId}
              onChange={setSpaceId}
            />
          )}
        </Field>
        <div className="space-y-2">
          <p id={deliveryLabelId} className="text-sm font-medium text-text">
            {t('emailAuth.invite.delivery')}
          </p>
          <RadioGroup<LinkDelivery>
            aria-labelledby={deliveryLabelId}
            value={delivery}
            onChange={setPicked}
            variant="card"
          >
            <Radio
              value="email"
              disabled={!smtp}
              label={t('emailAuth.invite.deliveryEmail')}
              description={
                capabilities.isPending
                  ? t('emailAuth.invite.checking')
                  : smtp
                    ? t('emailAuth.invite.deliveryEmailHint')
                    : t('emailAuth.invite.deliveryEmailOff')
              }
            />
            <Radio
              value="link"
              label={t('emailAuth.invite.deliveryLink')}
              description={t('emailAuth.invite.deliveryLinkHint')}
            />
          </RadioGroup>
        </div>
      </form>
    </Modal>
  );
}
