import { z } from 'zod';
import { OFFLINE_MAX_AGE_MS } from './quizCache';
import type { OfflineStore } from './store';

/*
  Đáp án được mở sau khi nộp bài thi chấm trên máy chủ (batch E, D-51), lưu để xem lại / kho đáp án
  khi mất mạng. Luật:
  - Bảng `reveals` của kho offline, key `${danh tính}:${quiz_id}:${session_id}` (danh tính như
    quizCache.ts: uid phiên hoặc 'guest'). Người này không đọc được bản của người kia trên cùng máy.
  - Chỉ ghi đúng những gì server đã trả sau khi nộp (exam_result / get_exam_review / kho đáp án):
    đáp án + lời giải của các câu được mở và ref ảnh lời giải. Không bao giờ có đáp án chưa mở.
  - Mỗi danh tính giữ tối đa 50 phiên (LRU theo lần dùng gần nhất). Bản không dùng quá 30 ngày
    (như bản lưu quiz) bị bỏ khi đọc. Bản của phiên khách (có `secret`) bị bỏ 12 giờ sau lúc nộp
    (`gradedAt` = submitted_at của server; thiếu thì lần ghi đầu), dù vẫn đang dùng: server xoá
    phiên khách 12 giờ sau khi tạo (prune_exam_data, 023), máy không giữ lâu hơn. Bản đã quá hạn
    bị bỏ thì ghi lại (hỏi lại server trước lượt dọn hằng giờ) cũng không sống lại: tuổi tính từ
    lúc nộp chứ không từ lần ghi. Xoá khi phiên đăng xuất, hoặc khi khách "Xoá toàn bộ dữ liệu".
  - Đọc ra qua zod (dữ liệu trong IndexedDB coi như dữ liệu ngoài).
*/

export const REVEAL_MAX_ENTRIES = 50;
/** Tuổi tối đa của bản lưu phiên khách, tính từ lúc nộp (khớp guest_keep_h của 023). */
export const GUEST_REVEAL_MAX_AGE_MS = 12 * 60 * 60 * 1000;

const keyEntrySchema = z.object({
  q: z.string(),
  answer: z.union([z.string(), z.array(z.string())]),
  explanation_md: z.string().nullable(),
});

const assetSchema = z.object({ name: z.string(), storage_path: z.string() });

const revealRecordSchema = z.object({
  quizId: z.string(),
  sessionId: z.string(),
  /** Khách: bí mật của phiên, để hỏi lại get_exam_review khi công tắc đổi. */
  secret: z.string().optional(),
  /** Công tắc lúc lấy bản này. false = chưa có đáp án nào (vẫn giữ để hỏi lại sau). */
  reveal: z.boolean(),
  key: z.array(keyEntrySchema),
  assets: z.array(assetSchema),
  savedAt: z.number(),
  usedAt: z.number(),
});
export type RevealRecord = z.infer<typeof revealRecordSchema>;
export type RevealKeyEntry = z.infer<typeof keyEntrySchema>;

export type RevealInput = Omit<RevealRecord, 'savedAt' | 'usedAt'> & {
  /** Lúc nộp theo server (ms, submitted_at): mốc tuổi của bản khách. Không lưu riêng. */
  gradedAt?: number;
};

export interface RevealStore {
  put(identity: string, input: RevealInput): Promise<void>;
  get(identity: string, quizId: string, sessionId: string): Promise<RevealRecord | null>;
  /** Mọi phiên đã lưu của một quiz (mới dùng trước). */
  listQuiz(identity: string, quizId: string): Promise<RevealRecord[]>;
  /** Bỏ bản của một phiên (vd. server báo phiên khách không còn). */
  remove(identity: string, quizId: string, sessionId: string): Promise<void>;
  clearIdentity(identity: string): Promise<void>;
  /** Xoá bản của mọi danh tính khác `identity` (bản của khách giữ lại), như quizCache. */
  clearOthers(identity: string): Promise<void>;
}

const GUEST_PREFIX = 'guest:';

export function revealKey(identity: string, quizId: string, sessionId: string): string {
  return `${identity}:${quizId}:${sessionId}`;
}

export function createRevealStore(store: OfflineStore, now: () => number = Date.now): RevealStore {
  const prefix = (identity: string) => `${identity}:`;
  // Máy dùng chung: đáp án / lời giải / bí mật phiên khách không nằm mãi trên máy. Phiên khách
  // (có bí mật): 12 giờ từ lúc nộp như ở server, không gia hạn khi dùng.
  const expired = (rec: RevealRecord) =>
    rec.secret !== undefined
      ? now() - rec.savedAt > GUEST_REVEAL_MAX_AGE_MS
      : now() - rec.usedAt > OFFLINE_MAX_AGE_MS;

  async function records(keyPrefix: string): Promise<[string, RevealRecord][]> {
    const out: [string, RevealRecord][] = [];
    const broken: string[] = [];
    for (const [key, value] of await store.entries('reveals', keyPrefix)) {
      const parsed = revealRecordSchema.safeParse(value);
      if (parsed.success && !expired(parsed.data)) out.push([key, parsed.data]);
      else broken.push(key);
    }
    if (broken.length > 0) await store.delete('reveals', broken);
    return out;
  }

  async function prune(identity: string): Promise<void> {
    // Đếm bằng key (không đọc value) để lần ghi thường không phải đọc cả bảng.
    if ((await store.keys('reveals', prefix(identity))).length <= REVEAL_MAX_ENTRIES) return;
    const all = await records(prefix(identity));
    const drop = [...all]
      .sort((a, b) => b[1].usedAt - a[1].usedAt)
      .slice(REVEAL_MAX_ENTRIES)
      .map(([key]) => key);
    await store.delete('reveals', drop);
  }

  return {
    async put(identity, { gradedAt, ...input }) {
      const t = now();
      const key = revealKey(identity, input.quizId, input.sessionId);
      const old = revealRecordSchema.safeParse(await store.get('reveals', key));
      // Mốc của bản khách: lúc nộp theo server (không muộn hơn giờ máy, phòng lệch đồng hồ).
      const anchor =
        input.secret !== undefined && gradedAt !== undefined && Number.isFinite(gradedAt)
          ? Math.min(gradedAt, t)
          : t;
      const record: RevealRecord = {
        ...input,
        savedAt: old.success ? Math.min(old.data.savedAt, anchor) : anchor,
        usedAt: t,
      };
      if (expired(record)) {
        // Quá hạn ngay khi ghi (server chưa kịp dọn): không lưu lại.
        await store.delete('reveals', [key]);
        return;
      }
      await store.put('reveals', key, record);
      await prune(identity);
    },

    async get(identity, quizId, sessionId) {
      const key = revealKey(identity, quizId, sessionId);
      const parsed = revealRecordSchema.safeParse(await store.get('reveals', key));
      if (!parsed.success) return null;
      if (expired(parsed.data)) {
        await store.delete('reveals', [key]);
        return null;
      }
      const record = { ...parsed.data, usedAt: now() };
      try {
        await store.put('reveals', key, record);
      } catch {
        /* đánh dấu vừa dùng là phụ */
      }
      return record;
    },

    async listQuiz(identity, quizId) {
      return (await records(`${prefix(identity)}${quizId}:`))
        .map(([, rec]) => rec)
        .filter((rec) => rec.quizId === quizId)
        .sort((a, b) => b.usedAt - a.usedAt);
    },

    async remove(identity, quizId, sessionId) {
      await store.delete('reveals', [revealKey(identity, quizId, sessionId)]);
    },

    async clearIdentity(identity) {
      await store.delete('reveals', await store.keys('reveals', prefix(identity)));
    },

    async clearOthers(identity) {
      const keep = [prefix(identity), GUEST_PREFIX];
      const doomed = (await store.keys('reveals', '')).filter(
        (k) => !keep.some((p) => k.startsWith(p)),
      );
      if (doomed.length > 0) await store.delete('reveals', doomed);
    },
  };
}
