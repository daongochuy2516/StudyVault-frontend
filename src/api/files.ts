import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { z } from 'zod';
import { ApiError } from './errors';
import { invokeFunction } from './functions';
import { queryKeys } from './keys';

// File nằm trên Cloudflare R2 (D-28). Edge Function `files` hỏi Postgres rồi ký URL; Worker
// stvfiles chuyển tiếp. Ảnh công khai (bìa) đọc thẳng qua Worker, không cần ký.
export const FILES_BASE_URL = 'https://stvfiles.daongochuy.qzz.io';

/** `wallpaper`: hình nền riêng của tài khoản (040, D-78), đường dẫn {user_id}/{1..5}. */
export type FileArea = 'content' | 'public' | 'wallpaper';

/** URL công khai của ảnh trong khu public (ví dụ cover_path 'covers/<space>/<uuid>.webp'). */
export function publicFileUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return `${FILES_BASE_URL}/public/${path.split('/').map(encodeURIComponent).join('/')}`;
}

/** Tên file an toàn cho key: không dấu, [a-z0-9._-], giữ phần mở rộng. */
export function safeFileName(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .slice(-100);
  return base || 'file';
}

const signedSchema = z.object({ urls: z.record(z.string(), z.string()), expiresIn: z.number() });

/** Giới hạn mỗi lần gọi của Edge Function `files` (sign-download 200, delete 100). */
export const SIGN_BATCH = 200;
export const DELETE_BATCH = 100;

function chunks<T>(list: readonly T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
}

/**
 * Phiên thi cho phép ký thêm file của quiz chỉ thi: ảnh đề và PDF đề của phiên (035, D-74), ảnh lời
 * giải khi đã nộp (024, D-52). Edge Function `files` ký hợp của đường dẫn đọc được bình thường và `readable_exam_assets(session, secret, paths)`. Khách bắt
 * buộc gửi `secret` (bí mật 64 hex của phiên); tài khoản không cần (Postgres tự nhận phiên của mình).
 */
export interface ExamSignContext {
  session_id: string;
  secret?: string | null;
}

export interface SignOptions {
  /** Tên file → URL tải về (Content-Disposition: attachment). */
  download?: string;
  exam?: ExamSignContext | null;
  /** Mặc định khu `content`. */
  area?: 'wallpaper';
}

/**
 * Ký URL đọc (1 giờ) cho các file trong khu content. Tự chia lô 200 đường dẫn / lần gọi (chạy
 * song song). Đường dẫn không đọc được (không có quyền, sai dạng) vắng mặt trong kết quả.
 * Tham số thứ hai: tên file tải về (cách gọi cũ) hoặc SignOptions.
 */
export async function signDownloads(
  paths: readonly string[],
  opts?: string | SignOptions,
): Promise<Record<string, string>> {
  const { download, exam, area }: SignOptions =
    typeof opts === 'string' ? { download: opts } : (opts ?? {});
  const unique = [...new Set(paths)];
  if (unique.length === 0) return {};
  const examBody = exam
    ? {
        exam: exam.secret
          ? { session_id: exam.session_id, secret: exam.secret }
          : { session_id: exam.session_id },
      }
    : {};
  const parts = await Promise.all(
    chunks(unique, SIGN_BATCH).map(async (batch) => {
      const data = await invokeFunction<unknown>('files', {
        action: 'sign-download',
        ...(area ? { area } : {}),
        paths: batch,
        download,
        ...examBody,
      });
      const parsed = signedSchema.safeParse(data);
      if (!parsed.success) throw new ApiError('invalid_input');
      return parsed.data.urls;
    }),
  );
  return Object.assign({}, ...parts) as Record<string, string>;
}

/**
 * URL đã ký cho nhiều file riêng tư (ảnh `asset:`), tự làm mới trước khi hết hạn 1 giờ (cả khi
 * tab ẩn). Đổi danh sách đường dẫn thì giữ kết quả cũ trong lúc ký lô mới (ảnh đã hiện không
 * nháy). `exam`: ký kèm phiên thi (ảnh đề / lời giải của quiz chỉ thi).
 */
export function useSignedUrls(
  paths: readonly string[],
  enabled = true,
  exam?: ExamSignContext | null,
) {
  return useQuery({
    queryKey: queryKeys.files.signed(paths, exam?.session_id ?? null),
    queryFn: () => signDownloads(paths, { exam }),
    enabled: enabled && paths.length > 0,
    staleTime: 45 * 60_000,
    refetchInterval: 45 * 60_000,
    // Bộ hẹn giờ chỉ chạy khi tab đang focus: tab ẩn quá 1 giờ thì ảnh lazy chưa tải sẽ gặp URL
    // hết hạn. Chạy cả khi tab ẩn, và ký lại khi quay lại tab nếu URL đã cũ (quá staleTime).
    refetchIntervalInBackground: true,
    refetchOnWindowFocus: true,
    placeholderData: keepPreviousData,
  });
}

/**
 * URL đã ký cho MỘT file (PDF, HTML), ổn định suốt lúc trang còn mở: không tự làm mới theo giờ,
 * khi focus hay khi có mạng lại (PdfViewer dựng lại từ đầu khi `src` đổi). Quá 45 phút thì lần
 * mount sau ký lại. `download`: tên file → URL tải về thay vì URL xem.
 * `data`: URL, hoặc null khi không có quyền đọc / file không còn. `exam`: đề PDF của quiz chỉ thi chỉ
 * ký được theo phiên thi.
 */
export function useSignedFileUrl(
  path: string | null | undefined,
  opts: { download?: string; enabled?: boolean; exam?: ExamSignContext | null } = {},
) {
  const { download, exam } = opts;
  return useQuery({
    queryKey: queryKeys.files.signedFile(path ?? '', download ?? null, exam?.session_id ?? null),
    queryFn: async () => (await signDownloads([path!], { download, exam }))[path!] ?? null,
    enabled: Boolean(path) && (opts.enabled ?? true),
    staleTime: 45 * 60_000,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

const uploadSchema = z.object({
  url: z.string(),
  headers: z.record(z.string(), z.string()),
  publicUrl: z.string().nullable(),
});

/** Ký URL upload (Postgres kiểm quyền ghi) rồi PUT thẳng lên R2 qua Worker. */
export async function uploadFile(
  area: FileArea,
  path: string,
  file: Blob,
  onProgress?: (fraction: number) => void,
): Promise<{ path: string; publicUrl: string | null }> {
  const contentType = file.type || 'application/octet-stream';
  const data = await invokeFunction<unknown>('files', {
    action: 'sign-upload',
    area,
    path,
    contentType,
    size: file.size,
  });
  const signed = uploadSchema.safeParse(data);
  if (!signed.success) throw new ApiError('invalid_input');

  // XHR thay vì fetch để có tiến độ upload.
  await new Promise<void>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', signed.data.url);
    for (const [k, v] of Object.entries(signed.data.headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress?.(e.loaded / e.total);
    };
    xhr.onload = () =>
      xhr.status >= 200 && xhr.status < 300
        ? resolve()
        : reject(new ApiError(xhr.status === 413 ? 'too_large' : 'unknown', xhr.status));
    xhr.onerror = () => reject(new ApiError('network'));
    xhr.send(file);
  });
  return { path, publicUrl: signed.data.publicUrl };
}

/** Xoá file trên R2 (tự chia lô 100 đường dẫn / lần gọi, tuần tự). */
export async function deleteFiles(area: FileArea, paths: readonly string[]) {
  const unique = [...new Set(paths)];
  for (const batch of chunks(unique, DELETE_BATCH)) {
    await invokeFunction('files', { action: 'delete', area, paths: batch });
  }
}

/** Như deleteFiles nhưng không ném lỗi (dọn file sau khi DB đã đổi). true = đã xoá hết. */
export async function deleteFilesQuietly(area: FileArea, paths: readonly string[]) {
  try {
    await deleteFiles(area, paths);
    return true;
  } catch {
    return false;
  }
}

// ---- Chép file trên R2 (nhân bản, D-44) ---------------------------------------------------

/** Cặp file cần chép, do RPC duplicate_item / duplicate_space trả về. */
export interface FileCopyPair {
  from: string;
  to: string;
  area: FileArea;
}

/** Cặp chép lỗi, kèm mã lỗi (source_forbidden, forbidden, source_missing, copy_failed, network…). */
export interface FailedFileCopy extends FileCopyPair {
  error: string;
}

/** Giới hạn mỗi lần gọi `files` action `copy`: 200 cặp, và thân request < 64 KB (Edge Function). */
export const COPY_BATCH = 200;
const COPY_BATCH_CHARS = 48_000;

const copyResultSchema = z.object({
  results: z.array(
    z.object({
      from: z.string(),
      to: z.string(),
      ok: z.boolean(),
      error: z.string().optional(),
    }),
  ),
});

/** Chia cặp thành lô theo khu, ≤ COPY_BATCH cặp và ≤ ~48 000 ký tự mỗi lô. */
export function copyBatches(pairs: readonly FileCopyPair[]): FileCopyPair[][] {
  const out: FileCopyPair[][] = [];
  for (const area of ['content', 'public'] as const) {
    let batch: FileCopyPair[] = [];
    let chars = 0;
    for (const p of pairs) {
      if (p.area !== area) continue;
      const size = p.from.length + p.to.length + 24;
      if (batch.length > 0 && (batch.length >= COPY_BATCH || chars + size > COPY_BATCH_CHARS)) {
        out.push(batch);
        batch = [];
        chars = 0;
      }
      batch.push(p);
      chars += size;
    }
    if (batch.length > 0) out.push(batch);
  }
  return out;
}

/**
 * Chép file trên R2 (CopyObject, không tải về trình duyệt). Chia lô, chạy tuần tự, không ném lỗi:
 * lô lỗi cả lô (mất mạng, hết phiên) thì mọi cặp của lô vào danh sách lỗi. `onProgress(xong, tổng)`
 * sau mỗi lô. Trả các cặp chưa chép được để client cho "Chép lại file".
 */
export async function copyFiles(
  pairs: readonly FileCopyPair[],
  onProgress?: (done: number, total: number) => void,
): Promise<FailedFileCopy[]> {
  const failed: FailedFileCopy[] = [];
  const total = pairs.length;
  let done = 0;
  onProgress?.(0, total);
  for (const batch of copyBatches(pairs)) {
    try {
      const data = await invokeFunction<unknown>('files', {
        action: 'copy',
        area: batch[0]!.area,
        pairs: batch.map(({ from, to }) => ({ from, to })),
      });
      const parsed = copyResultSchema.safeParse(data);
      if (!parsed.success) throw new ApiError('invalid_input');
      const byKey = new Map(parsed.data.results.map((r) => [`${r.from}\n${r.to}`, r]));
      for (const p of batch) {
        const r = byKey.get(`${p.from}\n${p.to}`);
        if (!r?.ok) failed.push({ ...p, error: r?.error ?? 'copy_failed' });
      }
    } catch (err) {
      const code = err instanceof ApiError ? err.code : 'unknown';
      for (const p of batch) failed.push({ ...p, error: code });
    }
    done += batch.length;
    onProgress?.(done, total);
  }
  return failed;
}

export interface CopyFilesVars {
  pairs: readonly FileCopyPair[];
  onProgress?: (done: number, total: number) => void;
}

/** Chép file qua useMutation. Trả cặp lỗi (không ném lỗi). */
export function useCopyFiles() {
  return useMutation({
    mutationFn: ({ pairs, onProgress }: CopyFilesVars) => copyFiles(pairs, onProgress),
  });
}

export interface UploadFileVars {
  area: FileArea;
  path: string;
  file: Blob;
  onProgress?: (fraction: number) => void;
}

/** Upload qua useMutation (component không gọi thẳng hàm ghi). Tiến độ truyền theo từng lần gọi. */
export function useUploadFile() {
  return useMutation({
    mutationFn: ({ area, path, file, onProgress }: UploadFileVars) =>
      uploadFile(area, path, file, onProgress),
  });
}

/** Xoá file qua useMutation. Dùng mutateAsync để mỗi lần gọi tự xử lý lỗi của nó. */
export function useDeleteFiles() {
  return useMutation({
    mutationFn: ({ area, paths }: { area: FileArea; paths: string[] }) => deleteFiles(area, paths),
  });
}
