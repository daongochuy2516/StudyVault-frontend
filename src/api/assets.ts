import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { z } from 'zod';
import { ASSET_NAME_RE, SVLF_LIMITS } from '../formats/svlf';
import { contentPath, normalizeMime, sha256Hex, withType } from './content';
import { ApiError, fromPostgrest, isAmbiguousError } from './errors';
import {
  deleteFilesQuietly,
  safeFileName,
  uploadFile,
  useSignedUrls,
  type ExamSignContext,
} from './files';
import { queryKeys } from './keys';
import { callRpc, untypedDb } from './untyped';

// Ảnh / file nhỏ của không gian (009 `assets`), gọi trong Markdown bằng `asset:<name>`.
// Đọc: bảng assets (RLS). Ghi: register_asset / rename_asset / delete_assets. File nằm trên R2.

export const ASSET_MAX_BYTES = 10 * 1024 * 1024;
export const ASSET_MIME_TYPES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'image/avif',
  'application/pdf',
] as const;
export type AssetMime = (typeof ASSET_MIME_TYPES)[number];

const EXT_MIME: Record<string, AssetMime> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  gif: 'image/gif',
  avif: 'image/avif',
  pdf: 'application/pdf',
};

export const assetSchema = z.object({
  id: z.string(),
  space_id: z.string(),
  item_id: z.string().nullable(),
  name: z.string(),
  storage_path: z.string(),
  mime: z.string(),
  size_bytes: z.number(),
  width: z.number().int().nullable(),
  height: z.number().int().nullable(),
  sha256: z.string().nullable(),
  created_by: z.string().nullable(),
  created_at: z.string(),
  updated_at: z.string(),
});
export type Asset = z.infer<typeof assetSchema>;

const renameResultSchema = z.object({ id: z.string(), name: z.string(), old_name: z.string() });
export type RenameAssetResult = z.infer<typeof renameResultSchema>;

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input', undefined, { cause: parsed.error });
  return parsed.data;
}

// ---- Tên asset ------------------------------------------------------------------------------

export function isValidAssetName(name: string): boolean {
  return name.length <= SVLF_LIMITS.assetName && ASSET_NAME_RE.test(name);
}

/** Tên asset gợi ý từ tên file: "Sơ đồ 1.PNG" → "so-do-1.png" (khớp ASSET_NAME_RE). */
export function assetNameFromFileName(fileName: string): string {
  const name = safeFileName(fileName)
    .replace(/^[^a-z0-9]+/, '')
    .replace(/\.+$/, '')
    .slice(0, SVLF_LIMITS.assetName);
  return isValidAssetName(name) ? name : 'anh';
}

/** Tên chưa dùng: "hinh.png" đã có → "hinh-2.png", "hinh-3.png"… */
export function uniqueAssetName(name: string, taken: Iterable<string>): string {
  const used = new Set(taken);
  if (!used.has(name)) return name;
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  for (let n = 2; ; n++) {
    const suffix = `-${n}${ext}`;
    const candidate = `${base.slice(0, SVLF_LIMITS.assetName - suffix.length)}${suffix}`;
    if (!used.has(candidate)) return candidate;
  }
}

/** MIME của file ảnh (theo `type`, thiếu thì theo đuôi tên); null = không nhận. */
export function assetMime(file: Blob, fileName?: string): AssetMime | null {
  const type = normalizeMime(file.type);
  if ((ASSET_MIME_TYPES as readonly string[]).includes(type)) return type as AssetMime;
  if (type) return null;
  const ext = fileName?.split('.').pop()?.toLowerCase() ?? '';
  return EXT_MIME[ext] ?? null;
}

// ---- Đọc ------------------------------------------------------------------------------------

/** Mọi asset của không gian mà người gọi xem được (RLS), theo tên. */
export async function listSpaceAssets(spaceId: string): Promise<Asset[]> {
  const { data, error } = await untypedDb()
    .from('assets')
    .select('*')
    .eq('space_id', spaceId)
    .order('name');
  if (error) throw fromPostgrest(error);
  return parse(z.array(assetSchema), data);
}

export function useSpaceAssets(spaceId: string | undefined, opts: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: queryKeys.assets.bySpace(spaceId ?? ''),
    queryFn: () => listSpaceAssets(spaceId!),
    enabled: Boolean(spaceId) && (opts.enabled ?? true),
  });
}

/**
 * Asset một bài học gọi tới được an toàn: ảnh dùng chung (`item_id` null) hoặc ảnh của chính bài
 * (`itemId`; null = bài chưa tạo). Ảnh riêng của bài khác thì không: get_lesson chỉ trả khi người
 * đọc xem được bài đó (bài nháp → thiếu ảnh) và xoá bài đó là xoá luôn ảnh.
 */
export function assetsUsableBy<T extends Pick<Asset, 'item_id'>>(
  assets: readonly T[] | undefined,
  itemId: string | null,
): T[] | undefined {
  return assets?.filter((a) => a.item_id === null || a.item_id === itemId);
}

/** Asset cùng nội dung (sha256) đã có trong danh sách: dùng lại thay vì upload lần nữa. */
export function findAssetBySha256(
  assets: readonly Asset[] | undefined,
  sha256: string | null | undefined,
): Asset | undefined {
  if (!sha256) return undefined;
  return assets?.find((a) => a.sha256 === sha256);
}

export interface AssetUrlOptions {
  /** Chỉ ký các tên này (vd. extractAssetRefs(body) trong trình soạn); bỏ trống = ký hết danh sách. */
  names?: readonly string[];
  /** Ký kèm phiên thi đã nộp: ảnh lời giải được mở của quiz kín (024, D-52; khách cần `secret`). */
  exam?: ExamSignContext | null;
}

/**
 * URL đã ký cho các asset (tối đa 200 đường dẫn mỗi lần gọi, tự chia lô), dạng mà
 * <MarkdownAssetsProvider resolve pending> cần. `assets`: dòng `assets` hoặc ref ảnh của quiz
 * (`get_quiz_content.assets`, `exam_result.assets`), chỉ cần `name` + `storage_path`.
 * Tham số thứ hai: danh sách tên (cách gọi cũ) hoặc AssetUrlOptions.
 */
export function useAssetUrls(
  assets: readonly Pick<Asset, 'name' | 'storage_path'>[] | undefined,
  namesOrOpts?: readonly string[] | AssetUrlOptions,
) {
  const opts: AssetUrlOptions = Array.isArray(namesOrOpts)
    ? { names: namesOrOpts as readonly string[] }
    : ((namesOrOpts as AssetUrlOptions | undefined) ?? {});
  const { names, exam } = opts;
  const wanted = useMemo(() => {
    const filter = names ? new Set(names) : null;
    return (assets ?? []).filter((a) => !filter || filter.has(a.name));
  }, [assets, names]);
  const paths = useMemo(() => [...new Set(wanted.map((a) => a.storage_path))].sort(), [wanted]);
  const query = useSignedUrls(paths, true, exam);
  const urls = query.data;
  const byName = useMemo(() => {
    const map = new Map<string, string>();
    for (const a of wanted) {
      const url = urls?.[a.storage_path];
      if (url) map.set(a.name, url);
    }
    return map;
  }, [wanted, urls]);
  const resolve = useCallback((name: string) => byName.get(name), [byName]);
  return {
    resolve,
    /** Đang ký lô đầu (hoặc lô mới có tên chưa có URL). */
    pending: query.isFetching && wanted.some((a) => !byName.has(a.name)),
    error: query.error,
  };
}

// ---- Ghi ------------------------------------------------------------------------------------

export interface RegisterAssetInput {
  name: string;
  storage_path: string;
  mime: string;
  size_bytes: number;
  item_id?: string | null;
  width?: number | null;
  height?: number | null;
  sha256?: string | null;
}

export async function registerAsset(spaceId: string, input: RegisterAssetInput): Promise<Asset> {
  const data = await callRpc('register_asset', { p_space_id: spaceId, p_asset: input });
  return parse(assetSchema, data);
}

/** Đổi tên (tham chiếu `asset:` trong các bài KHÔNG tự đổi; giao diện cảnh báo nơi đang dùng). */
export async function renameAsset(assetId: string, name: string): Promise<RenameAssetResult> {
  const data = await callRpc('rename_asset', { p_asset_id: assetId, p_name: name });
  return parse(renameResultSchema, data);
}

export interface DeleteAssetsResult {
  /** Đường dẫn R2 của các asset đã xoá khỏi DB. */
  paths: string[];
  /** false = xoá DB xong nhưng dọn file trên R2 lỗi (file mồ côi, không ảnh hưởng người dùng). */
  cleaned: boolean;
}

/**
 * Xoá asset (mỗi lô 200 id là một transaction "tất cả hoặc không"), rồi xoá file trên R2 theo
 * đường dẫn RPC trả về. Lỗi khi dọn R2 không ném ra (xem `cleaned`).
 */
export async function deleteAssets(ids: readonly string[]): Promise<DeleteAssetsResult> {
  const unique = [...new Set(ids)];
  const paths: string[] = [];
  for (let i = 0; i < unique.length; i += 200) {
    const data = await callRpc('delete_assets', { p_ids: unique.slice(i, i + 200) });
    paths.push(...parse(z.array(z.string()), data ?? []));
  }
  const cleaned = paths.length === 0 || (await deleteFilesQuietly('content', paths));
  return { paths, cleaned };
}

/** Kích thước ảnh (nếu trình duyệt đọc được); không đọc được thì null. */
async function imageSize(file: Blob): Promise<{ width: number; height: number } | null> {
  if (!file.type.startsWith('image/') || typeof createImageBitmap !== 'function') return null;
  try {
    const bmp = await createImageBitmap(file);
    const size = { width: bmp.width, height: bmp.height };
    bmp.close();
    return size.width > 0 && size.height > 0 ? size : null;
  } catch {
    return null;
  }
}

export interface UploadAssetInput {
  spaceId: string;
  /** Mục sở hữu ảnh (thư mục `{space}/{item}/`); null / bỏ trống = dùng chung (`_shared/`). */
  itemId?: string | null;
  /** File hoặc Blob (ảnh đã resize sang WebP: truyền kèm `name`). */
  file: Blob;
  /** Tên asset (`asset:<name>`). Bỏ trống = assetNameFromFileName(file.name). */
  name?: string;
  width?: number | null;
  height?: number | null;
  /** sha256 đã tính sẵn (vd. để kiểm trùng trước); bỏ trống = tự tính. */
  sha256?: string | null;
  onProgress?: (fraction: number) => void;
}

/**
 * Upload một asset: kiểm loại + cỡ ở client, tạo đường dẫn R2 đúng dạng, tính sha256, PUT lên R2
 * (uploadFile), rồi register_asset. Đăng ký bị từ chối (vd. asset_name_taken) thì xoá file vừa
 * upload rồi ném lại lỗi gốc; lỗi mạng thì đọc lại dòng trước khi dọn.
 */
export async function uploadAsset(input: UploadAssetInput): Promise<Asset> {
  const fileName = input.file instanceof File ? input.file.name : undefined;
  const name = input.name ?? assetNameFromFileName(fileName ?? 'anh');
  if (!isValidAssetName(name)) throw new ApiError('invalid_asset', undefined, { detail: 'name' });
  const mime = assetMime(input.file, fileName ?? name);
  if (!mime) throw new ApiError('unsupported_type');
  if (input.file.size === 0)
    throw new ApiError('invalid_asset', undefined, { detail: 'size_bytes' });
  if (input.file.size > ASSET_MAX_BYTES) throw new ApiError('too_large');

  const blob = withType(input.file, mime);
  const itemId = input.itemId ?? null;
  const path = contentPath(input.spaceId, itemId, name);
  const [sha256, size] = await Promise.all([
    input.sha256 !== undefined ? Promise.resolve(input.sha256) : sha256Hex(blob),
    input.width && input.height
      ? Promise.resolve({ width: input.width, height: input.height })
      : imageSize(blob),
  ]);

  await uploadFile('content', path, blob, input.onProgress);
  try {
    return await registerAsset(input.spaceId, {
      name,
      storage_path: path,
      mime,
      size_bytes: blob.size,
      item_id: itemId,
      width: size?.width ?? null,
      height: size?.height ?? null,
      sha256,
    });
  } catch (error) {
    if (!isAmbiguousError(error)) {
      await deleteFilesQuietly('content', [path]);
      throw error;
    }
    // Mất phản hồi: register_asset có thể đã commit. Đọc lại theo đường dẫn; có dòng thì coi như
    // xong, đọc lại cũng lỗi thì giữ file (mồ côi còn hơn xoá file đang được dùng).
    const current = await findAssetByPath(path).catch(() => undefined);
    if (current) return current;
    if (current !== undefined) await deleteFilesQuietly('content', [path]);
    throw error;
  }
}

/** Asset theo đường dẫn R2 (null = chưa có dòng). */
async function findAssetByPath(path: string): Promise<Asset | null> {
  const { data, error } = await untypedDb()
    .from('assets')
    .select('*')
    .eq('storage_path', path)
    .maybeSingle();
  if (error) throw fromPostgrest(error);
  return data == null ? null : parse(assetSchema, data);
}

/**
 * Thao tác ghi asset của một không gian. Xong thì tải lại danh sách asset và get_lesson (danh
 * sách `assets` của bài phụ thuộc tên).
 */
export function useAssetMutations(spaceId: string) {
  const qc = useQueryClient();
  const invalidate = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: queryKeys.assets.bySpace(spaceId) }),
      qc.invalidateQueries({ queryKey: queryKeys.lessons.all }),
    ]);
  return {
    upload: useMutation({
      mutationFn: (v: Omit<UploadAssetInput, 'spaceId'>) => uploadAsset({ ...v, spaceId }),
      onSuccess: invalidate,
    }),
    rename: useMutation({
      mutationFn: (v: { id: string; name: string }) => renameAsset(v.id, v.name),
      onSuccess: invalidate,
    }),
    remove: useMutation({
      mutationFn: (ids: readonly string[]) => deleteAssets(ids),
      onSettled: invalidate,
    }),
  };
}
