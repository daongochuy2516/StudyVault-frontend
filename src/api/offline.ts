import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { z } from 'zod';
import {
  createQuizCache,
  identityOf,
  type CachedItemMeta,
  type QuizCache,
} from '../lib/offline/quizCache';
import {
  createRevealStore,
  type RevealInput,
  type RevealRecord,
  type RevealStore,
} from '../lib/offline/revealStore';
import { defaultOfflineStore, type OfflineStore } from '../lib/offline/store';
import { supabase } from '../lib/supabase';
import { getSession, onAuthChange } from './auth';
import { ApiError } from './errors';
import { queryKeys } from './keys';
import type { SpaceAccess } from './spaces';

// Bản lưu offline (P6-20, D-40). Quiz đã mở được lưu trong IndexedDB (src/lib/offline/quizCache.ts),
// theo danh tính của phiên. Ở đây: chọn danh tính, đọc / xoá bản lưu, lối lui của SpaceGate /
// ItemPage khi mất mạng, dọn bản lưu khi đăng xuất. File riêng (không gộp vào access.ts) để các test
// đang giả lập access.ts / spaces.ts không phải biết tới nó.

let cache: QuizCache | null = null;
let reveals: RevealStore | null = null;
let sharedStore: OfflineStore | null = null;

function offlineStore(): OfflineStore {
  sharedStore ??= defaultOfflineStore();
  return sharedStore;
}

export function offlineCache(): QuizCache {
  cache ??= createQuizCache(offlineStore());
  return cache;
}

/** Đáp án được mở sau khi nộp bài thi (batch E, D-51), cùng kho IndexedDB với bản lưu quiz. */
export function revealCache(): RevealStore {
  reveals ??= createRevealStore(offlineStore());
  return reveals;
}

/** Test: thay kho (memoryStore) hoặc trả về mặc định (null). */
export function setOfflineCacheForTesting(next: QuizCache | null): void {
  cache = next;
}

/** Test: thay kho đáp án đã mở hoặc trả về mặc định (null). */
export function setRevealCacheForTesting(next: RevealStore | null): void {
  reveals = next;
}

/**
 * Ghi đáp án đã mở của một phiên thi dưới danh tính hiện tại. `expected`: danh tính lúc bắt đầu
 * chấm / xem lại; phiên đã đổi giữa chừng (đăng xuất, đổi tài khoản) thì không ghi, kẻo đáp án của
 * tài khoản rơi vào ngăn `guest` mà người dùng sau trên máy đọc được. Lỗi bỏ qua (chỉ là tiện ích).
 */
export async function saveReveal(
  input: RevealInput,
  expected?: string | Promise<string>,
): Promise<void> {
  try {
    const identity = await offlineIdentity();
    if (expected !== undefined && (await expected) !== identity) return;
    await revealCache().put(identity, input);
  } catch {
    /* bản lưu chỉ là tiện ích */
  }
}

/** Xoá mọi đáp án đã mở lưu trên máy của danh tính hiện tại ("Xoá toàn bộ dữ liệu" của khách). */
export async function clearMyReveals(): Promise<void> {
  try {
    await revealCache().clearIdentity(await offlineIdentity());
  } catch {
    /* bản lưu chỉ là tiện ích */
  }
}

/** Bỏ đáp án đã lưu của một phiên (danh tính hiện tại); lỗi bỏ qua. */
export async function dropReveal(quizId: string, sessionId: string): Promise<void> {
  try {
    await revealCache().remove(await offlineIdentity(), quizId, sessionId);
  } catch {
    /* bản lưu chỉ là tiện ích */
  }
}

/** Mọi phiên đã lưu đáp án của quiz này (danh tính hiện tại), mới dùng trước. */
export async function readQuizReveals(quizId: string): Promise<RevealRecord[]> {
  try {
    return await revealCache().listQuiz(await offlineIdentity(), quizId);
  } catch {
    return [];
  }
}

/** Đáp án đã lưu của một phiên thi (danh tính hiện tại). */
export async function readReveal(quizId: string, sessionId: string): Promise<RevealRecord | null> {
  try {
    return await revealCache().get(await offlineIdentity(), quizId, sessionId);
  } catch {
    return null;
  }
}

const storedSessionSchema = z.object({
  user: z.object({ id: z.string().min(1), is_anonymous: z.boolean().optional() }),
});

function storedSessionUser() {
  if (!supabase) return null;
  try {
    const key = (supabase.auth as unknown as { storageKey?: unknown }).storageKey;
    if (typeof key !== 'string') return null;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = storedSessionSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data.user : null;
  } catch {
    return null;
  }
}

/**
 * uid của phiên đang lưu trên máy, kể cả khi access token đã hết hạn: mất mạng thì supabase-js
 * không làm mới được nên getSession() trả null, nhưng phiên vẫn còn đó (chỉ đăng xuất, hoặc server
 * thu hồi refresh token, mới xoá).
 */
export function storedSessionUid(): string | null {
  return storedSessionUser()?.id ?? null;
}

/** Như storedSessionUid nhưng chỉ tính tài khoản; phiên ẩn danh (khách mở khoá mật khẩu) là null. */
export function storedAccountUid(): string | null {
  const user = storedSessionUser();
  return user && !user.is_anonymous ? user.id : null;
}

/** Trình duyệt báo mất mạng (navigator.onLine === false). Có Wi-Fi mà server chết vẫn là true. */
export function isBrowserOffline(): boolean {
  return typeof navigator !== 'undefined' && navigator.onLine === false;
}

/**
 * Chờ getSession() tối đa chừng này. Token hết hạn mà không tới được server thì supabase-js thử
 * làm mới với backoff tới ~25-30 s trước khi trả kết quả; bản lưu không đợi được lâu vậy.
 */
export const SESSION_WAIT_MS = 1500;
const TIMED_OUT = Symbol('timeout');

function within<T>(promise: Promise<T>, ms: number): Promise<T | typeof TIMED_OUT> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    promise,
    new Promise<typeof TIMED_OUT>((resolve) => {
      timer = setTimeout(() => resolve(TIMED_OUT), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

/**
 * Danh tính của bản lưu: uid phiên (tài khoản hoặc ẩn danh), không có phiên nào thì 'guest'.
 * Mất mạng (hoặc getSession() treo vì đang thử làm mới token) → uid của phiên còn lưu trên máy:
 * cùng một người, chỉ đăng xuất mới xoá phiên đó.
 */
export async function offlineIdentity(): Promise<string> {
  if (isBrowserOffline()) return identityOf(storedSessionUid());
  const session = await within(
    getSession().catch(() => null),
    SESSION_WAIT_MS,
  );
  if (session === TIMED_OUT) return identityOf(storedSessionUid());
  return identityOf(session?.user.id ?? storedSessionUid());
}

/** Lỗi mạng (không tới được server), khác với server từ chối. */
export function isNetworkError(error: unknown): boolean {
  if (error instanceof ApiError) return error.code === 'network';
  return error instanceof TypeError && /fetch|network|load failed/i.test(error.message);
}

/** Server nói không còn quyền / không còn mục: bản lưu offline phải xoá. */
export function isRevokedError(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    [
      'not_found',
      'forbidden',
      'unauthorized',
      'need_password',
      'need_login',
      'not_invited',
    ].includes(error.code)
  );
}

// Cùng hình dạng accessSchema của spaces.ts: snapshot đọc lại từ IndexedDB cũng qua zod.
const snapshotSchema: z.ZodType<SpaceAccess> = z.object({
  space: z
    .object({
      id: z.string(),
      slug: z.string(),
      title: z.string(),
      description_md: z.string().nullable(),
      cover_path: z.string().nullable(),
      accent: z.string().nullable(),
      icon: z.string().nullable(),
      visibility: z.enum(['public', 'password', 'members', 'restricted', 'private']),
      members_skip_password: z.boolean(),
      listed: z.boolean(),
      status: z.enum(['draft', 'published']),
      published_at: z.string().nullable(),
    })
    .nullable(),
  can_view: z.boolean(),
  reason: z.enum(['ok', 'need_password', 'need_login', 'not_invited', 'not_found']),
  can_edit: z.boolean().optional(),
});

/** Kết quả space_access đã lưu (chỉ bản 'ok' có không gian), null nếu không có / hỏng. */
export function parseAccessSnapshot(value: unknown): SpaceAccess | null {
  const parsed = snapshotSchema.safeParse(value);
  if (!parsed.success || parsed.data.reason !== 'ok' || !parsed.data.space) return null;
  return parsed.data;
}

export interface OfflineAccess {
  access: SpaceAccess;
  cachedAt: number;
  /** Quiz đã lưu của không gian này (còn hạn), dùng gần nhất trước. */
  items: CachedItemMeta[];
}

export async function readOfflineAccess(slug: string): Promise<OfflineAccess | null> {
  try {
    const identity = await offlineIdentity();
    const rec = await offlineCache().readAccess(identity, slug);
    const access = rec && parseAccessSnapshot(rec.access);
    if (!rec || !access) {
      if (rec) await offlineCache().purgeSpace(identity, slug);
      return null;
    }
    return {
      access,
      cachedAt: rec.cachedAt,
      items: [...rec.items].sort((a, b) => b.usedAt - a.usedAt),
    };
  } catch {
    return null;
  }
}

/** Mọi không gian có quiz đã lưu của danh tính hiện tại (danh sách mở khi mất mạng). */
export async function readOfflineLibrary(): Promise<OfflineAccess[]> {
  try {
    const identity = await offlineIdentity();
    const out: OfflineAccess[] = [];
    for (const rec of await offlineCache().listSpaces(identity)) {
      const access = parseAccessSnapshot(rec.access);
      if (access) out.push({ access, cachedAt: rec.cachedAt, items: rec.items });
    }
    return out;
  } catch {
    return [];
  }
}

export async function purgeOfflineSpace(slug: string): Promise<void> {
  try {
    await offlineCache().purgeSpace(await offlineIdentity(), slug);
  } catch {
    /* bản lưu chỉ là tiện ích */
  }
}

export async function findOfflineItem(
  spaceSlug: string,
  itemSlug: string,
): Promise<CachedItemMeta | null> {
  try {
    return await offlineCache().findItem(await offlineIdentity(), spaceSlug, itemSlug);
  } catch {
    return null;
  }
}

/**
 * Query không tới được server: lỗi mạng, TanStack tạm dừng, hoặc đang chạy trong lúc trình duyệt
 * báo offline. Trường hợp cuối: onlineManager của TanStack v5 không đọc navigator.onLine lúc tải
 * trang nên query vẫn chạy, và postgrest-js tự thử lại GET lỗi mạng (1 s, 2 s, 4 s) trước khi
 * TanStack thử thêm một lần: chờ lỗi thật mất ~15 s. Trình duyệt đã báo offline thì dùng bản lưu
 * ngay; dữ liệu online về sau (có mạng lại) vẫn được ưu tiên vì `data` khác undefined.
 */
export function isUnreachable(query: {
  data: unknown;
  error: unknown;
  isError: boolean;
  fetchStatus: string;
}): boolean {
  if (query.data !== undefined) return false;
  if (query.fetchStatus === 'paused') return true;
  if (query.isError && isNetworkError(query.error)) return true;
  return query.fetchStatus === 'fetching' && isBrowserOffline();
}

/**
 * space_access đã lưu của danh tính hiện tại (SpaceGate khi space_access không tới được server).
 * Chỉ có khi danh tính này từng mở một quiz của không gian đó. Đọc IndexedDB nên chạy cả khi
 * trình duyệt báo offline (networkMode 'always').
 */
export function useOfflineAccess(slug: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.offline.access(slug),
    queryFn: () => readOfflineAccess(slug),
    enabled,
    networkMode: 'always',
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}

/** Online mà space_access nói không xem được (đổi mật khẩu, bị gỡ khỏi thành viên…): xoá bản lưu. */
export function usePurgeOfflineSpaceWhenDenied(slug: string, reason: string | undefined): void {
  useEffect(() => {
    if (reason !== undefined && reason !== 'ok') void purgeOfflineSpace(slug);
  }, [reason, slug]);
}

/** Danh sách quiz đã lưu của danh tính hiện tại (thẻ "Quiz đã lưu" khi trình duyệt báo offline). */
export function useOfflineLibrary(enabled = true) {
  return useQuery({
    queryKey: queryKeys.offline.library,
    queryFn: readOfflineLibrary,
    enabled,
    networkMode: 'always',
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}

/** Trình duyệt đang báo offline (sự kiện online / offline của window). */
export function useBrowserOffline(): boolean {
  const [offline, setOffline] = useState(isBrowserOffline);
  useEffect(() => {
    const update = () => setOffline(isBrowserOffline());
    window.addEventListener('online', update);
    window.addEventListener('offline', update);
    return () => {
      window.removeEventListener('online', update);
      window.removeEventListener('offline', update);
    };
  }, []);
  return offline;
}

/** Slug mục → item đã lưu (ItemPage khi danh sách mục không tải được vì mất mạng). */
export function useOfflineItem(spaceSlug: string, itemSlug: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.offline.item(spaceSlug, itemSlug),
    queryFn: () => findOfflineItem(spaceSlug, itemSlug),
    enabled,
    networkMode: 'always',
    staleTime: 0,
    gcTime: 0,
    retry: false,
  });
}

/**
 * Xoá đề quiz chỉ thi mà bản frontend trước D-74 đã lưu offline. Chạy mỗi lần mở app: một tab cũ còn mở
 * có thể lưu lại sau lần dọn trước.
 */
export async function purgeSavedExamPapers(): Promise<void> {
  try {
    await offlineCache().purgeExamPapers();
  } catch {
    /* lần mở sau thử lại */
  }
}

/**
 * Phiên kết thúc trên máy này (đăng xuất, hoặc đăng nhập tài khoản khác thay phiên cũ): xoá bản
 * lưu offline và đáp án đã mở (revealStore) của danh tính cũ. Gắn một lần ở PwaUpdater (AppLayout bọc mọi trang).
 */
export function useOfflineSignOutPurge(): void {
  useEffect(() => void purgeSavedExamPapers(), []);
  useEffect(() => {
    let last: string | null = null;
    return onAuthChange((event, session) => {
      const next = session?.user.id ?? null;
      const ended = event === 'SIGNED_OUT' || (event === 'SIGNED_IN' && next !== last);
      if (ended && last !== null) {
        const gone = last;
        void offlineCache()
          .clearIdentity(gone)
          .catch(() => undefined);
        void revealCache()
          .clearIdentity(gone)
          .catch(() => undefined);
      }
      if (session || event === 'SIGNED_OUT') last = next;
      // Phiên bị gỡ trước khi hook này kịp thấy (refresh token bị thu hồi lúc khởi động phát
      // SIGNED_OUT trước INITIAL_SESSION; phiên bị thay qua URL): dọn mọi danh tính khác danh tính
      // hiện tại. Không có phiên trong sự kiện thì dựa vào phiên còn lưu trên máy (mất mạng thì
      // token hết hạn không làm mới được, nhưng vẫn là người đó: không được xoá bản lưu của họ).
      if (event === 'INITIAL_SESSION' || event === 'SIGNED_IN' || event === 'SIGNED_OUT') {
        const current = identityOf(next ?? storedSessionUid());
        void offlineCache()
          .clearOthers(current)
          .catch(() => undefined);
        void revealCache()
          .clearOthers(current)
          .catch(() => undefined);
      }
    });
  }, []);
}
