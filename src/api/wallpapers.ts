import {
  useIsMutating,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { useCallback, useEffect } from 'react';
import { z } from 'zod';
import { ApiError } from './errors';
import { deleteFiles, signDownloads, uploadFile } from './files';
import { queryKeys } from './keys';
import { storedAccountUid } from './offline';
import { callRpc } from './untyped';

// Hình nền của tài khoản (040_wallpapers, D-78): tối đa 5 ô, file ở R2 vùng `wallpaper` với đường dẫn
// {user_id}/{slot}. Mỗi lần thêm ảnh sinh id mới, nên id là khoá cache của nội dung ảnh.

export const WALLPAPER_SLOTS = [1, 2, 3, 4, 5] as const;
export const WALLPAPER_MAX = WALLPAPER_SLOTS.length;

const stateSchema = z.object({
  wallpapers: z.array(z.object({ id: z.string(), slot: z.number().int() })),
  active_id: z.string().nullable(),
  cover: z.number(),
  blur: z.number(),
});
export type WallpaperState = z.infer<typeof stateSchema>;
export type Wallpaper = WallpaperState['wallpapers'][number];
export type WallpaperPrefs = Pick<WallpaperState, 'active_id' | 'cover' | 'blur'>;

const wallpaperPath = (uid: string, slot: number) => `${uid}/${slot}`;

function parseState(data: unknown): WallpaperState {
  const parsed = stateSchema.safeParse(data);
  if (!parsed.success) throw new ApiError('bad_response', undefined, { cause: parsed.error });
  return parsed.data;
}

// ---- Bản nhớ trên máy: hiện hình nền ngay khi mở trang, không đợi mạng ----------------------------

export const ACCOUNT_MIRROR_KEY = 'sv.wallpaper.account';
const mirrorSchema = z.object({ uid: z.string(), state: stateSchema });
/** Cache API giữ file ảnh theo `/{CACHE_PATH}/{uid}/{id}` (khoá, không phải đường dẫn có thật). */
export const WALLPAPER_CACHE = 'sv-wallpapers';
const cacheKey = (uid: string, id: string) => `/__wallpapers/${uid}/${id}`;

function recall(uid: string): WallpaperState | undefined {
  try {
    const raw = localStorage.getItem(ACCOUNT_MIRROR_KEY);
    const parsed = mirrorSchema.safeParse(JSON.parse(raw ?? 'null'));
    return parsed.success && parsed.data.uid === uid ? parsed.data.state : undefined;
  } catch {
    return undefined;
  }
}

/** Phản hồi về sau khi đã đăng xuất / đổi tài khoản thì không ghi gì của người đó lên máy nữa. */
const stillSignedIn = (uid: string) => storedAccountUid() === uid;

function remember(uid: string, state: WallpaperState) {
  if (!stillSignedIn(uid)) return;
  try {
    localStorage.setItem(ACCOUNT_MIRROR_KEY, JSON.stringify({ uid, state }));
  } catch {
    // hết chỗ / bị chặn: lần sau mở trang đợi server
  }
}

async function openCache(): Promise<Cache | null> {
  try {
    return typeof caches === 'undefined' ? null : await caches.open(WALLPAPER_CACHE);
  } catch {
    return null;
  }
}

async function keepImage(uid: string, id: string, blob: Blob) {
  const cache = await openCache();
  if (!stillSignedIn(uid)) return;
  await cache?.put(cacheKey(uid, id), new Response(blob)).catch(() => undefined);
}

/**
 * Xoá khỏi máy ảnh của người khác `uid` (null = không có tài khoản nào đang đăng nhập), và ảnh của
 * chính `uid` không còn trong `keepIds`. Không ném lỗi.
 */
export async function pruneWallpapers(
  uid: string | null,
  keepIds?: readonly string[],
): Promise<void> {
  try {
    if (uid === null || recall(uid) === undefined) localStorage.removeItem(ACCOUNT_MIRROR_KEY);
    if (typeof caches === 'undefined' || !(await caches.has(WALLPAPER_CACHE))) return;
    const cache = await caches.open(WALLPAPER_CACHE);
    for (const request of await cache.keys()) {
      const [owner, id] = new URL(request.url).pathname.split('/').slice(-2);
      if (owner !== uid || (keepIds && !keepIds.includes(id!))) await cache.delete(request);
    }
  } catch {
    // Cache API / localStorage bị chặn: không có gì để dọn
  }
}

function pruneRemoved(uid: string, state: WallpaperState) {
  if (!stillSignedIn(uid)) return;
  void pruneWallpapers(
    uid,
    state.wallpapers.map((w) => w.id),
  );
}

// ---- Đọc ------------------------------------------------------------------------------------

export function useWallpaperState(uid: string | null, enabled: boolean) {
  return useQuery({
    queryKey: queryKeys.wallpapers.state(uid ?? ''),
    queryFn: async () => {
      const state = parseState(await callRpc('my_wallpapers', {}));
      remember(uid!, state);
      pruneRemoved(uid!, state);
      return state;
    },
    enabled: enabled && uid !== null,
    initialData: () => (uid === null ? undefined : recall(uid)),
    // Bản nhớ trên máy luôn coi là cũ: hiện ngay rồi hỏi server.
    initialDataUpdatedAt: 0,
    staleTime: 5 * 60_000,
  });
}

async function loadImage(uid: string, wallpaper: Wallpaper): Promise<Blob> {
  const cache = await openCache();
  const hit = await cache?.match(cacheKey(uid, wallpaper.id));
  if (hit) return hit.blob();

  const path = wallpaperPath(uid, wallpaper.slot);
  const url = (await signDownloads([path], { area: 'wallpaper' }))[path];
  if (!url) throw new ApiError('not_found');
  let res: Response;
  try {
    res = await fetch(url);
  } catch (cause) {
    throw new ApiError('network', undefined, { cause });
  }
  if (!res.ok) throw new ApiError(res.status === 404 ? 'not_found' : 'unknown', res.status);
  const blob = await res.blob();
  await keepImage(uid, wallpaper.id, blob);
  return blob;
}

/** File ảnh của một ô: lấy trong máy trước, chưa có thì tải từ R2 rồi giữ lại. */
export function useWallpaperImage(uid: string | null, wallpaper: Wallpaper | undefined) {
  return useQuery({
    queryKey: queryKeys.wallpapers.image(uid ?? '', wallpaper?.id ?? ''),
    queryFn: () => loadImage(uid!, wallpaper!),
    enabled: uid !== null && wallpaper !== undefined,
    staleTime: Infinity,
    // Mất mạng vẫn chạy: ảnh thường đã có trong Cache API.
    networkMode: 'always',
  });
}

// ---- Ghi ------------------------------------------------------------------------------------

/**
 * Chung cho ba thao tác ghi: chạy lần lượt để phản hồi của lệnh trước không đè lên lệnh sau; mất mạng
 * thì báo lỗi ngay, không treo hộp thoại ở trạng thái chờ có mạng lại.
 */
const writeOptions = (uid: string) =>
  ({ scope: { id: `wallpapers:${uid}` }, networkMode: 'always' }) as const;

/**
 * RPC ghi luôn theo phiên hiện tại, mà ảnh tải lên có thể xong sau khi máy đã đổi sang tài khoản khác:
 * không để ảnh của người trước ghi vào tài khoản của người sau.
 */
async function writeRpc(uid: string, fn: string, args: Record<string, unknown>) {
  const now = storedAccountUid();
  if (now !== null && now !== uid) throw new ApiError('forbidden');
  return parseState(await callRpc(fn, args));
}

async function apply(qc: QueryClient, uid: string, state: WallpaperState) {
  const key = queryKeys.wallpapers.state(uid);
  await qc.cancelQueries({ queryKey: key });
  remember(uid, state);
  qc.setQueryData<WallpaperState>(key, state);
}

async function addWallpaper(
  uid: string,
  blob: Blob,
  onProgress?: (fraction: number) => void,
): Promise<WallpaperState> {
  // Hỏi lại server: máy khác có thể vừa thêm hoặc xoá ảnh.
  const current = parseState(await callRpc('my_wallpapers', {}));
  const slot = WALLPAPER_SLOTS.find((s) => !current.wallpapers.some((w) => w.slot === s));
  if (slot === undefined) throw new ApiError('wallpaper_full');
  await uploadFile('wallpaper', wallpaperPath(uid, slot), blob, onProgress);
  const state = await writeRpc(uid, 'add_wallpaper', {
    p_slot: slot,
    p_mime: blob.type,
    p_size_bytes: blob.size,
  });
  const added = state.wallpapers.find((w) => w.slot === slot);
  if (added) await keepImage(uid, added.id, blob);
  return state;
}

async function removeWallpaper(uid: string, wallpaper: Wallpaper): Promise<WallpaperState> {
  // Hỏi lại server: máy khác có thể đã xoá ảnh này và đưa ảnh mới vào đúng ô đó.
  const current = parseState(await callRpc('my_wallpapers', {}));
  if (!current.wallpapers.some((w) => w.id === wallpaper.id && w.slot === wallpaper.slot)) {
    pruneRemoved(uid, current);
    return current;
  }
  // Xoá file trước rồi mới nhả ô: nhả trước thì ảnh mới của máy khác vào ô đó có thể bị xoá nhầm.
  await deleteFiles('wallpaper', [wallpaperPath(uid, wallpaper.slot)]);
  const state = await writeRpc(uid, 'remove_wallpaper', { p_id: wallpaper.id });
  pruneRemoved(uid, state);
  return state;
}

/** Đang thêm hoặc xoá ảnh, kể cả lệnh do hộp thoại đã đóng để lại. */
export function useWallpaperFilesBusy(uid: string): boolean {
  return useIsMutating({ mutationKey: queryKeys.wallpapers.fileWrites(uid) }) > 0;
}

export function useWallpaperMutations(uid: string) {
  const qc = useQueryClient();
  const refetch = () => qc.invalidateQueries({ queryKey: queryKeys.wallpapers.state(uid) });
  return {
    add: useMutation({
      mutationKey: queryKeys.wallpapers.fileWrites(uid),
      ...writeOptions(uid),
      mutationFn: (v: { blob: Blob; onProgress?: (fraction: number) => void }) =>
        addWallpaper(uid, v.blob, v.onProgress),
      onSuccess: (state) => apply(qc, uid, state),
      onError: refetch,
    }),
    remove: useMutation({
      mutationKey: queryKeys.wallpapers.fileWrites(uid),
      ...writeOptions(uid),
      mutationFn: (wallpaper: Wallpaper) => removeWallpaper(uid, wallpaper),
      onSuccess: (state) => apply(qc, uid, state),
      onError: refetch,
    }),
  };
}

const SAVE_DELAY_MS = 500;

/**
 * Phần cài đặt chưa gửi. Ở cấp module: hộp thoại đóng rồi mở lại thì phản hồi của lần gửi trước vẫn
 * biết người dùng đang kéo tiếp.
 */
const unsaved: { prefs: WallpaperPrefs | null; timer?: ReturnType<typeof setTimeout> } = {
  prefs: null,
};

/**
 * Đổi ảnh đang dùng / độ phủ / độ mờ: giao diện đổi ngay, server ghi sau khi ngừng kéo
 * SAVE_DELAY_MS. `flush` ghi ngay phần đang chờ (trước khi thêm / xoá ảnh, và khi đóng hộp thoại).
 */
export function useWallpaperPrefs(uid: string, onError: (error: unknown) => void) {
  const qc = useQueryClient();
  const { mutate } = useMutation({
    mutationKey: queryKeys.wallpapers.prefWrites(uid),
    ...writeOptions(uid),
    mutationFn: (p: WallpaperPrefs) =>
      writeRpc(uid, 'set_wallpaper_prefs', {
        p_active_id: p.active_id,
        p_cover: p.cover,
        p_blur: p.blur,
      }),
    // Lấy trạng thái của server (danh sách ảnh trên máy có thể đã cũ), trừ khi còn thay đổi mới hơn
    // đang chờ: phản hồi của thay đổi đó mới là cuối cùng. Bản thân lệnh này được tính là một.
    onSuccess: async (state) => {
      if (unsaved.prefs || qc.isMutating({ mutationKey: queryKeys.wallpapers.writes(uid) }) > 1)
        return;
      await apply(qc, uid, state);
    },
    onError: (error) => {
      onError(error);
      void qc.invalidateQueries({ queryKey: queryKeys.wallpapers.state(uid) });
    },
  });

  const flush = useCallback(() => {
    clearTimeout(unsaved.timer);
    const { prefs } = unsaved;
    unsaved.prefs = null;
    if (prefs) mutate(prefs);
  }, [mutate]);

  useEffect(() => flush, [flush]);

  const change = useCallback(
    (patch: Partial<WallpaperPrefs>) => {
      const key = queryKeys.wallpapers.state(uid);
      const current = qc.getQueryData<WallpaperState>(key);
      if (!current) return;
      const next = { ...current, ...patch };
      void qc.cancelQueries({ queryKey: key });
      qc.setQueryData<WallpaperState>(key, next);
      remember(uid, next);
      unsaved.prefs = { active_id: next.active_id, cover: next.cover, blur: next.blur };
      clearTimeout(unsaved.timer);
      unsaved.timer = setTimeout(flush, SAVE_DELAY_MS);
    },
    [qc, uid, flush],
  );

  return { change, flush };
}
