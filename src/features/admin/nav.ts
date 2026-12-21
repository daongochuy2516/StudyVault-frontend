import {
  Activity,
  Bot,
  FolderKanban,
  History,
  LayoutDashboard,
  ScrollText,
  Settings,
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

export interface AdminNavEntry {
  id: string;
  to: string;
  labelKey: TranslationKey;
  /** Component icon (không phải element): AdminLayout tự gắn className. */
  icon: LucideIcon;
  need: NavNeed;
  /** Chỉ sáng khi đúng đường dẫn (trang Tổng quan là cha của mọi trang admin khác). */
  end?: boolean;
}

/** Thanh tab trang quản trị. Thêm mục mới = thêm một dòng (route khai báo ở router.tsx). */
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
    to: '/admin/spaces',
    labelKey: 'admin.nav.spaces',
    icon: FolderKanban,
    need: 'editor',
  },
  { id: 'users', to: '/admin/users', labelKey: 'admin.nav.users', icon: Users, need: 'admin' },
  {
    id: 'invites',
    to: '/admin/invites',
    labelKey: 'admin.nav.invites',
    icon: Ticket,
    need: 'admin',
  },
  {
    id: 'settings',
    to: '/admin/settings',
    labelKey: 'admin.nav.settings',
    icon: Settings,
    need: 'admin',
  },
  {
    id: 'prompts',
    to: '/admin/prompts',
    labelKey: 'prompts.nav',
    icon: ScrollText,
    need: 'admin',
  },
  { id: 'agent', to: '/admin/agent', labelKey: 'onboarding.nav', icon: Bot, need: 'editor' },
  { id: 'trash', to: '/admin/trash', labelKey: 'trash.nav', icon: Trash2, need: 'editor' },
  { id: 'audit', to: '/admin/audit', labelKey: 'audit.nav', icon: History, need: 'admin' },
  { id: 'status', to: '/admin/status', labelKey: 'ops.nav', icon: Activity, need: 'admin' },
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
