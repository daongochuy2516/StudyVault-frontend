import { ChevronDown } from 'lucide-react';
import { useId, useState } from 'react';
import { NavLink } from 'react-router';
import { cx } from '../../components/ui';
import { t } from '../../i18n/t';
import { groupNav, type AdminNavEntry, type AdminNavGroup } from './nav';
import { readClosedGroups, writeClosedGroups } from './opsPrefs';

interface OpsNavProps {
  entries: readonly AdminNavEntry[];
  current: AdminNavEntry | undefined;
  /** Chỉ hiện icon, tên nằm trong tooltip (menu trái đã thu gọn). */
  rail?: boolean;
  onNavigate?: () => void;
}

/** Menu quản trị chia nhóm (D-62): dùng cho cả menu trái lẫn hộp menu trên điện thoại. */
export function OpsNav({ entries, current, rail = false, onNavigate }: OpsNavProps) {
  const baseId = useId();
  const [closed, setClosed] = useState<ReadonlySet<string>>(readClosedGroups);

  const toggle = (group: AdminNavGroup) => {
    const next = new Set(closed);
    if (next.has(group)) next.delete(group);
    else next.add(group);
    setClosed(next);
    writeClosedGroups(next);
  };

  return (
    <ul className="flex flex-col gap-1 p-2">
      {groupNav(entries).map((section) => {
        const links = section.entries.map((entry) => (
          <li key={entry.id}>
            <OpsLink entry={entry} rail={rail} nested={!!section.group} onNavigate={onNavigate} />
          </li>
        ));
        if (!section.group) return links;
        if (rail)
          return (
            <li key={section.group.id} className="mt-1 border-t border-border pt-2">
              <ul aria-label={t(section.group.labelKey)} className="flex flex-col gap-1">
                {links}
              </ul>
            </li>
          );
        const { id, labelKey } = section.group;
        const open = !closed.has(id);
        const holdsCurrent = current?.group === id;
        return (
          <li key={id} className="mt-1">
            <button
              type="button"
              aria-expanded={open}
              aria-controls={`${baseId}-${id}`}
              onClick={() => toggle(id)}
              className={cx(
                'flex h-11 w-full items-center justify-between rounded-lg px-3 text-left text-sm transition-colors hover:bg-surface-2 lg:h-8',
                holdsCurrent ? 'font-medium text-text' : 'text-muted',
              )}
            >
              {t(labelKey)}
              <ChevronDown
                className={cx('size-4 transition-transform', open ? null : '-rotate-90')}
                aria-hidden="true"
              />
            </button>
            <ul id={`${baseId}-${id}`} hidden={!open} className="mt-0.5 space-y-0.5">
              {links}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}

function OpsLink({
  entry,
  rail,
  nested,
  onNavigate,
}: {
  entry: AdminNavEntry;
  rail: boolean;
  nested: boolean;
  onNavigate?: () => void;
}) {
  const label = t(entry.labelKey);
  return (
    <NavLink
      to={entry.to}
      end={entry.end}
      onClick={onNavigate}
      aria-label={rail ? label : undefined}
      data-tooltip={rail ? label : undefined}
      className={({ isActive }) =>
        cx(
          'flex h-11 items-center gap-2.5 rounded-lg text-sm transition-colors lg:h-8',
          rail ? 'justify-center' : nested ? 'pl-5 pr-3' : 'px-3',
          isActive ? 'bg-accent-soft font-medium text-accent' : 'text-text hover:bg-surface-2',
        )
      }
    >
      <entry.icon className="size-4 shrink-0" aria-hidden="true" />
      {!rail && <span className="truncate">{label}</span>}
    </NavLink>
  );
}
