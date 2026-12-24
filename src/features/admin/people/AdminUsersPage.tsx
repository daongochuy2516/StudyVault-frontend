import {
  KeyRound,
  Lock,
  LockOpen,
  Mail,
  MailCheck,
  MailWarning,
  Search,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { lazy, Suspense, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useAdminUserMutations, useAdminUsers, type AdminUser } from '../../../api/adminUsers';
import { signOut } from '../../../api/auth';
import { errorMessage } from '../../../api/errors';
import { useAuth } from '../../../auth/AuthContext';
import {
  Badge,
  Button,
  ConfirmDialog,
  DESKTOP_QUERY,
  EmptyState,
  IconButton,
  LoadError,
  PageSkeleton,
  ScrollArea,
  TextField,
  useMediaQuery,
  useNotify,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import { formatDate, formatRelative } from '../../../lib/format';
import { isEmailAuthEnabled } from '../../auth/flag';
import { filterUsers, groupCode, ROLE_LABEL, ROLE_TONE } from './format';
import { PageHeader } from './PageHeader';
import { useDialog } from './useDialog';
import { CreateUserModal, ResetPasswordModal, RoleModal, Warning } from './UserDialogs';

// Chỉ tải khi bật cờ email và admin mở hộp (P6-06): cờ tắt thì không nằm trong chunk trang này.
const InviteByEmailModal = lazy(() =>
  import('./InviteByEmailModal').then((m) => ({ default: m.InviteByEmailModal })),
);

export default function AdminUsersPage() {
  const usersQuery = useAdminUsers();
  const { user: me, refreshProfile } = useAuth();
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const isDesktop = useMediaQuery(DESKTOP_QUERY, true);
  const { update, remove, confirmEmail } = useAdminUserMutations();
  const notify = useNotify();
  const navigate = useNavigate();

  const create = useDialog<true>();
  const inviteEmail = useDialog<true>();
  const role = useDialog<AdminUser>();
  const reset = useDialog<AdminUser>();
  const lock = useDialog<AdminUser>();
  const del = useDialog<AdminUser>();
  const confirm = useDialog<AdminUser>();

  // Ô tìm giữ giá trị riêng: setParams chạy trong transition nên nếu ô bám thẳng vào URL, React
  // đặt lại DOM mỗi lần gõ (nhảy con trỏ, rơi chữ). URL chỉ là bản ghi theo sau.
  const [query, setQueryState] = useState(q);
  // `seenQ`: giá trị URL lần render trước; `writes`: các giá trị chính ô này đã ghi lên URL mà
  // URL chưa phản ánh. URL đổi sang giá trị nằm trong `writes` = tiếng vọng của mình (kể cả giá trị
  // trung gian khi gõ nhanh), bỏ qua; giá trị khác = đổi từ ngoài (Back / Forward, link) → nạp lại.
  const [seenQ, setSeenQ] = useState(q);
  const [writes, setWrites] = useState<readonly string[]>([]);
  if (q !== seenQ) {
    setSeenQ(q);
    // URL bắt kịp lần ghi mới nhất (thường gặp vì React gộp các transition) thì không còn gì chờ;
    // nếu không, bỏ tới lần ghi khớp đầu tiên, phần sau vẫn có thể vọng về.
    const echo = writes.at(-1) === q ? writes.length - 1 : writes.indexOf(q);
    if (echo >= 0) {
      setWrites(writes.slice(echo + 1));
    } else {
      setWrites([]);
      setQueryState(q);
    }
  }

  const users = useMemo(() => usersQuery.data ?? [], [usersQuery.data]);
  const shown = useMemo(() => filterUsers(users, query), [users, query]);

  function setQuery(value: string) {
    setQueryState(value);
    if (value === seenQ && writes.length === 0) return;
    setWrites((w) => [...w, value]);
    // replace: gõ từng chữ không nên đẻ ra từng mục lịch sử của nút Back.
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value) next.set('q', value);
        else next.delete('q');
        return next;
      },
      { replace: true },
    );
  }

  const isSelf = (u: AdminUser | null) => !!u && !!me && u.id === me.id;

  const actions: UserActionHandlers = {
    onRole: role.show,
    onLock: lock.show,
    onReset: reset.show,
    onDelete: del.show,
    onConfirmEmail: confirm.show,
  };

  async function confirmLock(u: AdminUser) {
    const disabled = !u.disabled;
    try {
      await update.mutateAsync({ id: u.id, disabled });
      notify.success(
        t(disabled ? 'people.lock.success' : 'people.unlock.success', { name: u.display_name }),
      );
      if (isSelf(u)) void refreshProfile();
    } catch (e) {
      notify.error(errorMessage(e));
      throw e; // ConfirmDialog giữ hộp thoại mở để thử lại hoặc huỷ
    }
  }

  async function confirmUserEmail(u: AdminUser) {
    try {
      await confirmEmail.mutateAsync(u.id);
      notify.success(t('people.confirmEmail.success', { name: u.display_name }));
    } catch (e) {
      notify.error(errorMessage(e));
      throw e;
    }
  }

  async function confirmDelete(u: AdminUser) {
    try {
      await remove.mutateAsync(u.id);
      notify.success(t('people.delete.success', { name: u.display_name }));
      if (isSelf(u)) {
        // Tài khoản không còn nên JWT trong máy vô dụng: đăng xuất hẳn (đúng như lời cảnh báo),
        // lỗi mạng lúc đăng xuất cũng bỏ qua vì phiên đằng nào cũng chết.
        await signOut().catch(() => undefined);
        void navigate('/', { replace: true });
      }
    } catch (e) {
      notify.error(errorMessage(e));
      throw e;
    }
  }

  const addButton = (
    <Button
      icon={<UserPlus className="size-4" aria-hidden="true" />}
      onClick={() => create.show(true)}
      className="w-full sm:w-auto"
    >
      {t('people.users.add')}
    </Button>
  );

  const header = (
    <PageHeader
      title={t('people.users.title')}
      subtitle={t('people.users.subtitle')}
      action={
        isEmailAuthEnabled() ? (
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Button
              variant="secondary"
              icon={<Mail className="size-4" aria-hidden="true" />}
              onClick={() => inviteEmail.show(true)}
              className="w-full sm:w-auto"
            >
              {t('emailAuth.invite.button')}
            </Button>
            {addButton}
          </div>
        ) : (
          addButton
        )
      }
    />
  );

  let body;
  if (usersQuery.isPending) {
    body = <PageSkeleton variant="list" />;
  } else if (usersQuery.isError) {
    body = (
      <LoadError
        message={errorMessage(usersQuery.error)}
        onRetry={() => void usersQuery.refetch()}
        retrying={usersQuery.isFetching}
      />
    );
  } else if (users.length === 0) {
    body = (
      <EmptyState
        icon={<Users className="size-6" aria-hidden="true" />}
        title={t('people.users.empty')}
        body={t('people.users.emptyBody')}
      />
    );
  } else {
    body = (
      <>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <TextField
            label={t('people.users.search')}
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            autoComplete="off"
            spellCheck={false}
            fieldClassName="w-full sm:max-w-sm"
            trailing={
              query ? undefined : (
                <Search className="mr-3 size-4 text-muted sm:mr-2" aria-hidden="true" />
              )
            }
          />
          <p className="text-sm text-muted" aria-live="polite">
            {t('people.users.count', { shown: shown.length, total: users.length })}
          </p>
        </div>
        {shown.length === 0 ? (
          <EmptyState
            icon={<Search className="size-6" aria-hidden="true" />}
            title={t('people.users.noMatch', { q: query })}
            body={t('people.users.noMatchBody')}
            action={
              <Button variant="secondary" onClick={() => setQuery('')}>
                {t('people.users.clearSearch')}
              </Button>
            }
          />
        ) : isDesktop ? (
          <UsersTable users={shown} meId={me?.id} actions={actions} />
        ) : (
          <UsersCards users={shown} meId={me?.id} actions={actions} />
        )}
      </>
    );
  }

  const lockTarget = lock.value;
  const delTarget = del.value;
  const confirmTarget = confirm.value;

  return (
    <div className="space-y-5">
      {header}
      {body}

      <CreateUserModal key={`c${create.key}`} open={create.open} onClose={create.hide} />
      {inviteEmail.value && (
        <Suspense fallback={null}>
          <InviteByEmailModal
            key={`e${inviteEmail.key}`}
            open={inviteEmail.open}
            onClose={inviteEmail.hide}
          />
        </Suspense>
      )}
      {role.value && (
        <RoleModal
          key={`r${role.key}`}
          open={role.open}
          onClose={role.hide}
          user={role.value}
          isSelf={isSelf(role.value)}
        />
      )}
      {reset.value && (
        <ResetPasswordModal
          key={`p${reset.key}`}
          open={reset.open}
          onClose={reset.hide}
          user={reset.value}
        />
      )}
      {lockTarget && (
        <ConfirmDialog
          key={`l${lock.key}`}
          open={lock.open}
          onClose={lock.hide}
          danger={!lockTarget.disabled}
          title={t(lockTarget.disabled ? 'people.unlock.title' : 'people.lock.title', {
            name: lockTarget.display_name,
          })}
          message={
            lockTarget.disabled ? (
              t('people.unlock.message', { name: lockTarget.display_name })
            ) : (
              <div className="space-y-3">
                <p>{t('people.lock.message', { name: lockTarget.display_name })}</p>
                {isSelf(lockTarget) && <Warning>{t('people.lock.selfMessage')}</Warning>}
              </div>
            )
          }
          confirmLabel={t(lockTarget.disabled ? 'people.unlock.confirm' : 'people.lock.confirm')}
          onConfirm={() => confirmLock(lockTarget)}
        />
      )}
      {confirmTarget && (
        <ConfirmDialog
          key={`m${confirm.key}`}
          open={confirm.open}
          onClose={confirm.hide}
          title={t('people.confirmEmail.title', { name: confirmTarget.display_name })}
          message={t('people.confirmEmail.message', {
            email: confirmTarget.email ?? t('people.users.noEmail'),
          })}
          confirmLabel={t('people.confirmEmail.confirm')}
          onConfirm={() => confirmUserEmail(confirmTarget)}
        />
      )}
      {delTarget && (
        <ConfirmDialog
          key={`d${del.key}`}
          open={del.open}
          onClose={del.hide}
          danger
          title={t('people.delete.title', { name: delTarget.display_name })}
          message={
            <div className="space-y-3">
              <p>{t('people.delete.message')}</p>
              {isSelf(delTarget) && <Warning>{t('people.delete.selfMessage')}</Warning>}
            </div>
          }
          confirmLabel={t('people.delete.confirm')}
          requireText={delTarget.email ?? delTarget.display_name}
          onConfirm={() => confirmDelete(delTarget)}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------

interface UserActionHandlers {
  onRole: (u: AdminUser) => void;
  onLock: (u: AdminUser) => void;
  onReset: (u: AdminUser) => void;
  onDelete: (u: AdminUser) => void;
  onConfirmEmail: (u: AdminUser) => void;
}

interface ListProps {
  users: AdminUser[];
  meId: string | undefined;
  actions: UserActionHandlers;
}

function UserBadges({ user, isSelf }: { user: AdminUser; isSelf: boolean }) {
  return (
    <>
      {isSelf && <Badge tone="accent">{t('people.users.you')}</Badge>}
      {user.disabled && (
        <Badge tone="danger" icon={<Lock className="size-3" aria-hidden="true" />}>
          {t('people.users.locked')}
        </Badge>
      )}
      {user.email_confirmed === false && (
        <Badge tone="warning" icon={<MailWarning className="size-3" aria-hidden="true" />}>
          {t('people.users.unconfirmed')}
        </Badge>
      )}
    </>
  );
}

/** Tên mở trang chi tiết (thông tin + tiến độ, P5-10b). */
function UserName({ user }: { user: AdminUser }) {
  return (
    <Link
      to={`/admin/users/${user.id}`}
      className="inline-flex min-h-11 items-center font-medium break-words text-text underline-offset-2 hover:text-accent hover:underline sm:min-h-0"
    >
      {user.display_name}
    </Link>
  );
}

function RoleBadge({ user }: { user: AdminUser }) {
  return <Badge tone={ROLE_TONE[user.role]}>{t(ROLE_LABEL[user.role])}</Badge>;
}

function InviteCell({ user }: { user: AdminUser }) {
  if (!user.invite_code) return <span className="text-muted">{t('people.users.viaAdmin')}</span>;
  return <span className="font-mono text-xs text-text">{groupCode(user.invite_code)}</span>;
}

function LastSeen({ user }: { user: AdminUser }) {
  // last_seen_at do app ghi (touch_last_seen); tài khoản cũ chưa có thì dùng lần đăng nhập cuối.
  const iso = user.last_seen_at ?? user.last_sign_in_at;
  if (!iso) return <span className="text-muted">{t('people.users.never')}</span>;
  return (
    <time dateTime={iso} className="text-muted" data-tooltip={formatDate(iso)}>
      {formatRelative(iso)}
    </time>
  );
}

function UserActions({ user, actions }: { user: AdminUser; actions: UserActionHandlers }) {
  return (
    <div
      role="group"
      aria-label={t('people.users.actionsFor', { name: user.display_name })}
      className="flex items-center gap-1"
    >
      {user.email_confirmed === false && (
        <IconButton
          label={t('people.users.confirmEmail')}
          icon={<MailCheck className="size-4" aria-hidden="true" />}
          onClick={() => actions.onConfirmEmail(user)}
        />
      )}
      <IconButton
        label={t('people.users.changeRole')}
        icon={<ShieldCheck className="size-4" aria-hidden="true" />}
        onClick={() => actions.onRole(user)}
      />
      <IconButton
        label={t(user.disabled ? 'people.users.unlock' : 'people.users.lock')}
        icon={
          user.disabled ? (
            <LockOpen className="size-4" aria-hidden="true" />
          ) : (
            <Lock className="size-4" aria-hidden="true" />
          )
        }
        onClick={() => actions.onLock(user)}
      />
      <IconButton
        label={t('people.users.resetPassword')}
        icon={<KeyRound className="size-4" aria-hidden="true" />}
        onClick={() => actions.onReset(user)}
      />
      <IconButton
        label={t('people.users.delete')}
        variant="danger"
        icon={<Trash2 className="size-4" aria-hidden="true" />}
        onClick={() => actions.onDelete(user)}
      />
    </div>
  );
}

function UsersTable({ users, meId, actions }: ListProps) {
  return (
    <ScrollArea axis="x" className="overflow-x-auto rounded-xl border border-border bg-surface">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-border bg-surface-2 text-xs text-muted">
          <tr>
            <th scope="col" className="px-4 py-3 font-medium">
              {t('people.users.col.name')}
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              {t('people.users.col.role')}
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              {t('people.users.col.invite')}
            </th>
            <th scope="col" className="px-4 py-3 font-medium">
              {t('people.users.col.lastSeen')}
            </th>
            <th scope="col" className="px-4 py-3 text-right font-medium">
              <span className="sr-only">{t('people.users.col.actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {users.map((u) => (
            <tr key={u.id} className={u.disabled ? 'bg-surface-2' : undefined}>
              <td className="px-4 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <UserName user={u} />
                  <UserBadges user={u} isSelf={u.id === meId} />
                </div>
                <div className="text-xs break-all text-muted">
                  {u.email ?? t('people.users.noEmail')}
                </div>
              </td>
              <td className="px-4 py-3">
                <RoleBadge user={u} />
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                <InviteCell user={u} />
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                <LastSeen user={u} />
              </td>
              <td className="px-4 py-2">
                <div className="flex justify-end">
                  <UserActions user={u} actions={actions} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </ScrollArea>
  );
}

function UsersCards({ users, meId, actions }: ListProps) {
  return (
    <ul className="space-y-3">
      {users.map((u) => (
        <li
          key={u.id}
          className={
            u.disabled
              ? 'rounded-xl border border-border bg-surface-2 p-4'
              : 'rounded-xl border border-border bg-surface p-4'
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            <UserName user={u} />
            <RoleBadge user={u} />
            <UserBadges user={u} isSelf={u.id === meId} />
          </div>
          <div className="mt-0.5 text-sm break-all text-muted">
            {u.email ?? t('people.users.noEmail')}
          </div>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs">
            <InviteCell user={u} />
            <LastSeen user={u} />
          </div>
          <div className="mt-2 -mb-2 -ml-2">
            <UserActions user={u} actions={actions} />
          </div>
        </li>
      ))}
    </ul>
  );
}
