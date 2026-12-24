import { ArrowLeft, Lock, MailWarning, UserX } from 'lucide-react';
import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { useAdminUsers, type AdminUser } from '../../../api/adminUsers';
import { errorMessage } from '../../../api/errors';
import { useUserProgress } from '../../../api/progress';
import {
  Badge,
  ButtonLink,
  EmptyState,
  LoadError,
  PageSkeleton,
  ScrollArea,
  cx,
} from '../../../components/ui';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import { formatDate, formatRelative } from '../../../lib/format';
import { ProgressOverview } from '../../progress/ProgressOverview';
import { groupCode, ROLE_LABEL, ROLE_TONE } from './format';

type UserTab = 'info' | 'progress';
const USER_TABS: readonly UserTab[] = ['info', 'progress'];
const TAB_LABELS: Record<UserTab, TranslationKey> = {
  info: 'people.user.tab.info',
  progress: 'people.user.tab.progress',
};

const toUserTab = (value: string | null): UserTab => (value === 'progress' ? 'progress' : 'info');

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-0.5 sm:flex-row sm:gap-4">
      <dt className="text-sm text-muted sm:w-40 sm:shrink-0">{label}</dt>
      <dd className="min-w-0 text-sm break-words text-text">{children}</dd>
    </div>
  );
}

function InfoPanel({ user }: { user: AdminUser }) {
  const seen = user.last_seen_at ?? user.last_sign_in_at;
  return (
    <dl className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <Field label={t('people.user.field.email')}>
        <span className="flex flex-wrap items-center gap-2">
          <span className="break-all">{user.email ?? t('people.users.noEmail')}</span>
          {user.email_confirmed === false && (
            <Badge tone="warning" icon={<MailWarning className="size-3" aria-hidden="true" />}>
              {t('people.users.unconfirmed')}
            </Badge>
          )}
        </span>
      </Field>
      <Field label={t('people.user.field.role')}>
        <Badge tone={ROLE_TONE[user.role]}>{t(ROLE_LABEL[user.role])}</Badge>
      </Field>
      <Field label={t('people.user.field.status')}>
        {user.disabled ? (
          <Badge tone="danger" icon={<Lock className="size-3" aria-hidden="true" />}>
            {t('people.users.locked')}
          </Badge>
        ) : (
          <Badge tone="success">{t('people.user.active')}</Badge>
        )}
      </Field>
      <Field label={t('people.user.field.lastSeen')}>
        {seen ? (
          <time dateTime={seen} data-tooltip={formatDate(seen)}>
            {formatRelative(seen)}
          </time>
        ) : (
          <span className="text-muted">{t('people.users.never')}</span>
        )}
      </Field>
      <Field label={t('people.user.field.created')}>{formatDate(user.created_at)}</Field>
      <Field label={t('people.user.field.invite')}>
        {user.invite_code ? (
          <span className="font-mono text-xs">{groupCode(user.invite_code)}</span>
        ) : (
          <span className="text-muted">{t('people.users.viaAdmin')}</span>
        )}
      </Field>
    </dl>
  );
}

function ProgressPanel({ userId }: { userId: string }) {
  const query = useUserProgress(userId);
  if (query.isPending) return <PageSkeleton variant="list" />;
  if (query.isError) {
    return (
      <LoadError
        message={errorMessage(query.error)}
        onRetry={() => void query.refetch()}
        retrying={query.isFetching}
      />
    );
  }
  return <ProgressOverview data={query.data} self={false} />;
}

/** /admin/users/:userId (P5-10b): thông tin người dùng và tab Tiến độ (D-20). Tab nằm trên URL. */
export default function AdminUserDetailPage() {
  const { userId = '' } = useParams();
  const usersQuery = useAdminUsers();
  const [params, setParams] = useSearchParams();
  const tab = toUserTab(params.get('tab'));
  const tabRefs = useRef<Partial<Record<UserTab, HTMLButtonElement | null>>>({});

  const back = (
    <Link
      to="/admin/users"
      className="inline-flex h-11 w-fit items-center gap-1 text-sm text-muted hover:text-text sm:h-auto"
    >
      <ArrowLeft className="size-4" aria-hidden="true" />
      {t('people.user.back')}
    </Link>
  );

  if (usersQuery.isPending) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <PageSkeleton variant="detail" />
      </div>
    );
  }
  if (usersQuery.isError) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <LoadError
          message={errorMessage(usersQuery.error)}
          onRetry={() => void usersQuery.refetch()}
          retrying={usersQuery.isFetching}
        />
      </div>
    );
  }
  const user = usersQuery.data.find((u) => u.id === userId);
  if (!user) {
    return (
      <div className="flex flex-col gap-4">
        {back}
        <EmptyState
          icon={<UserX className="size-6" aria-hidden="true" />}
          title={t('people.user.notFound')}
          body={t('people.user.notFoundBody')}
          action={
            <ButtonLink to="/admin/users" variant="secondary">
              {t('people.user.back')}
            </ButtonLink>
          }
        />
      </div>
    );
  }

  const setTab = (next: UserTab) => {
    setParams(
      (prev) => {
        const out = new URLSearchParams(prev);
        if (next === 'info') out.delete('tab');
        else out.set('tab', next);
        return out;
      },
      { replace: true },
    );
  };

  const onTabKey = (e: KeyboardEvent<HTMLButtonElement>) => {
    const idx = USER_TABS.indexOf(tab);
    const n = USER_TABS.length;
    let nextIdx: number | null = null;
    if (e.key === 'ArrowRight') nextIdx = (idx + 1) % n;
    else if (e.key === 'ArrowLeft') nextIdx = (idx - 1 + n) % n;
    else if (e.key === 'Home') nextIdx = 0;
    else if (e.key === 'End') nextIdx = n - 1;
    if (nextIdx === null) return;
    e.preventDefault();
    const next = USER_TABS[nextIdx];
    if (!next) return;
    setTab(next);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="flex flex-col gap-4">
      {back}
      <header className="flex min-w-0 flex-col gap-1">
        <p className="text-xs text-muted">{t('people.user.title')}</p>
        {/* AdminLayout đã có h1 "Quản trị": tên người dùng là h2. */}
        <h2 className="text-lg font-semibold break-words text-text sm:text-xl">
          {user.display_name}
        </h2>
        {user.email && <p className="text-sm break-all text-muted">{user.email}</p>}
      </header>

      <ScrollArea axis="x" rootClassName="-mx-4" className="overflow-x-auto px-4">
        <div
          role="tablist"
          aria-label={t('people.user.tabs')}
          className="flex min-w-max gap-1 border-b border-border"
        >
          {USER_TABS.map((id) => {
            const selected = id === tab;
            return (
              <button
                key={id}
                ref={(el) => {
                  tabRefs.current[id] = el;
                }}
                type="button"
                role="tab"
                id={`user-tab-${id}`}
                aria-selected={selected}
                aria-controls={selected ? `user-panel-${id}` : undefined}
                tabIndex={selected ? 0 : -1}
                onClick={() => setTab(id)}
                onKeyDown={onTabKey}
                className={cx(
                  '-mb-px inline-flex h-11 items-center whitespace-nowrap border-b-2 px-3 text-sm font-medium transition-colors sm:h-10',
                  selected
                    ? 'border-accent text-text'
                    : 'border-transparent text-muted hover:text-text',
                )}
              >
                {t(TAB_LABELS[id])}
              </button>
            );
          })}
        </div>
      </ScrollArea>

      <div
        role="tabpanel"
        id={`user-panel-${tab}`}
        aria-labelledby={`user-tab-${tab}`}
        className="pt-2"
      >
        {tab === 'info' ? <InfoPanel user={user} /> : <ProgressPanel userId={user.id} />}
      </div>
    </div>
  );
}
