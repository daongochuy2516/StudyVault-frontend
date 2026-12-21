import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { db } from './client';
import { contentPath, normalizeMime, sha256Hex, withType } from './content';
import { ApiError, fromPostgrest, isAmbiguousError } from './errors';
import { deleteFilesQuietly, signDownloads, uploadFile } from './files';
import { deleteItem } from './items';
import { queryKeys } from './keys';
import { callRpc, untypedDb } from './untyped';

// File của mục pdf / html (009 `item_files`). Đọc: bảng item_files (RLS). Ghi: set_item_file.
// File nằm trên R2 (D-28): upload trước, gắn sau, rồi xoá file cũ theo previous_path.

export type ItemFileKind = 'pdf' | 'html';

const MiB = 1024 * 1024;
/** Khớp check_item_file_row (009) và Edge Function `files`. */
export const ITEM_FILE_LIMITS = {
  pdf: { mime: 'application/pdf', maxBytes: 50 * MiB, extensions: ['pdf'] },
  html: { mime: 'text/html', maxBytes: 10 * MiB, extensions: ['html', 'htm'] },
} as const satisfies Record<
  ItemFileKind,
  { mime: string; maxBytes: number; extensions: readonly string[] }
>;

export const itemFileSchema = z.object({
  item_id: z.string(),
  storage_path: z.string(),
  original_name: z.string().nullable(),
  mime: z.enum(['application/pdf', 'text/html']),
  size_bytes: z.number(),
  sha256: z.string().nullable(),
  page_count: z.number().int().nullable(),
  /** Chỉ là giao diện: người xem được vẫn ký được URL đọc. */
  allow_download: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
});
export type ItemFile = z.infer<typeof itemFileSchema>;

const setResultSchema = z.object({
  item_file: itemFileSchema,
  previous_path: z.string().nullable(),
});

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input', undefined, { cause: parsed.error });
  return parsed.data;
}

// ---- Đọc ------------------------------------------------------------------------------------

/** File của mục; null = mục chưa có file (hoặc không xem được). */
export async function getItemFile(itemId: string): Promise<ItemFile | null> {
  const { data, error } = await untypedDb()
    .from('item_files')
    .select('*')
    .eq('item_id', itemId)
    .maybeSingle();
  if (error) throw fromPostgrest(error);
  return data == null ? null : parse(itemFileSchema, data);
}

export function useItemFile(itemId: string | undefined, opts: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: queryKeys.itemFiles.detail(itemId ?? ''),
    queryFn: () => getItemFile(itemId!),
    enabled: Boolean(itemId) && (opts.enabled ?? true),
  });
}

const duplicateSchema = z.object({
  item_id: z.string(),
  original_name: z.string().nullable(),
  items: z
    .union([
      z.object({ title: z.string(), slug: z.string(), space_id: z.string() }),
      z.array(z.object({ title: z.string(), slug: z.string(), space_id: z.string() })),
    ])
    .nullable(),
});

export interface ItemFileDuplicate {
  item_id: string;
  original_name: string | null;
  title: string | null;
  slug: string | null;
  space_id: string | null;
}

/** Mục pdf / html khác (người gọi xem được) đã có file cùng nội dung. Để báo trùng (P4-11). */
export async function findItemFilesBySha256(sha256: string): Promise<ItemFileDuplicate[]> {
  const { data, error } = await untypedDb()
    .from('item_files')
    .select('item_id, original_name, items(title, slug, space_id)')
    .eq('sha256', sha256)
    .limit(20);
  if (error) throw fromPostgrest(error);
  return parse(z.array(duplicateSchema), data).map((row) => {
    const item = Array.isArray(row.items) ? (row.items[0] ?? null) : row.items;
    return {
      item_id: row.item_id,
      original_name: row.original_name,
      title: item?.title ?? null,
      slug: item?.slug ?? null,
      space_id: item?.space_id ?? null,
    };
  });
}

export function useItemFileDuplicates(sha256: string | null | undefined) {
  return useQuery({
    queryKey: queryKeys.itemFiles.bySha256(sha256 ?? ''),
    queryFn: () => findItemFilesBySha256(sha256!),
    enabled: Boolean(sha256),
  });
}

/**
 * Nội dung trang HTML (để truyền vào <HtmlFrame html>): ký URL rồi tải chữ (UTF-8). Đường dẫn có
 * uuid nên nội dung không đổi: cache không hết hạn theo thời gian. null = không đọc được.
 */
export async function fetchContentText(path: string): Promise<string | null> {
  const url = (await signDownloads([path]))[path];
  if (!url) return null;
  let res: Response;
  try {
    res = await fetch(url);
  } catch (cause) {
    throw new ApiError('network', undefined, { cause });
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new ApiError(res.status === 403 ? 'forbidden' : 'unknown', res.status);
  return res.text();
}

export function useContentText(path: string | null | undefined, opts: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: queryKeys.files.text(path ?? ''),
    queryFn: () => fetchContentText(path!),
    enabled: Boolean(path) && (opts.enabled ?? true),
    staleTime: Infinity,
    gcTime: 5 * 60_000,
  });
}

// ---- Ghi ------------------------------------------------------------------------------------

/** Loại mục mà file này hợp (theo MIME, thiếu thì theo đuôi); null = không nhận. */
export function itemFileKind(file: Blob, fileName?: string): ItemFileKind | null {
  const type = normalizeMime(file.type);
  for (const kind of ['pdf', 'html'] as const)
    if (type === ITEM_FILE_LIMITS[kind].mime) return kind;
  if (type && type !== 'application/octet-stream') return null;
  const ext = fileName?.split('.').pop()?.toLowerCase() ?? '';
  if ((ITEM_FILE_LIMITS.pdf.extensions as readonly string[]).includes(ext)) return 'pdf';
  if ((ITEM_FILE_LIMITS.html.extensions as readonly string[]).includes(ext)) return 'html';
  return null;
}

/** Kiểm file trước khi upload. Ném ApiError('unsupported_type' | 'too_large' | 'invalid_file'). */
export function validateItemFile(kind: ItemFileKind, file: Blob, fileName?: string): void {
  if (itemFileKind(file, fileName) !== kind) throw new ApiError('unsupported_type');
  if (file.size === 0) throw new ApiError('invalid_file', undefined, { detail: 'size_bytes' });
  if (file.size > ITEM_FILE_LIMITS[kind].maxBytes) throw new ApiError('too_large');
}

export interface ItemFilePatch {
  storage_path?: string;
  mime?: string;
  size_bytes?: number;
  original_name?: string | null;
  sha256?: string | null;
  page_count?: number | null;
  allow_download?: boolean;
}

export interface SetItemFileResult {
  item_file: ItemFile;
  /** File cũ cần xoá khỏi R2 (null nếu không thay file). */
  previous_path: string | null;
}

/** RPC set_item_file. Có storage_path = thay file (mime, size_bytes bắt buộc). */
export async function setItemFile(
  itemId: string,
  patch: ItemFilePatch,
): Promise<SetItemFileResult> {
  const data = await callRpc('set_item_file', { p_item_id: itemId, p_file: patch });
  return parse(setResultSchema, data);
}

export interface UploadItemFileInput {
  itemId: string;
  spaceId: string;
  kind: ItemFileKind;
  file: Blob;
  /** Tên gốc hiển thị / tên tải về. Bỏ trống = file.name. */
  originalName?: string;
  /** Số trang PDF (đếm bằng pdf.js lúc chọn file), nếu có. */
  pageCount?: number | null;
  /** Bỏ trống = giữ giá trị cũ (mặc định true). */
  allowDownload?: boolean;
  /** sha256 đã tính sẵn (để kiểm trùng trước); bỏ trống = tự tính. */
  sha256?: string | null;
  onProgress?: (fraction: number) => void;
}

export interface UploadItemFileResult {
  itemFile: ItemFile;
  /** false = file cũ chưa xoá được khỏi R2 (mồ côi, không ảnh hưởng người dùng). */
  previousCleaned: boolean;
}

/**
 * Upload file cho mục pdf / html: kiểm loại + cỡ, tạo đường dẫn `{space}/{item}/{uuid}-{tên}`,
 * tính sha256, PUT lên R2, set_item_file, rồi xoá file cũ (previous_path). set_item_file bị từ
 * chối thì xoá file vừa upload và ném lại lỗi gốc; lỗi mạng thì đọc lại dòng trước khi dọn.
 */
export async function uploadItemFile(input: UploadItemFileInput): Promise<UploadItemFileResult> {
  const fileName = input.originalName ?? (input.file instanceof File ? input.file.name : undefined);
  validateItemFile(input.kind, input.file, fileName);
  const { mime } = ITEM_FILE_LIMITS[input.kind];
  const blob = withType(input.file, mime);
  const path = contentPath(input.spaceId, input.itemId, fileName ?? `file.${input.kind}`);
  const sha256 = input.sha256 !== undefined ? input.sha256 : await sha256Hex(blob);

  await uploadFile('content', path, blob, input.onProgress);
  let result: SetItemFileResult;
  try {
    result = await setItemFile(input.itemId, {
      storage_path: path,
      mime,
      size_bytes: blob.size,
      original_name: fileName ? Array.from(fileName.trim()).slice(0, 255).join('') || null : null,
      sha256,
      page_count: input.kind === 'pdf' ? (input.pageCount ?? null) : null,
      ...(input.allowDownload !== undefined && { allow_download: input.allowDownload }),
    });
  } catch (error) {
    if (!isAmbiguousError(error)) {
      // Server đã từ chối: file vừa upload là rác.
      await deleteFilesQuietly('content', [path]);
      throw error;
    }
    // Mất phản hồi: set_item_file có thể đã commit. Đọc lại; dòng đã trỏ tới file mới thì coi như
    // xong (không biết previous_path nên file cũ thành mồ côi). Không chắc thì giữ file, không xoá.
    const current = await getItemFile(input.itemId).catch(() => undefined);
    if (current && current.storage_path === path)
      return { itemFile: current, previousCleaned: false };
    if (current !== undefined) await deleteFilesQuietly('content', [path]);
    throw error;
  }
  const previousCleaned = result.previous_path
    ? await deleteFilesQuietly('content', [result.previous_path])
    : true;
  return { itemFile: result.item_file, previousCleaned };
}

/** Bật / tắt nút tải về (chỉ giao diện). Mục chưa có file → invalid_input. */
export async function setAllowDownload(itemId: string, allow: boolean): Promise<ItemFile> {
  return (await setItemFile(itemId, { allow_download: allow })).item_file;
}

/** Thao tác ghi file của một mục pdf / html. Xong thì đặt luôn cache useItemFile(itemId). */
export function useItemFileMutations(itemId: string) {
  const qc = useQueryClient();
  const settle = (file: ItemFile) => {
    qc.setQueryData(queryKeys.itemFiles.detail(itemId), file);
    void qc.invalidateQueries({ queryKey: queryKeys.itemFiles.all });
  };
  return {
    upload: useMutation({
      mutationFn: (v: Omit<UploadItemFileInput, 'itemId'>) => uploadItemFile({ ...v, itemId }),
      onSuccess: (r) => settle(r.itemFile),
    }),
    setAllowDownload: useMutation({
      mutationFn: (allow: boolean) => setAllowDownload(itemId, allow),
      onSuccess: settle,
    }),
  };
}

/**
 * Upload file cho mục bất kỳ (itemId nằm trong biến, dùng khi mục vừa được tạo trong cùng thao
 * tác). Xong thì đặt cache useItemFile(itemId).
 */
export function useUploadItemFile() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: uploadItemFile,
    onSuccess: (r, v) => {
      qc.setQueryData(queryKeys.itemFiles.detail(v.itemId), r.itemFile);
      void qc.invalidateQueries({ queryKey: queryKeys.itemFiles.all });
    },
  });
}

// ---- Tạo mục pdf / html ----------------------------------------------------------------------

export interface FileItemInput {
  title: string;
  slug: string;
  summary: string | null;
  group_label: string | null;
  status: 'draft' | 'published';
}

/**
 * Tạo mục pdf / html ở cuối không gian (chưa có file: gắn sau bằng uploadItemFile). Trả id mục.
 * Slug trùng → ApiError('slug_taken').
 */
export async function createFileItem(
  spaceId: string,
  kind: ItemFileKind,
  input: FileItemInput,
): Promise<string> {
  const { data: last, error: lastError } = await db()
    .from('items')
    .select('sort_order')
    .eq('space_id', spaceId)
    .order('sort_order', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (lastError) throw fromPostgrest(lastError);
  const { data, error } = await db()
    .from('items')
    .insert({
      space_id: spaceId,
      type: kind,
      title: input.title,
      slug: input.slug,
      summary: input.summary,
      group_label: input.group_label,
      status: input.status,
      sort_order: (last?.sort_order ?? 0) + 10,
    })
    .select('id')
    .single();
  if (error) throw fromPostgrest(error);
  return data.id;
}

export function useCreateFileItem(spaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ kind, input }: { kind: ItemFileKind; input: FileItemInput }) =>
      createFileItem(spaceId, kind, input),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.items.all });
      void qc.invalidateQueries({ queryKey: queryKeys.spaces.home });
    },
  });
}

// ---- Xoá mục kèm file -------------------------------------------------------------------------

/** Đường dẫn R2 của mọi file thuộc mục (file pdf / html + asset gắn với mục). */
export async function listItemContentPaths(itemId: string): Promise<string[]> {
  const client = untypedDb();
  const [files, assets] = await Promise.all([
    client.from('item_files').select('storage_path').eq('item_id', itemId),
    client.from('assets').select('storage_path').eq('item_id', itemId),
  ]);
  if (files.error) throw fromPostgrest(files.error);
  if (assets.error) throw fromPostgrest(assets.error);
  const rows = parse(z.array(z.object({ storage_path: z.string() })), [
    ...(files.data ?? []),
    ...(assets.data ?? []),
  ]);
  return [...new Set(rows.map((r) => r.storage_path))];
}

/**
 * Xoá mục rồi dọn file của nó trên R2 (DB cascade xoá item_files / assets; 004 cho xoá file của
 * mục đã xoá). Đường dẫn gom TRƯỚC khi xoá. Dọn R2 lỗi không ném ra (`cleaned` false).
 */
export async function deleteItemWithFiles(itemId: string): Promise<{ cleaned: boolean }> {
  const paths = await listItemContentPaths(itemId);
  await deleteItem(itemId);
  const cleaned = paths.length === 0 || (await deleteFilesQuietly('content', paths));
  return { cleaned };
}

export function useDeleteItemWithFiles(spaceId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: deleteItemWithFiles,
    onSuccess: (_r, itemId) => {
      void qc.invalidateQueries({ queryKey: queryKeys.items.all });
      void qc.invalidateQueries({ queryKey: queryKeys.spaces.home });
      void qc.invalidateQueries({ queryKey: queryKeys.assets.bySpace(spaceId) });
      qc.removeQueries({ queryKey: queryKeys.itemFiles.detail(itemId) });
      qc.removeQueries({ queryKey: queryKeys.lessons.detail(itemId) });
    },
  });
}
