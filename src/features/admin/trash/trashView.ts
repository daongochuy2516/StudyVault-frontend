// Hàm thuần của trang Thùng rác (015_trash, D-42).

/** Giá trị ?view= trên URL. 'items' là mặc định (không ghi lên URL). */
export type TrashView = 'items' | 'spaces';

export function toTrashView(value: string | null): TrashView {
  return value === 'spaces' ? 'spaces' : 'items';
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Số ngày (làm tròn lên) tới lúc bị xoá vĩnh viễn; 0 = đã quá hạn (chờ job dọn). */
export function daysLeft(purgeAt: string, now: Date = new Date()): number {
  const t = Date.parse(purgeAt);
  if (Number.isNaN(t)) return 0;
  return Math.max(0, Math.ceil((t - now.getTime()) / DAY_MS));
}

/** Chuẩn hoá ô slug khi khôi phục (như restore_* ở server: lower + btrim). */
export function normalizeRestoreSlug(value: string): string {
  return value.trim().toLowerCase();
}
