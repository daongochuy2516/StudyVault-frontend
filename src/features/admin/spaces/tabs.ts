import { createElement, type ComponentType } from 'react';
import type { Space } from '../../../api/spaces';
import type { TranslationKey } from '../../../i18n/vi';
import { AccessTab } from './AccessTab';
import { AssetsTab } from './AssetsTab';
import { DangerTab } from './DangerTab';
import { InfoTab } from './InfoTab';
import { ItemsTab } from './ItemsTab';
import { MembersTab } from './MembersTab';
import { AuditTab } from '../audit/AuditTab';
import { ViewsTab } from './ViewsTab';

/**
 * Quyền cần để thấy tab: 'edit' = sửa nội dung (biên tập viên cùng sửa trở lên); 'manage' = quản
 * lý không gian (truy cập, xoá: admin hoặc biên tập viên sở hữu). Có quyền 'manage' thì có 'edit'.
 * Quyền thật chặn ở Postgres; đây chỉ là chuyện hiển thị.
 */
export type SpaceTabNeed = 'edit' | 'manage';

export interface SpaceTabProps {
  space: Space;
}

export interface SpaceTab {
  /** Giá trị ?tab= trên URL. Tab đầu tiên là mặc định (không ghi lên URL). */
  id: string;
  labelKey: TranslationKey;
  Component: ComponentType<SpaceTabProps>;
  need: SpaceTabNeed;
  /** Tab nguy hiểm: rê chuột đổi sang màu danger. */
  tone?: 'danger';
}

function SpaceItemsTab({ space }: SpaceTabProps) {
  return createElement(ItemsTab, { spaceId: space.id });
}

function SpaceAssetsTab({ space }: SpaceTabProps) {
  return createElement(AssetsTab, { spaceId: space.id });
}

/** Các tab của trang sửa không gian, theo thứ tự hiển thị. Thêm tab = thêm một dòng. */
export const SPACE_TABS: readonly SpaceTab[] = [
  { id: 'info', labelKey: 'admin.tab.info', Component: InfoTab, need: 'edit' },
  { id: 'items', labelKey: 'admin.tab.items', Component: SpaceItemsTab, need: 'edit' },
  { id: 'assets', labelKey: 'lessonAdmin.tab.assets', Component: SpaceAssetsTab, need: 'edit' },
  // Biên tập viên cùng sửa thấy tab Truy cập nhưng mọi ô bị khoá (D-36: chỉ chủ / admin đổi).
  { id: 'access', labelKey: 'admin.tab.access', Component: AccessTab, need: 'edit' },
  { id: 'members', labelKey: 'members.tab', Component: MembersTab, need: 'edit' },
  { id: 'audit', labelKey: 'audit.tab', Component: AuditTab, need: 'edit' },
  { id: 'views', labelKey: 'ops.views.tab', Component: ViewsTab, need: 'edit' },
  {
    id: 'danger',
    labelKey: 'admin.tab.danger',
    Component: DangerTab,
    need: 'manage',
    tone: 'danger',
  },
];

export interface SpaceTabViewer {
  canEdit: boolean;
  canManage: boolean;
}

/** Tab người xem được thấy. Quyền 'manage' bao gồm 'edit'. */
export function visibleTabs<T extends { need: SpaceTabNeed }>(
  tabs: readonly T[],
  { canEdit, canManage }: SpaceTabViewer,
): T[] {
  return tabs.filter((x) => canManage || (x.need === 'edit' && canEdit));
}

/** Tab ứng với giá trị ?tab=; không có (hoặc không được thấy) thì tab đầu tiên. */
export function resolveTab<T extends { id: string }>(
  tabs: readonly T[],
  value: string | null,
): T | undefined {
  return tabs.find((x) => x.id === value) ?? tabs[0];
}
