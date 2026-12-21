import { Copy, FolderOpen, Link2, Plus, Ticket, TriangleAlert } from 'lucide-react';
import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { errorMessage } from '../../../api/errors';
import {
  inviteLink,
  inviteStatus,
  useInviteMutations,
  useInvites,
  type Invite,
} from '../../../api/invites';
import { useSiteSettings } from '../../../api/settings';
import { useAdminSpaces } from '../../../api/spaces';
import {
  Badge,
  Button,
  ButtonLink,
  ConfirmDialog,
  EmptyState,
  IconButton,
  LoadError,
  PageSkeleton,
  useNotify,
  type BadgeTone,
} from '../../../components/ui';
import type { TranslationKey } from '../../../i18n/vi';
import { t } from '../../../i18n/t';
import { formatDate, formatRelative } from '../../../lib/format';
import { CreateInviteModal } from './CreateInviteModal';
import { groupCode, ROLE_LABEL, ROLE_TONE, toRole } from './format';
import { PageHeader } from './PageHeader';
import { useCopy } from './useCopy';
import { useDialog } from './useDialog';

type Status = ReturnType<typeof inviteStatus>;
type Filter = 'active' | 'all';

const STATUS_LABEL: Record<Status, TranslationKey> = {
  active: 'people.invites.status.active',
  expired: 'people.invites.status.expired',
  used_up: 'people.invites.status.used_up',
  revoked: 'people.invites.status.revoked',
};

const STATUS_TONE: Record<Status, BadgeTone> = {
  active: 'success',
  expired: 'warning',
  used_up: 'neutral',
  revoked: 'danger',
};

const FILTERS: { value: Filter; label: TranslationKey }[] = [
  { value: 'active', label: 'people.invites.filterActive' },
  { value: 'all', label: 'people.invites.filterAll' },
];

export default function AdminInvitesPage() {
  const invitesQuery = useInvites();
  const settings = useSiteSettings();
  // Tên không gian của mã mời gắn không gian (D-36).
  const spaces = useAdminSpaces();
  const spaceTitles = useMemo(
    () => new Map((spaces.data ?? []).map((s) => [s.id, s.title] as const)),
    [spaces.data],
  );
  const { revoke } = useInviteMutations();
  const notify = useNotify();
  const [params, setParams] = useSearchParams();
  // Giá trị lạ trên URL coi như mặc định thay vì hiện danh sách rỗng khó hiểu.
  const filter: Filter = params.get('status') === 'all' ? 'all' : 'active';
  const create = useDialog<true>();
  const revokeDialog = useDialog<Invite>();

  const all = useMemo(() => invitesQuery.data ?? [], [invitesQuery.data]);
  const shown = useMemo(
    () => (filter === 'all' ? all : all.filter((i) => inviteStatus(i) === 'active')),
    [all, filter],
  );

  function setFilter(value: Filter) {
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        if (value === 'active') next.delete('status');
        else next.set('status', value);
        return next;
      },
      { replace: true },
    );
  }

  async function confirmRevoke(invite: Invite) {
    try {
      await revoke.mutateAsync(invite.code);
      notify.success(t('people.invites.revokeSuccess'));
    } catch (e) {
      notify.error(errorMessage(e));
      throw e;
    }
  }

  let body;
  if (invitesQuery.isPending) {
    body = <PageSkeleton variant="list" />;
  } else if (invitesQuery.isError) {
    body = (
      <LoadError
        message={errorMessage(invitesQuery.error)}
        onRetry={() => void invitesQuery.refetch()}
        retrying={invitesQuery.isFetching}
      />
    );
  } else if (shown.length === 0) {
    const none = all.length === 0;
    body = (
      <EmptyState
        icon={<Ticket className="size-6" aria-hidden="true" />}
        title={t(none ? 'people.invites.empty' : 'people.invites.emptyActive')}
        body={t(none ? 'people.invites.emptyBody' : 'people.invites.emptyActiveBody')}
        action={
          none ? (
            <Button
              icon={<Plus className="size-4" aria-hidden="true" />}
              onClick={() => create.show(true)}
            >
              {t('people.invites.create')}
            </Button>
          ) : (
            <Button variant="secondary" onClick={() => setFilter('all')}>
              {t('people.invites.filterAll')}
            </Button>
          )
        }
      />
    );
  } else {
    body = (
      <ul className="space-y-3">
        {shown.map((invite) => (
          <InviteCard
            key={invite.code}
            invite={invite}
            onRevoke={revokeDialog.show}
            spaceTitle={invite.space_id ? (spaceTitles.get(invite.space_id) ?? null) : null}
          />
        ))}
      </ul>
    );
  }

  const target = revokeDialog.value;

  return (
    <div className="space-y-5">
      <PageHeader
        title={t('people.invites.title')}
        subtitle={t('people.invites.subtitle')}
        action={
          <Button
            icon={<Plus className="size-4" aria-hidden="true" />}
            onClick={() => create.show(true)}
            className="w-full sm:w-auto"
          >
            {t('people.invites.create')}
          </Button>
        }
      />

      {settings.data && !settings.data.signup_enabled && (
        <div
          role="status"
          className="flex flex-col gap-3 rounded-xl bg-warning/15 p-4 text-sm text-text sm:flex-row sm:items-center"
        >
          <div className="flex flex-1 gap-2">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden="true" />
            <p>{t('people.invites.signupOff')}</p>
          </div>
          <ButtonLink to="/admin/settings" variant="secondary" size="sm">
            {t('people.invites.openSettings')}
          </ButtonLink>
        </div>
      )}

      <div
        role="group"
        aria-label={t('people.invites.filter')}
        className="inline-flex rounded-lg border border-border bg-surface p-1"
      >
        {FILTERS.map((f) => (
          <button
            key={f.value}
            type="button"
            aria-pressed={filter === f.value}
            onClick={() => setFilter(f.value)}
            className={
              filter === f.value
                ? 'h-11 rounded-md bg-accent-soft px-4 text-sm font-medium text-accent sm:h-8'
                : 'h-11 rounded-md px-4 text-sm text-muted transition-colors hover:text-text sm:h-8'
            }
          >
            {t(f.label)}
          </button>
        ))}
      </div>

      {body}

      <CreateInviteModal key={`c${create.key}`} open={create.open} onClose={create.hide} />
      {target && (
        <ConfirmDialog
          key={`r${revokeDialog.key}`}
          open={revokeDialog.open}
          onClose={revokeDialog.hide}
          danger
          title={t('people.invites.revokeTitle', { code: groupCode(target.code) })}
          message={t('people.invites.revokeMessage')}
          confirmLabel={t('people.invites.revoke')}
          onConfirm={() => confirmRevoke(target)}
        />
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------------------------

function InviteCard({
  invite,
  onRevoke,
  spaceTitle,
}: {
  invite: Invite;
  onRevoke: (i: Invite) => void;
  /** Tên không gian người đăng ký tự vào (null = không tìm thấy, vd. đã xoá vào thùng rác). */
  spaceTitle?: string | null;
}) {
  const copy = useCopy();
  const status = inviteStatus(invite);
  const role = toRole(invite.role);
  const active = status === 'active';
  const redemptions = [...invite.invite_redemptions].sort((a, b) =>
    b.redeemed_at.localeCompare(a.redeemed_at),
  );

  return (
    <li
      className={
        active
          ? 'rounded-xl border border-border bg-surface p-4'
          : 'rounded-xl border border-border bg-surface-2 p-4'
      }
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={
                active
                  ? 'font-mono text-base font-semibold tracking-wider text-text select-all'
                  : 'font-mono text-base font-semibold tracking-wider text-muted line-through select-all'
              }
            >
              {groupCode(invite.code)}
            </span>
            <Badge tone={STATUS_TONE[status]}>{t(STATUS_LABEL[status])}</Badge>
            <Badge tone={ROLE_TONE[role]}>{t(ROLE_LABEL[role])}</Badge>
            {invite.space_id && (
              <Badge icon={<FolderOpen className="size-3" aria-hidden="true" />}>
                {spaceTitle
                  ? t('members.invite.spaceBadge', { title: spaceTitle })
                  : t('members.invite.spaceUnknown')}
              </Badge>
            )}
          </div>
          <p className={invite.note ? 'text-sm text-text' : 'text-sm text-muted italic'}>
            {invite.note ?? t('people.invites.noNote')}
          </p>
          <p className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
            <span>
              {t('people.invites.uses', { used: invite.used_count, max: invite.max_uses })}
            </span>
            <span>
              {invite.expires_at
                ? t('people.invites.expires', { date: formatDate(invite.expires_at) })
                : t('people.invites.noExpiry')}
            </span>
          </p>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {active && (
            <>
              <Button
                variant="secondary"
                size="sm"
                icon={<Link2 className="size-4" aria-hidden="true" />}
                onClick={() => void copy(inviteLink(invite.code))}
              >
                {t('people.invites.copyLink')}
              </Button>
              <IconButton
                label={t('people.invites.copyCode')}
                icon={<Copy className="size-4" aria-hidden="true" />}
                variant="secondary"
                size="sm"
                onClick={() => void copy(invite.code)}
              />
            </>
          )}
          {/* Mã hết hạn / hết lượt vẫn cho thu hồi để đánh dấu dứt điểm; đã thu hồi thì ẩn nút. */}
          {status !== 'revoked' && (
            <Button variant="ghost" size="sm" onClick={() => onRevoke(invite)}>
              {t('people.invites.revoke')}
            </Button>
          )}
        </div>
      </div>

      {redemptions.length > 0 && (
        <div className="mt-3 border-t border-border pt-3">
          <p className="text-xs font-medium text-muted">{t('people.invites.usedBy')}</p>
          <ul className="mt-1 space-y-1">
            {redemptions.map((r) => (
              <li
                key={r.user_id}
                className="flex flex-wrap items-baseline gap-x-2 text-sm text-text"
              >
                <span className="font-medium">
                  {r.profiles?.display_name ?? t('people.invites.unknownUser')}
                </span>
                {r.profiles?.email && (
                  <span className="break-all text-muted">{r.profiles.email}</span>
                )}
                <time
                  dateTime={r.redeemed_at}
                  className="text-xs text-muted"
                  data-tooltip={formatDate(r.redeemed_at)}
                >
                  {formatRelative(r.redeemed_at)}
                </time>
              </li>
            ))}
          </ul>
        </div>
      )}
    </li>
  );
}
