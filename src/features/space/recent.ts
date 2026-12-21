import { z } from 'zod';
import { useAuth } from '../../auth/AuthContext';

// "Tiếp tục học" ở trang chủ (09-ui-ux §3.1). Phase 5 lấy từ server; trước đó lưu trong
// localStorage của trình duyệt. Có hậu tố v1 để đổi định dạng sau này không phải đọc dữ liệu cũ.
// Tách theo danh tính: máy dùng chung thì người sau không thấy tên mục / không gian người trước
// đã mở (có thể thuộc không gian thành viên / mật khẩu / được mời).
const RECENT_PREFIX = 'sv:recent:v1';
/** Bản cũ chưa tách theo danh tính: chỉ còn để xoá. */
export const LEGACY_RECENT_KEY = RECENT_PREFIX;
const MAX_ENTRIES = 10;

const entrySchema = z.object({
  spaceSlug: z.string().min(1),
  spaceTitle: z.string(),
  itemSlug: z.string().min(1),
  itemTitle: z.string(),
  itemType: z.string(),
  visitedAt: z.number(),
});

export type RecentEntry = z.infer<typeof entrySchema>;

/**
 * Phạm vi lưu: id tài khoản thật, hoặc null = khách (gồm phiên ẩn danh mở khoá mật khẩu,
 * vì phiên đó có thể của bất kỳ ai dùng máy).
 */
export type RecentScope = string | null;

export function recentKey(scope: RecentScope): string {
  return `${RECENT_PREFIX}:${scope ?? 'guest'}`;
}

/**
 * Phạm vi của người đang dùng; undefined khi chưa đọc xong phiên (đừng đọc / ghi lúc đó,
 * kẻo ghi nhầm vào phạm vi khách).
 */
export function useRecentScope(): RecentScope | undefined {
  const { status, user, isAnonymous } = useAuth();
  if (status === 'loading') return undefined;
  // Mọi tài khoản thật (kể cả đang bị khoá) có ngăn riêng: không bao giờ ghi vào ngăn khách.
  return user && !isAnonymous ? user.id : null;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // Safari chế độ riêng tư / chặn cookie: truy cập localStorage có thể ném lỗi.
    return null;
  }
}

function dropLegacy(s: Storage) {
  try {
    s.removeItem(LEGACY_RECENT_KEY);
  } catch {
    // Bỏ qua: không xoá được thì lần sau thử lại.
  }
}

/** Đọc danh sách, mới nhất trước. Dữ liệu hỏng (người dùng sửa tay, bản cũ) bị bỏ qua từng dòng. */
export function readRecent(scope: RecentScope): RecentEntry[] {
  const s = storage();
  if (!s) return [];
  dropLegacy(s);
  const raw = s.getItem(recentKey(scope));
  if (!raw) return [];
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(parsed)) return [];
  const entries: RecentEntry[] = [];
  for (const value of parsed) {
    const r = entrySchema.safeParse(value);
    if (r.success) entries.push(r.data);
  }
  return entries.sort((a, b) => b.visitedAt - a.visitedAt).slice(0, MAX_ENTRIES);
}

/** Ghi một lượt mở mục: đưa lên đầu, bỏ bản trùng, giữ tối đa 10 dòng. */
export function recordRecent(
  scope: RecentScope,
  entry: Omit<RecentEntry, 'visitedAt'>,
  now = Date.now(),
): void {
  const s = storage();
  if (!s) return;
  const rest = readRecent(scope).filter(
    (e) => !(e.spaceSlug === entry.spaceSlug && e.itemSlug === entry.itemSlug),
  );
  const next = [{ ...entry, visitedAt: now }, ...rest].slice(0, MAX_ENTRIES);
  try {
    s.setItem(recentKey(scope), JSON.stringify(next));
  } catch {
    // Hết dung lượng: mất "gần đây" không ảnh hưởng gì khác.
  }
}
