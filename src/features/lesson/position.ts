import { z } from 'zod';

// Nhớ vị trí đọc bài học trên máy này (P4-08), theo từng bài. Tài khoản thật còn đồng bộ lên
// server (useLessonProgress, P5-08); bản trên máy vẫn ghi để khách và lúc mất mạng cũng nhớ.
// Tách theo danh tính như "gần đây" (space/recent.ts): máy dùng chung thì người sau không thấy
// vị trí (tên mục) của người trước. Chỉ lưu id bài, slug heading và tỉ lệ đã cuộn.

const POSITION_PREFIX = 'sv:lesson-pos:v1';
/** Giữ tối đa chừng này bài gần nhất cho mỗi danh tính. */
export const MAX_POSITIONS = 50;

export interface ReadingPosition {
  /** Slug của heading gần nhất phía trên (khớp `toc` / id `h-<slug>`). */
  heading?: string;
  /** Tỉ lệ đã cuộn qua bài, 0–1. */
  ratio?: number;
}

const entrySchema = z.object({
  heading: z.string().max(200).optional(),
  ratio: z.number().min(0).max(1).optional(),
  at: z.number(),
});
const storeSchema = z.record(z.string(), entrySchema);
type Store = z.infer<typeof storeSchema>;

/** null = khách (kể cả phiên ẩn danh mở khoá mật khẩu). */
export type PositionScope = string | null;

export function positionKey(scope: PositionScope): string {
  return `${POSITION_PREFIX}:${scope ?? 'guest'}`;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function readStore(scope: PositionScope): Store {
  try {
    const raw = storage()?.getItem(positionKey(scope));
    if (!raw) return {};
    const parsed = storeSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

export function readLocalPosition(scope: PositionScope, itemId: string): ReadingPosition | null {
  const entry = readStore(scope)[itemId];
  if (!entry) return null;
  const out: ReadingPosition = {};
  if (entry.heading !== undefined) out.heading = entry.heading;
  if (entry.ratio !== undefined) out.ratio = entry.ratio;
  return out;
}

export function writeLocalPosition(
  scope: PositionScope,
  itemId: string,
  position: ReadingPosition,
  now = Date.now(),
): void {
  const store = readStore(scope);
  store[itemId] = { ...normalizePosition(position), at: now };
  // Bỏ các bài cũ nhất khi vượt giới hạn.
  const ids = Object.keys(store);
  if (ids.length > MAX_POSITIONS) {
    ids
      .sort((a, b) => (store[a]?.at ?? 0) - (store[b]?.at ?? 0))
      .slice(0, ids.length - MAX_POSITIONS)
      .forEach((id) => delete store[id]);
  }
  try {
    storage()?.setItem(positionKey(scope), JSON.stringify(store));
  } catch {
    // Hết chỗ / chặn lưu trữ: không nhớ được, không sao.
  }
}

export function clearLocalPosition(scope: PositionScope, itemId: string): void {
  const store = readStore(scope);
  if (!(itemId in store)) return;
  delete store[itemId];
  try {
    storage()?.setItem(positionKey(scope), JSON.stringify(store));
  } catch {
    // bỏ qua
  }
}

export function normalizePosition(position: ReadingPosition): ReadingPosition {
  const out: ReadingPosition = {};
  if (position.heading) out.heading = Array.from(position.heading).slice(0, 200).join('');
  if (position.ratio !== undefined && Number.isFinite(position.ratio)) {
    out.ratio = Math.round(clamp01(position.ratio) * 1000) / 1000;
  }
  return out;
}

export function clamp01(n: number): number {
  return n < 0 ? 0 : n > 1 ? 1 : n;
}

/**
 * Tỉ lệ đã đọc của bài: 0 khi đầu bài chạm đỉnh khung nhìn, 1 khi cuối bài chạm đáy. Bài ngắn hơn
 * khung nhìn = 1. `top` là toạ độ đầu bài so với đỉnh khung nhìn (getBoundingClientRect().top).
 */
export function readingRatio(top: number, height: number, viewport: number): number {
  const scrollable = height - viewport;
  if (scrollable <= 0) return 1;
  // `+ 0` đổi -0 thành 0.
  return clamp01(-top / scrollable) + 0;
}

/** Vị trí đáng hỏi "Đọc tiếp?": đã qua đầu bài một chút và chưa tới cuối. */
export function worthResuming(position: ReadingPosition | null | undefined): boolean {
  if (!position) return false;
  if (position.ratio === undefined) return Boolean(position.heading);
  return position.ratio > 0.02 && position.ratio < 0.98;
}
