// Dọn dữ liệu cục bộ (localStorage) của người dùng trước trên cùng một máy (review bảo mật đóng
// Phase 6). Gọi mỗi khi biết danh tính hiện tại (AuthProvider), kể cả khi phiên bị gỡ lúc khởi động
// mà không có sự kiện đăng xuất nào app kịp thấy (refresh token bị thu hồi):
//   - Phiên làm quiz dở (sv:quiz:{itemId}) có chủ là một tài khoản khác → xoá. Phiên của khách giữ.
//   - Nháp nhập liệu / nháp bài học của biên tập viên (không ghi chủ) → xoá khi danh tính đổi từ
//     một phiên có uid sang danh tính khác (đăng xuất, đổi tài khoản). Danh tính đã thấy lần trước
//     lưu ở DEVICE_IDENTITY_KEY.
// Khoá được viết cứng ở đây (không import từ features/) để module này không kéo mã trình làm quiz /
// trình soạn vào chunk chính; identitySweep.test.ts kiểm chúng khớp hằng số của từng tính năng.

/** = SESSION_KEY_PREFIX (features/quiz/engine/persist.ts). */
export const QUIZ_SESSION_PREFIX = 'sv:quiz:';
/** = GUEST_OWNER (features/quiz/engine/persist.ts). */
export const GUEST = 'guest';
/** = DRAFT_KEY_PREFIX (import/draft.ts), LESSON_DRAFT_PREFIX (lesson/lessonDraft.ts). */
export const DRAFT_PREFIXES = ['sv:import:v1:', 'sv:lesson-draft:v1:'] as const;
export const DEVICE_IDENTITY_KEY = 'sv:device-identity:v1';

interface SweepStorage {
  readonly length: number;
  key(index: number): string | null;
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

/** Chủ của phiên quiz đã lưu: `owner`, thiếu = khách; không đọc được → null (để nguyên). */
function quizOwner(raw: string | null): string | null {
  if (raw === null) return null;
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== 'object' || parsed === null || !('session' in parsed)) return null;
    const owner = (parsed as { owner?: unknown }).owner;
    return typeof owner === 'string' && owner !== '' ? owner : GUEST;
  } catch {
    return null;
  }
}

/**
 * Dọn theo danh tính hiện tại: uid của phiên (tài khoản hoặc ẩn danh), hoặc GUEST khi không có
 * phiên nào. Trả số khoá đã xoá. Không bao giờ ném lỗi (storage bị chặn thì thôi).
 */
export function sweepLocalIdentityData(identity: string, storage: SweepStorage | null): number {
  if (!storage) return 0;
  try {
    const previous = storage.getItem(DEVICE_IDENTITY_KEY);
    const dropDrafts = previous !== null && previous !== GUEST && previous !== identity;
    const doomed: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const k = storage.key(i);
      if (!k) continue;
      if (k.startsWith(QUIZ_SESSION_PREFIX)) {
        const owner = quizOwner(storage.getItem(k));
        if (owner !== null && owner !== GUEST && owner !== identity) doomed.push(k);
      } else if (dropDrafts && DRAFT_PREFIXES.some((p) => k.startsWith(p))) {
        doomed.push(k);
      }
    }
    for (const k of doomed) storage.removeItem(k);
    if (previous !== identity) storage.setItem(DEVICE_IDENTITY_KEY, identity);
    return doomed.length;
  } catch {
    return 0;
  }
}

/** localStorage, null khi không có / bị chặn. */
export function browserLocalStorage(): SweepStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
