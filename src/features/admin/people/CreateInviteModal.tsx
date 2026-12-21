import { Link2 } from 'lucide-react';
import { useId, useState, type FormEvent } from 'react';
import { errorMessage } from '../../../api/errors';
import { inviteLink, useInviteMutations } from '../../../api/invites';
import { useAdminSpaces } from '../../../api/spaces';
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
import { CopyRow } from './CopyRow';
import {
  EXPIRY_CHOICES,
  EXPIRY_LABEL,
  expiresAtFrom,
  groupCode,
  parseMaxUses,
  type ExpiryChoice,
} from './format';
import { useCopy } from './useCopy';

type InviteRole = 'member' | 'editor';

/** Giá trị "không gắn không gian" của ô chọn (Select cần chuỗi). */
const NO_SPACE = '';

export function CreateInviteModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { create } = useInviteMutations();
  const notify = useNotify();
  const copy = useCopy();
  const formId = useId();
  const [note, setNote] = useState('');
  const [maxUses, setMaxUses] = useState('1');
  const [expiry, setExpiry] = useState<ExpiryChoice>('14');
  const [role, setRole] = useState<InviteRole>('member');
  const [spaceId, setSpaceId] = useState<string>(NO_SPACE);
  const spaces = useAdminSpaces();
  const [maxUsesError, setMaxUsesError] = useState<string | null>(null);
  const [code, setCode] = useState<string | null>(null);

  const expiryOptions: SelectOption<ExpiryChoice>[] = EXPIRY_CHOICES.map((c) => ({
    value: c,
    label: t(EXPIRY_LABEL[c]),
  }));
  // Mã mời không cấp admin: admin chỉ được phong qua trang người dùng.
  const roleOptions: SelectOption<InviteRole>[] = [
    { value: 'member', label: t('people.role.member'), description: t('people.role.memberHint') },
    { value: 'editor', label: t('people.role.editor'), description: t('people.role.editorHint') },
  ];

  // Mã mời gắn không gian (D-36): người đăng ký tự vào không gian đó, vai trò "Được xem".
  const spaceOptions: SelectOption<string>[] = [
    { value: NO_SPACE, label: t('members.invite.spaceNone') },
    ...(spaces.data ?? []).map((s) => ({
      value: s.id,
      label: s.title,
      description: `/s/${s.slug}`,
    })),
  ];

  function submit(e: FormEvent) {
    e.preventDefault();
    const n = parseMaxUses(maxUses);
    if (n === null) {
      setMaxUsesError(t('people.inviteForm.maxUsesInvalid'));
      return;
    }
    setMaxUsesError(null);
    create.mutate(
      {
        note: note.trim() || null,
        maxUses: n,
        // Tính hạn lúc bấm tạo (không phải lúc mở hộp thoại) để "14 ngày" là 14 ngày thật.
        expiresAt: expiresAtFrom(expiry),
        role,
        spaceId: spaceId === NO_SPACE ? null : spaceId,
      },
      {
        onSuccess: (newCode) => {
          notify.success(t('people.inviteForm.success'));
          setCode(newCode);
        },
        onError: (err) => notify.error(errorMessage(err)),
      },
    );
  }

  function another() {
    // Giữ lựa chọn cũ (thường tạo nhiều mã giống nhau), chỉ xoá ghi chú.
    setCode(null);
    setNote('');
    create.reset();
  }

  if (code) {
    const link = inviteLink(code);
    return (
      <Modal
        open={open}
        onClose={onClose}
        title={t('people.inviteForm.doneTitle')}
        description={t('people.inviteForm.doneBody')}
        footer={
          <>
            <Button variant="secondary" onClick={another}>
              {t('people.inviteForm.another')}
            </Button>
            <Button
              variant="secondary"
              icon={<Link2 className="size-4" aria-hidden="true" />}
              onClick={() => void copy(link)}
            >
              {t('people.invites.copyLink')}
            </Button>
            <Button onClick={onClose}>{t('people.done')}</Button>
          </>
        }
      >
        <div className="space-y-3">
          <CopyRow
            label={t('people.inviteForm.code')}
            value={code}
            display={groupCode(code)}
            mono
          />
          <CopyRow label={t('people.inviteForm.link')} value={link} />
        </div>
      </Modal>
    );
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={t('people.inviteForm.title')}
      dismissible={!create.isPending}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={create.isPending}>
            {t('ui.cancel')}
          </Button>
          <Button type="submit" form={formId} loading={create.isPending}>
            {t('people.inviteForm.submit')}
          </Button>
        </>
      }
    >
      <form id={formId} noValidate onSubmit={submit} className="space-y-4">
        <TextField
          label={t('people.inviteForm.note')}
          hint={t('people.inviteForm.noteHint')}
          maxLength={200}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          autoComplete="off"
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label={t('people.inviteForm.maxUses')}
            hint={t('people.inviteForm.maxUsesHint')}
            error={maxUsesError}
            type="number"
            inputMode="numeric"
            min={1}
            max={1000}
            step={1}
            required
            value={maxUses}
            onChange={(e) => setMaxUses(e.target.value)}
          />
          <Field label={t('people.inviteForm.expiry')}>
            {(c) => (
              <Select
                {...c}
                label={t('people.inviteForm.expiry')}
                options={expiryOptions}
                value={expiry}
                onChange={setExpiry}
              />
            )}
          </Field>
        </div>
        <Field label={t('people.inviteForm.role')}>
          {(c) => (
            <Select
              {...c}
              label={t('people.inviteForm.role')}
              options={roleOptions}
              value={role}
              onChange={setRole}
            />
          )}
        </Field>
        <Field
          label={t('members.invite.space')}
          hint={spaces.isPending ? t('members.invite.spaceLoading') : t('members.invite.spaceHint')}
        >
          {(c) => (
            <Select
              {...c}
              label={t('members.invite.space')}
              options={spaceOptions}
              value={spaceId}
              onChange={setSpaceId}
            />
          )}
        </Field>
      </form>
    </Modal>
  );
}
