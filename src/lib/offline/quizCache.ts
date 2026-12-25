import { z } from 'zod';
import type { OfflineStore } from './store';

/*
  Quiz đã mở, lưu để làm lại khi mất mạng (P6-20, D-40). Luật:
  - Key `${danh tính}:${itemId}` (bảng quizzes), `${danh tính}:${slug}` (bảng access). Danh tính
    = uid phiên (tài khoản hoặc phiên ẩn danh đã mở khoá) hoặc 'guest' khi không có phiên. Người
    này không bao giờ đọc được bản của người kia trên cùng máy.
  - Ghi sau mỗi lần get_quiz_content thành công (đã qua RLS), kèm space_access và slug mục → item.
    Bản ghi định dạng 2 (batch E, D-51): nội dung đúng như server trả (`practice` có đáp án, hoặc
    `setup` của quiz chỉ thi, không có đề: D-74). Bản khác (get_quiz cũ; `questions` = đề của quiz chỉ
    thi, frontend trước D-74) bị xoá khi đọc tới; `purgeExamPapers` xoá hết bản `questions`.
  - Chỉ đọc khi gọi mạng thất bại. Quiz đọc ra được parse lại bằng zod ở src/api.
  - Mỗi danh tính giữ tối đa 20 quiz, mỗi bản tối đa 30 ngày (LRU theo lần dùng gần nhất).
  - Xoá khi server báo not_found / forbidden / need_password, và khi phiên đăng xuất.
*/

export const OFFLINE_MAX_ENTRIES = 20;
export const OFFLINE_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000;
export const GUEST_IDENTITY = 'guest';

/** uid của phiên, hoặc 'guest' khi không có phiên nào. */
export function identityOf(uid: string | null | undefined): string {
  return uid || GUEST_IDENTITY;
}

export function offlineKey(identity: string, id: string): string {
  return `${identity}:${id}`;
}

export function normalizeSlug(slug: string): string {
  return slug.trim().toLowerCase();
}

const itemMetaSchema = z.object({
  itemId: z.string(),
  itemSlug: z.string(),
  title: z.string(),
  summary: z.string().nullable(),
  isDraft: z.boolean(),
  cachedAt: z.number(),
  usedAt: z.number(),
  /** Quiz chỉ thi: bản lưu không có đề, chỉ để mở lại trang khi đang thi dở (D-74). */
  examOnly: z.boolean().optional(),
});
export type CachedItemMeta = z.infer<typeof itemMetaSchema>;

const accessRecordSchema = z.object({
  spaceSlug: z.string(),
  access: z.unknown(),
  cachedAt: z.number(),
  items: z.record(z.string(), itemMetaSchema),
});
type AccessRecord = z.infer<typeof accessRecordSchema>;

/** Định dạng bản ghi quiz hiện tại (2 = get_quiz_content theo chế độ). */
export const QUIZ_RECORD_FORMAT = 2;

export type CachedQuizMode = 'practice' | 'setup';

const quizRecordSchema = z.object({
  format: z.literal(QUIZ_RECORD_FORMAT),
  /** Chế độ get_quiz_content của `quiz`. */
  mode: z.enum(['practice', 'setup']),
  quiz: z.unknown(),
  spaceSlug: z.string(),
  itemSlug: z.string(),
  itemId: z.string(),
  title: z.string(),
  summary: z.string().nullable(),
  isDraft: z.boolean(),
  spaceAccess: z.unknown(),
  cachedAt: z.number(),
  quizUpdatedAt: z.string(),
});
export type QuizRecord = z.infer<typeof quizRecordSchema>;

export interface SaveQuizInput {
  identity: string;
  itemId: string;
  itemSlug: string;
  spaceSlug: string;
  title: string;
  summary: string | null;
  isDraft: boolean;
  /** Nội dung vừa nhận từ get_quiz_content (đã parse), đúng như server trả. */
  quiz: unknown;
  /** Chế độ đã xin: `practice` (có đáp án) hoặc `setup` (quiz chỉ thi, không có đề). */
  mode: CachedQuizMode;
  quizUpdatedAt: string;
  /** Kết quả space_access lúc mở (đã parse, reason 'ok'). */
  spaceAccess: unknown;
}

export interface CachedAccess {
  access: unknown;
  cachedAt: number;
  items: CachedItemMeta[];
}

/** Mọi quiz đã lưu của một không gian (danh sách offline). */
export interface CachedSpace extends CachedAccess {
  spaceSlug: string;
}

export interface QuizCache {
  save(input: SaveQuizInput): Promise<void>;
  /**
   * Mọi không gian có quiz còn hạn của danh tính này, không gian dùng gần nhất trước. Không kể quiz chỉ
   * thi: mất mạng thì không bắt đầu được (D-74).
   */
  listSpaces(identity: string): Promise<CachedSpace[]>;
  readQuiz(identity: string, itemId: string): Promise<QuizRecord | null>;
  readAccess(identity: string, spaceSlug: string): Promise<CachedAccess | null>;
  findItem(identity: string, spaceSlug: string, itemSlug: string): Promise<CachedItemMeta | null>;
  purgeQuiz(identity: string, itemId: string): Promise<void>;
  purgeSpace(identity: string, spaceSlug: string): Promise<void>;
  clearIdentity(identity: string): Promise<void>;
  /**
   * Xoá bản lưu của mọi danh tính khác `identity` (bản của khách giữ lại): phiên của người trước bị
   * gỡ mà app không thấy sự kiện đăng xuất (refresh token bị thu hồi lúc khởi động, phiên bị thay).
   */
  clearOthers(identity: string): Promise<void>;
  /** Xoá đề quiz chỉ thi do bản frontend trước D-74 lưu (chế độ `questions`), của mọi danh tính. */
  purgeExamPapers(): Promise<void>;
}

function parseOr<T>(schema: z.ZodType<T>, value: unknown): T | null {
  const parsed = schema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function createQuizCache(store: OfflineStore, now: () => number = Date.now): QuizCache {
  const expired = (cachedAt: number) => now() - cachedAt > OFFLINE_MAX_AGE_MS;
  const prefix = (identity: string) => `${identity}:`;

  async function readAccessRecord(identity: string, slug: string): Promise<AccessRecord | null> {
    return parseOr(accessRecordSchema, await store.get('access', offlineKey(identity, slug)));
  }

  async function accessRecords(identity: string): Promise<[string, AccessRecord][]> {
    const out: [string, AccessRecord][] = [];
    const broken: string[] = [];
    for (const [key, value] of await store.entries('access', prefix(identity))) {
      const rec = parseOr(accessRecordSchema, value);
      if (rec) out.push([key, rec]);
      else broken.push(key);
    }
    if (broken.length > 0) await store.delete('access', broken);
    return out;
  }

  async function writeAccess(key: string, rec: AccessRecord): Promise<void> {
    if (Object.keys(rec.items).length === 0) await store.delete('access', [key]);
    else await store.put('access', key, rec);
  }

  /** Giữ 20 quiz dùng gần nhất trong 30 ngày của một danh tính; dọn bản mồ côi / hỏng. */
  async function prune(identity: string): Promise<void> {
    const records = await accessRecords(identity);
    const metas = records.flatMap(([key, rec]) =>
      Object.values(rec.items).map((meta) => ({ key, meta })),
    );
    const keep = new Set(
      metas
        .filter(({ meta }) => !expired(meta.cachedAt))
        .sort((a, b) => b.meta.usedAt - a.meta.usedAt)
        .slice(0, OFFLINE_MAX_ENTRIES)
        .map(({ meta }) => meta.itemId),
    );
    for (const [key, rec] of records) {
      const items = Object.fromEntries(
        Object.entries(rec.items).filter(([, meta]) => keep.has(meta.itemId)),
      );
      if (Object.keys(items).length !== Object.keys(rec.items).length) {
        await writeAccess(key, { ...rec, items });
      }
    }
    const quizKeys = await store.keys('quizzes', prefix(identity));
    const drop = quizKeys.filter((k) => !keep.has(k.slice(prefix(identity).length)));
    await store.delete('quizzes', drop);
  }

  async function forgetItem(identity: string, itemId: string): Promise<void> {
    await store.delete('quizzes', [offlineKey(identity, itemId)]);
    for (const [key, rec] of await accessRecords(identity)) {
      const items = Object.fromEntries(
        Object.entries(rec.items).filter(([, meta]) => meta.itemId !== itemId),
      );
      if (Object.keys(items).length !== Object.keys(rec.items).length) {
        await writeAccess(key, { ...rec, items });
      }
    }
  }

  return {
    async save(input) {
      const t = now();
      const spaceSlug = normalizeSlug(input.spaceSlug);
      const record: QuizRecord = {
        format: QUIZ_RECORD_FORMAT,
        mode: input.mode,
        quiz: input.quiz,
        spaceSlug,
        itemSlug: input.itemSlug,
        itemId: input.itemId,
        title: input.title,
        summary: input.summary,
        isDraft: input.isDraft,
        spaceAccess: input.spaceAccess,
        cachedAt: t,
        quizUpdatedAt: input.quizUpdatedAt,
      };
      await store.put('quizzes', offlineKey(input.identity, input.itemId), record);

      const key = offlineKey(input.identity, spaceSlug);
      const old = await readAccessRecord(input.identity, spaceSlug);
      // Mục đổi slug: bỏ dòng cũ trỏ cùng item để slug cũ không còn mở được bản lưu.
      const items = Object.fromEntries(
        Object.entries(old?.items ?? {}).filter(([, meta]) => meta.itemId !== input.itemId),
      );
      items[input.itemSlug] = {
        itemId: input.itemId,
        itemSlug: input.itemSlug,
        title: input.title,
        summary: input.summary,
        isDraft: input.isDraft,
        cachedAt: t,
        usedAt: t,
        ...(input.mode === 'setup' ? { examOnly: true } : {}),
      };
      await store.put('access', key, {
        spaceSlug,
        access: input.spaceAccess,
        cachedAt: t,
        items,
      } satisfies AccessRecord);
      await prune(input.identity);
    },

    async readQuiz(identity, itemId) {
      const key = offlineKey(identity, itemId);
      const rec = parseOr(quizRecordSchema, await store.get('quizzes', key));
      if (!rec || expired(rec.cachedAt)) {
        await forgetItem(identity, itemId);
        return null;
      }
      // Đánh dấu vừa dùng (LRU). Lỗi ghi không làm hỏng lần đọc.
      try {
        const access = await readAccessRecord(identity, rec.spaceSlug);
        const meta = access && Object.values(access.items).find((m) => m.itemId === itemId);
        if (access && meta) {
          await store.put('access', offlineKey(identity, rec.spaceSlug), {
            ...access,
            items: { ...access.items, [meta.itemSlug]: { ...meta, usedAt: now() } },
          } satisfies AccessRecord);
        }
      } catch {
        /* bỏ qua */
      }
      return rec;
    },

    async readAccess(identity, spaceSlug) {
      const rec = await readAccessRecord(identity, normalizeSlug(spaceSlug));
      if (!rec) return null;
      const items = Object.values(rec.items).filter((m) => !expired(m.cachedAt));
      if (items.length === 0) return null;
      return { access: rec.access, cachedAt: rec.cachedAt, items };
    },

    async listSpaces(identity) {
      const out: CachedSpace[] = [];
      for (const [, rec] of await accessRecords(identity)) {
        const items = Object.values(rec.items)
          .filter((m) => !expired(m.cachedAt) && !m.examOnly)
          .sort((a, b) => b.usedAt - a.usedAt);
        if (items.length === 0) continue;
        out.push({
          spaceSlug: rec.spaceSlug,
          access: rec.access,
          cachedAt: rec.cachedAt,
          items,
        });
      }
      // items đã xếp mới nhất trước và không rỗng: items[0] là lần dùng gần nhất của không gian.
      return out.sort((a, b) => b.items[0]!.usedAt - a.items[0]!.usedAt);
    },

    async findItem(identity, spaceSlug, itemSlug) {
      const rec = await readAccessRecord(identity, normalizeSlug(spaceSlug));
      // Slug lấy từ URL: chỉ đọc thuộc tính riêng ('constructor', 'toString'… không phải mục).
      if (!rec || !Object.hasOwn(rec.items, itemSlug)) return null;
      const meta = rec.items[itemSlug]!;
      return !expired(meta.cachedAt) ? meta : null;
    },

    purgeQuiz: forgetItem,

    async purgeSpace(identity, spaceSlug) {
      const key = offlineKey(identity, normalizeSlug(spaceSlug));
      const rec = await readAccessRecord(identity, normalizeSlug(spaceSlug));
      if (rec) {
        await store.delete(
          'quizzes',
          Object.values(rec.items).map((m) => offlineKey(identity, m.itemId)),
        );
      }
      await store.delete('access', [key]);
    },

    async clearIdentity(identity) {
      for (const name of ['quizzes', 'access'] as const) {
        await store.delete(name, await store.keys(name, prefix(identity)));
      }
    },
    async clearOthers(identity) {
      const keep = [prefix(identity), prefix(GUEST_IDENTITY)];
      for (const name of ['quizzes', 'access'] as const) {
        const doomed = (await store.keys(name, '')).filter(
          (k) => !keep.some((p) => k.startsWith(p)),
        );
        if (doomed.length > 0) await store.delete(name, doomed);
      }
    },
    async purgeExamPapers() {
      for (const key of await store.keys('quizzes', '')) {
        const value = await store.get('quizzes', key);
        if ((value as { mode?: unknown } | null | undefined)?.mode !== 'questions') continue;
        const cut = key.indexOf(':');
        await forgetItem(key.slice(0, cut), key.slice(cut + 1));
      }
    },
  };
}
