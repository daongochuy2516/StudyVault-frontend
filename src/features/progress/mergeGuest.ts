// Gộp câu sai của khách (localStorage) lên tài khoản khi đăng nhập (P5-05). Hàm thuần + đọc/ghi
// "Để sau" trong localStorage. Giới hạn khớp import_guest_progress (010_progress.sql).
import { z } from 'zod';
import type { GuestImportPayload } from '../../api/progress';
import type { GuestProgress, StorageLike } from '../quiz/engine';

export const MERGE_MAX_QUIZZES = 200;
export const MERGE_MAX_IDS = 10_000;
/** Record<userId, fingerprint> của dữ liệu khách mà người dùng đã bấm "Để sau". */
export const MERGE_DISMISSED_KEY = 'sv:merge-dismissed:v1';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Câu sai của khách theo quiz, chỉ id dạng uuid (dữ liệu cũ / sao lưu hỏng bị bỏ), không trùng. */
export function guestWrongEntries(progress: GuestProgress): [string, string[]][] {
  const out: [string, string[]][] = [];
  for (const [quizId, ids] of Object.entries(progress.wrong)) {
    if (!UUID.test(quizId)) continue;
    const clean = [...new Set(ids.filter((id) => UUID.test(id)))];
    if (clean.length > 0) out.push([quizId, clean]);
  }
  return out.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
}

export function guestWrongCount(progress: GuestProgress): number {
  return guestWrongEntries(progress).reduce((n, [, ids]) => n + ids.length, 0);
}

/**
 * Chia câu sai của khách thành các lần gọi import_guest_progress: mỗi lần ≤ 200 quiz và ≤ 10 000 id.
 * Một quiz quá 10 000 câu sai thì tách sang nhiều lần (server gộp theo câu, gọi lại vô hại).
 */
export function buildGuestImport(progress: GuestProgress): GuestImportPayload[] {
  const chunks: GuestImportPayload[] = [];
  let current: GuestImportPayload['quizzes'] = [];
  let ids = 0;
  const flush = () => {
    if (current.length > 0) chunks.push({ quizzes: current });
    current = [];
    ids = 0;
  };
  for (const [quizId, wrong] of guestWrongEntries(progress)) {
    let rest = wrong;
    while (rest.length > 0) {
      if (current.length >= MERGE_MAX_QUIZZES || ids >= MERGE_MAX_IDS) flush();
      const take = rest.slice(0, MERGE_MAX_IDS - ids);
      current.push({ quiz_id: quizId, wrong: take });
      ids += take.length;
      rest = rest.slice(take.length);
    }
  }
  flush();
  return chunks;
}

/**
 * Bỏ khỏi dữ liệu khách câu sai của các quiz server đã nhận (`imported_quiz_ids`). Quiz bị bỏ qua
 * (tài khoản chưa xem được, vd. không gian mật khẩu mở bằng phiên khách) giữ nguyên trên trình
 * duyệt, không mất. So uuid không phân biệt hoa thường.
 */
export function dropImportedWrong(
  progress: GuestProgress,
  importedQuizIds: Iterable<string>,
): GuestProgress {
  const drop = new Set([...importedQuizIds].map((id) => id.toLowerCase()));
  const wrong = Object.fromEntries(
    Object.entries(progress.wrong).filter(([quizId]) => !drop.has(quizId.toLowerCase())),
  );
  return { ...progress, wrong };
}

/** Số câu sai của khách thuộc các quiz đã nhận (để báo "Đã đưa N câu"). */
export function importedWrongCount(
  progress: GuestProgress,
  importedQuizIds: Iterable<string>,
): number {
  const keep = new Set([...importedQuizIds].map((id) => id.toLowerCase()));
  return guestWrongEntries(progress)
    .filter(([quizId]) => keep.has(quizId.toLowerCase()))
    .reduce((n, [, ids]) => n + ids.length, 0);
}

/** djb2 trên chuỗi: đủ để biết dữ liệu khách có đổi không, không dùng cho bảo mật. */
function djb2(text: string): string {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/** Dấu vân tay của tập câu sai: số câu + băm các cặp quiz:câu đã sắp. */
export function fingerprint(progress: GuestProgress): string {
  const pairs: string[] = [];
  for (const [quizId, ids] of guestWrongEntries(progress)) {
    for (const id of ids) pairs.push(`${quizId}:${id}`);
  }
  pairs.sort();
  return `${pairs.length}-${djb2(pairs.join(','))}`;
}

const dismissedSchema = z.record(z.string(), z.string());

function readDismissed(storage: StorageLike): Record<string, string> {
  try {
    const parsed = dismissedSchema.safeParse(
      JSON.parse(storage.getItem(MERGE_DISMISSED_KEY) ?? '{}'),
    );
    return parsed.success ? parsed.data : {};
  } catch {
    return {};
  }
}

export function isDismissed(storage: StorageLike, userId: string, print: string): boolean {
  return readDismissed(storage)[userId] === print;
}

export function dismiss(storage: StorageLike, userId: string, print: string): void {
  const next = { ...readDismissed(storage), [userId]: print };
  try {
    storage.setItem(MERGE_DISMISSED_KEY, JSON.stringify(next));
  } catch {
    // Bị chặn / đầy: lần sau hỏi lại, không sao.
  }
}
