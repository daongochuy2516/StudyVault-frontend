import { CircleAlert, Crown, UserMinus, UserPlus, Users } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useAuth } from '../../../auth/AuthContext';
import { errorMessage } from '../../../api/errors';
import {
  useMemberMutations,
  useSpaceMembers,
  type AddMemberResult,
  type MemberRole,
  type SpaceMember,
} from '../../../api/members';
import { useSpaceRights, type Space } from '../../../api/spaces';
import {
  Badge,
  Button,
  ConfirmDialog,
  EmptyState,
  Field,
  IconButton,
  LoadError,
  PageSkeleton,
  Select,
  TextField,
  useNotify,
  type SelectOption,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import { toVisibility } from './spaceMeta';

function roleOptions(): SelectOption<MemberRole>[] {
  return [
    {
      value: 'viewer',
      label: t('members.role.viewer'),
      description: t('members.role.viewerHint'),
    },
    {
      value: 'editor',
      label: t('members.role.editor'),
      description: t('members.role.editorHint'),
    },
  ];
}

/** Thông báo cho từng kết quả của add_space_member (không tìm thấy… là kết quả, không phải lỗi). */
export function addResultMessage(
  result: AddMemberResult,
  email: string,
): { ok: boolean; text: string } {
  const keys: Record<AddMemberResult['status'], TranslationKey> = {
    added: 'members.add.added',
    updated: 'members.add.updated',
    not_found: 'members.add.notFound',
    not_editor_account: 'members.add.notEditor',
    is_owner: 'members.add.isOwner',
  };
  return {
    ok: result.status === 'added' || result.status === 'updated',
    text: t(keys[result.status], { email }),
  };
}

/**
 * Tab Thành viên (P6-01, P6-02): người được mời xem (mức "Được mời") hoặc cùng sửa nội dung.
 * Ai sửa được không gian cũng xem được danh sách; thêm / đổi vai trò / gỡ cần quyền quản lý
 * (chủ không gian hoặc admin). Quyền thật chặn ở Postgres (RPC 011).
 */
export function MembersTab({ space }: { space: Space }) {
  const rights = useSpaceRights(space.id);
  const canManage = rights.data?.canManage === true;
  const members = useSpaceMembers(space.id);
  const { user } = useAuth();
  const restricted = toVisibility(space.visibility) === 'restricted';

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h3 className="text-base font-semibold text-text">{t('members.title')}</h3>
        <p className="text-sm text-muted">{t('members.intro')}</p>
      </div>

      {!restricted && (
        <p className="flex items-start gap-2 rounded-lg border border-border bg-surface-2 p-3 text-sm text-muted">
          <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          {t('members.notRestricted')}
        </p>
      )}

      {canManage ? (
        <AddMemberForm spaceId={space.id} />
      ) : rights.data ? (
        <p className="text-sm text-muted" role="note">
          {t('members.manageOnly')}
        </p>
      ) : null}

      {members.isPending ? (
        <PageSkeleton variant="list" />
      ) : members.isError ? (
        <LoadError
          message={errorMessage(members.error)}
          onRetry={() => void members.refetch()}
          retrying={members.isFetching}
        />
      ) : (
        <>
          {members.data.length > 0 && (
            <MemberList
              spaceId={space.id}
              rows={members.data}
              canManage={canManage}
              meId={user?.id}
            />
          )}
          {members.data.every((m) => m.role === 'owner') && (
            <EmptyState
              icon={<Users className="size-6" aria-hidden="true" />}
              title={t('members.empty')}
              body={canManage ? t('members.emptyBody') : undefined}
            />
          )}
        </>
      )}
    </div>
  );
}

function AddMemberForm({ spaceId }: { spaceId: string }) {
  const notify = useNotify();
  const { add } = useMemberMutations(spaceId);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<MemberRole>('viewer');
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const value = email.trim();
    if (!value) {
      setError(t('members.add.emailRequired'));
      return;
    }
    setError(null);
    try {
      const result = await add.mutateAsync({ spaceId, email: value, role });
      const msg = addResultMessage(result, value);
      if (msg.ok) {
        notify.success(msg.text);
        setEmail('');
      } else {
        // Lỗi của ô email: hiện ngay dưới ô, giữ chữ để sửa.
        setError(msg.text);
      }
    } catch (err) {
      notify.error(errorMessage(err));
    }
  };

  return (
    <form
      onSubmit={onSubmit}
      noValidate
      aria-labelledby="members-add-title"
      className="flex flex-col gap-3 rounded-xl border border-border bg-surface p-4"
    >
      <h4
        id="members-add-title"
        className="flex items-center gap-2 text-sm font-semibold text-text"
      >
        <UserPlus className="size-4 text-muted" aria-hidden="true" />
        {t('members.add.title')}
      </h4>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_12rem]">
        <TextField
          label={t('members.add.email')}
          hint={t('members.add.emailHint')}
          type="email"
          inputMode="email"
          autoComplete="off"
          maxLength={320}
          value={email}
          error={error}
          onChange={(e) => setEmail(e.target.value)}
        />
        <Field label={t('members.add.role')}>
          {(c) => (
            <Select
              {...c}
              label={t('members.add.role')}
              options={roleOptions()}
              value={role}
              onChange={setRole}
            />
          )}
        </Field>
      </div>
      <div className="flex justify-end">
        <Button
          type="submit"
          loading={add.isPending}
          icon={<UserPlus className="size-4" aria-hidden="true" />}
        >
          {t('members.add.submit')}
        </Button>
      </div>
    </form>
  );
}

function MemberList({
  spaceId,
  rows,
  canManage,
  meId,
}: {
  spaceId: string;
  rows: readonly SpaceMember[];
  canManage: boolean;
  meId: string | undefined;
}) {
  return (
    <ul
      aria-label={t('members.listLabel')}
      className="divide-y divide-border overflow-hidden rounded-xl border border-border bg-surface"
    >
      {rows.map((m) => (
        <MemberRow
          key={m.user_id}
          spaceId={spaceId}
          member={m}
          canManage={canManage}
          isMe={m.user_id === meId}
        />
      ))}
    </ul>
  );
}

function MemberRow({
  spaceId,
  member,
  canManage,
  isMe,
}: {
  spaceId: string;
  member: SpaceMember;
  canManage: boolean;
  isMe: boolean;
}) {
  const notify = useNotify();
  const { setRole, remove } = useMemberMutations(spaceId);
  const [confirm, setConfirm] = useState(false);
  const name = member.display_name;
  const owner = member.role === 'owner';
  const editable = canManage && !owner;

  const changeRole = (role: MemberRole) => {
    if (member.role === role) return;
    setRole.mutate(
      { spaceId, userId: member.user_id, role },
      {
        onSuccess: () => notify.success(t('members.roleChanged', { name })),
        onError: (err) => notify.error(errorMessage(err)),
      },
    );
  };

  const onRemove = async () => {
    try {
      await remove.mutateAsync({ spaceId, userId: member.user_id });
    } catch (err) {
      notify.error(errorMessage(err));
      throw err;
    }
    notify.success(t('members.removed', { name }));
  };

  return (
    <li className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-medium text-text">
          <span className="min-w-0 break-words">{name}</span>
          {isMe && <span className="text-xs font-normal text-muted">{t('members.you')}</span>}
          {member.disabled && <Badge tone="danger">{t('members.disabled')}</Badge>}
        </p>
        {member.email && <p className="truncate text-xs text-muted">{member.email}</p>}
      </div>
      <div className="flex items-center gap-2">
        {owner ? (
          <Badge tone="accent" icon={<Crown className="size-3" aria-hidden="true" />}>
            {t('members.role.owner')}
          </Badge>
        ) : editable ? (
          <div className="w-full sm:w-44">
            <Select
              label={t('members.roleLabel', { name })}
              options={roleOptions()}
              value={member.role === 'editor' ? 'editor' : 'viewer'}
              onChange={changeRole}
              disabled={setRole.isPending}
            />
          </div>
        ) : (
          <Badge tone={member.role === 'editor' ? 'accent' : 'neutral'}>
            {t(member.role === 'editor' ? 'members.role.editor' : 'members.role.viewer')}
          </Badge>
        )}
        {editable && (
          <IconButton
            label={t('members.removeLabel', { name })}
            icon={<UserMinus className="size-4" aria-hidden="true" />}
            variant="danger"
            onClick={() => setConfirm(true)}
            loading={remove.isPending}
          />
        )}
      </div>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        title={t('members.removeTitle', { name })}
        message={t('members.removeMessage')}
        confirmLabel={t('members.remove')}
        danger
        onConfirm={onRemove}
      />
    </li>
  );
}
