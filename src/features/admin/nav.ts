import {
  Bot,
  EthernetPort,
  FolderKanban,
  History,
  LayoutDashboard,
  ScrollText,
  Settings,
  Sparkles,
  Ticket,
  Trash2,
  Users,
  type LucideIcon,
} from 'lucide-react';
import type { TranslationKey } from '../../i18n/vi';

/**
 * Ai thấy mục: 'admin' chỉ admin; 'editor' cả biên tập viên lẫn admin.
 * Quyền thật chặn ở Postgres (RLS) và guard của route; đây chỉ là chuyện hiển thị.
 */
export type NavNeed = 'admin' | 'editor';

export type AdminNavGroup = 'content' | 'ai' | 'accounts' | 'system';

export interface AdminNavEntry {
  id: string;
  group?: AdminNavGroup;
  to: string;
  labelKey: TranslationKey;
  /** Component icon (không phải element): OpsNav tự gắn className. */
  icon: LucideIcon;
  need: NavNeed;
  /** Chỉ sáng khi đúng đường dẫn (trang Tổng quan là cha của mọi trang admin khác). */
  end?: boolean;
}

export const NAV_GROUPS = [
  { id: 'content', labelKey: 'admin.nav.group.content' },
  { id: 'ai', labelKey: 'admin.nav.group.ai' },
  { id: 'accounts', labelKey: 'admin.nav.group.accounts' },
  { id: 'system', labelKey: 'admin.nav.group.system' },
] as const satisfies readonly { id: AdminNavGroup; labelKey: TranslationKey }[];

/**
 * Menu trái của khu quản trị (D-62). Thêm mục mới = thêm một dòng (route khai báo ở router.tsx),
 * đặt cạnh các mục cùng nhóm.
 */
export const ADMIN_NAV: readonly AdminNavEntry[] = [
  {
    id: 'overview',
    to: '/admin',
    labelKey: 'admin.nav.overview',
    icon: LayoutDashboard,
    need: 'admin',
    end: true,
  },
  {
    id: 'spaces',
    group: 'content',
    to: '/admin/spaces',
    labelKey: 'admin.nav.spaces',
    icon: FolderKanban,
    need: 'editor',
  },
  {
    id: 'trash',
    group: 'content',
    to: '/admin/trash',
    labelKey: 'trash.nav',
    icon: Trash2,
    need: 'editor',
  },
  {
    id: 'import',
    group: 'ai',
    to: '/admin/import',
    labelKey: 'import.open',
    icon: Sparkles,
    need: 'editor',
  },
  {
    id: 'agent',
    group: 'ai',
    to: '/admin/agent',
    labelKey: 'onboarding.nav',
    icon: Bot,
    need: 'editor',
  },
  {
    id: 'prompts',
    group: 'ai',
    to: '/admin/prompts',
    labelKey: 'prompts.nav',
    icon: ScrollText,
    need: 'admin',
  },
  {
    id: 'users',
    group: 'accounts',
    to: '/admin/users',
    labelKey: 'admin.nav.users',
    icon: Users,
    need: 'admin',
  },
  {
    id: 'invites',
    group: 'accounts',
    to: '/admin/invites',
    labelKey: 'admin.nav.invites',
    icon: Ticket,
    need: 'admin',
  },
  {
    id: 'settings',
    group: 'system',
    to: '/admin/settings',
    labelKey: 'admin.nav.settings',
    icon: Settings,
    need: 'admin',
  },
  {
    id: 'audit',
    group: 'system',
    to: '/admin/audit',
    labelKey: 'audit.nav',
    icon: History,
    need: 'admin',
  },
  {
    id: 'status',
    group: 'system',
    to: '/admin/status',
    labelKey: 'ops.nav',
    icon: EthernetPort,
    need: 'admin',
  },
];

export interface NavViewer {
  isAdmin: boolean;
  isEditor: boolean;
}

/** Mục người xem được thấy: admin thấy hết; biên tập viên chỉ thấy mục 'editor'. */
export function visibleNav<T extends { need: NavNeed }>(
  entries: readonly T[],
  { isAdmin, isEditor }: NavViewer,
): T[] {
  return entries.filter((e) => isAdmin || (e.need === 'editor' && isEditor));
}

/** Mục ứng với trang đang mở, kể cả trang con (/admin/spaces/:id → Không gian). */
export function currentEntry(
  entries: readonly AdminNavEntry[],
  pathname: string,
): AdminNavEntry | undefined {
  const path = pathname.replace(/\/+$/, '');
  return entries.find((e) => path === e.to || (!e.end && path.startsWith(`${e.to}/`)));
}

export interface NavSection {
  /** Không có = mục đứng riêng ở đầu menu (Tổng quan). */
  group?: (typeof NAV_GROUPS)[number];
  entries: AdminNavEntry[];
}

/** Gom mục theo nhóm, giữ thứ tự; nhóm không còn mục nào người xem được thấy thì bỏ. */
export function groupNav(entries: readonly AdminNavEntry[]): NavSection[] {
  const sections: NavSection[] = [
    { entries: entries.filter((e) => !e.group) },
    ...NAV_GROUPS.map((group) => ({ group, entries: entries.filter((e) => e.group === group.id) })),
  ];
  return sections.filter((s) => s.entries.length > 0);
}
