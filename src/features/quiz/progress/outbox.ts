// Hàng chờ các lượt nộp chưa gửi được (mất mạng) của một tài khoản, trong localStorage.
// Khoá theo userId: tài khoản khác dùng chung máy không gửi nhầm. Không thuộc dữ liệu của khách
// (isGuestDataKey không khớp), "Xoá toàn bộ dữ liệu" của khách không đụng tới.
import { z } from 'zod';
import type { AttemptPayload } from '../../../api/progress';
import { ApiError } from '../../../api/errors';
import type { StorageLike } from '../engine';

export const OUTBOX_KEY_PREFIX = 'sv:progress-outbox:v1:';
export const OUTBOX_MAX = 20;

export function outboxKey(userId: string): string {
  return `${OUTBOX_KEY_PREFIX}${userId}`;
}

const payloadSchema = z.object({
  quiz_id: z.string(),
  client_id: z.string(),
  mode: z.enum(['practice', 'exam']),
  final: z.boolean(),
  config: z.record(z.string(), z.unknown()),
  answers: z.array(
    z.object({
      q: z.string(),
      c: z.union([z.string(), z.array(z.string()), z.null()]),
      f: z.boolean().optional(),
    }),
  ),
  duration_s: z.number(),
  started_at: z.string(),
});

export function readOutbox(storage: StorageLike, userId: string): AttemptPayload[] {
  let raw: unknown;
  try {
    raw = JSON.parse(storage.getItem(outboxKey(userId)) ?? '[]');
  } catch {
    return [];
  }
  if (!Array.isArray(raw)) return [];
  // Từng mục một: một mục hỏng không làm mất cả hàng chờ.
  return raw.flatMap((entry) => {
    const r = payloadSchema.safeParse(entry);
    return r.success ? [r.data] : [];
  });
}

function writeOutbox(storage: StorageLike, userId: string, list: AttemptPayload[]): void {
  try {
    if (list.length === 0) storage.removeItem(outboxKey(userId));
    else storage.setItem(outboxKey(userId), JSON.stringify(list));
  } catch {
    // Hết dung lượng / bị chặn: bỏ qua, lượt này chỉ không được gửi lại.
  }
}

/** Thêm (hoặc thay mục cùng client_id); quá OUTBOX_MAX thì bỏ mục cũ nhất. */
export function pushOutbox(storage: StorageLike, userId: string, payload: AttemptPayload): void {
  const list = readOutbox(storage, userId).filter((p) => p.client_id !== payload.client_id);
  list.push(payload);
  writeOutbox(storage, userId, list.slice(-OUTBOX_MAX));
}

function removeFromOutbox(storage: StorageLike, userId: string, clientId: string): void {
  writeOutbox(
    storage,
    userId,
    readOutbox(storage, userId).filter((p) => p.client_id !== clientId),
  );
}

const PERMANENT_CODES = new Set(['not_found', 'invalid_input', 'too_large', 'forbidden']);

/**
 * Server đã từ chối hẳn (gửi lại cũng vậy), khác với mất mạng / lỗi tạm. `forbidden` gồm mọi lý do
 * ở detail (023: `exam_server_only` với lượt thi thử cũ của quiz chỉ thi, `mode_not_allowed:*`):
 * bỏ lượt đó thay vì kẹt cả hàng chờ. `rate_limited` là lỗi tạm: giữ, gửi lại lần sau.
 */
export function isPermanentError(error: unknown): boolean {
  return error instanceof ApiError && PERMANENT_CODES.has(error.code);
}

const flushing = new Set<string>();

/**
 * Gửi lần lượt các mục trong hàng chờ. Thành công hoặc bị từ chối hẳn thì bỏ mục đó; lỗi tạm
 * (mất mạng) thì dừng, giữ phần còn lại. Trả các client_id đã gửi thành công.
 */
export async function flushOutbox(
  storage: StorageLike,
  userId: string,
  send: (payload: AttemptPayload) => Promise<unknown>,
): Promise<string[]> {
  if (flushing.has(userId)) return [];
  flushing.add(userId);
  const sent: string[] = [];
  try {
    for (const payload of readOutbox(storage, userId)) {
      try {
        await send(payload);
        sent.push(payload.client_id);
      } catch (error) {
        if (!isPermanentError(error)) break;
      }
      removeFromOutbox(storage, userId, payload.client_id);
    }
  } finally {
    flushing.delete(userId);
  }
  return sent;
}
