import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { ApiError, fromPostgrest } from './errors';
import { queryKeys } from './keys';
import { callRpc, untypedDb } from './untyped';

// Dấu trang / tô sáng / ghi chú / nét vẽ (supabase/migrations/014_annotations.sql, D-39).
// Tài khoản: bảng annotations (RLS: chỉ chính chủ, chỉ khi còn xem được mục; admin cũng không
// thấy). Khách (kể cả phiên ẩn danh mở khoá mật khẩu): localStorage theo mục, cùng schema zod.
// Đọc nhiều dòng luôn qua RPC my_annotations / my_bookmarks, KHÔNG select thẳng bảng: policy
// select gọi can_view_item mỗi dòng (~2 ms / dòng, 2000 dòng ≈ 4 s), RPC kiểm một lần mỗi mục.
// Ghi / xoá theo id (một dòng) thì đi thẳng bảng.
// Phần này (W8) chỉ dùng kind = 'bookmark'; tô sáng / ghi chú / nét vẽ (W9) dùng chung bảng.

export const ANNOTATION_KINDS = ['bookmark', 'highlight', 'note', 'ink'] as const;
export type AnnotationKind = (typeof ANNOTATION_KINDS)[number];
export const ANNOTATION_COLORS = ['yellow', 'green', 'blue', 'pink', 'purple'] as const;
export type AnnotationColor = (typeof ANNOTATION_COLORS)[number];

/** Giới hạn khớp ràng buộc / trigger của 014 (đổi một bên phải đổi bên kia). */
export const ANNOTATION_LIMITS = {
  perItem: 2000,
  label: 120,
  noteMd: 5000,
  heading: 200,
  quote: 1000,
  context: 64,
  rects: 50,
  maxPage: 100_000,
  maxOffset: 100_000_000,
  /** Khách: số dấu trang tối đa mỗi mục trong localStorage. */
  guestBookmarks: 500,
} as const;

const unit = z.number().min(0).max(1);

/** Vị trí trong bài học: heading (slug, không tiền tố h-), đoạn trích + ngữ cảnh, offset. */
export const lessonAnchorSchema = z.strictObject({
  heading: z.string().min(1).max(ANNOTATION_LIMITS.heading).optional(),
  quote: z.string().max(ANNOTATION_LIMITS.quote).optional(),
  prefix: z.string().max(ANNOTATION_LIMITS.context).optional(),
  suffix: z.string().max(ANNOTATION_LIMITS.context).optional(),
  offset: z.number().int().min(0).max(ANNOTATION_LIMITS.maxOffset).optional(),
});
export type LessonAnchor = z.infer<typeof lessonAnchorSchema>;

/** Vị trí trong PDF: trang (từ 1), các khung [x, y, w, h] chuẩn hoá 0..1, đoạn trích. */
export const pdfAnchorSchema = z.strictObject({
  page: z.number().int().min(1).max(ANNOTATION_LIMITS.maxPage),
  rects: z
    .array(z.tuple([unit, unit, unit, unit]))
    .max(ANNOTATION_LIMITS.rects)
    .optional(),
  quote: z.string().max(ANNOTATION_LIMITS.quote).optional(),
});
export type PdfAnchor = z.infer<typeof pdfAnchorSchema>;

export type AnnotationTarget = 'lesson' | 'pdf';
export type AnchorFor<T extends AnnotationTarget> = T extends 'pdf' ? PdfAnchor : LessonAnchor;

function anchorSchemaFor(target: AnnotationTarget) {
  return target === 'pdf' ? pdfAnchorSchema : lessonAnchorSchema;
}

/** Dấu trang đã chuẩn hoá (của tài khoản hoặc của khách). */
export interface Bookmark<T extends AnnotationTarget = AnnotationTarget> {
  id: string;
  itemId: string;
  anchor: AnchorFor<T>;
  label: string | null;
  createdAt: string;
}

const bookmarkRowSchema = z.object({
  id: z.string(),
  item_id: z.string(),
  anchor: z.unknown(),
  label: z.string().nullable(),
  created_at: z.string(),
});

/** Một phần tử của my_annotations(): dòng của tôi ở mục còn xem được, cũ trước. */
export const annotationRowSchema = z.object({
  id: z.string(),
  item_id: z.string(),
  kind: z.enum(ANNOTATION_KINDS),
  anchor: z.record(z.string(), z.unknown()),
  color: z.enum(ANNOTATION_COLORS).nullable(),
  label: z.string().nullable(),
  note_md: z.string().nullable(),
  ink: z.unknown(),
  created_at: z.string(),
  updated_at: z.string(),
});
export type AnnotationRow = z.infer<typeof annotationRowSchema>;

/** Mảng loại gửi lên RPC: null = mọi loại; mảng rỗng là lỗi (không âm thầm thành "mọi loại"). */
function kindsArg(kinds: readonly AnnotationKind[] | null | undefined): AnnotationKind[] | null {
  if (kinds === null || kinds === undefined) return null;
  if (kinds.length === 0) throw new ApiError('invalid_input', undefined, { detail: 'kinds' });
  return [...kinds];
}

/**
 * my_annotations(p_item_id, p_kinds): dòng của tài khoản ở một mục (hoặc mọi mục khi itemId null)
 * còn xem được, cũ trước. Mục không xem được / không tồn tại → []. Dùng cho trình đọc và xuất dữ
 * liệu (W9) thay cho select thẳng bảng (xem đầu file).
 */
export async function fetchMyAnnotations(
  itemId: string | null,
  kinds?: readonly AnnotationKind[] | null,
): Promise<AnnotationRow[]> {
  const result = await callRpc('my_annotations', { p_item_id: itemId, p_kinds: kindsArg(kinds) });
  return z.array(annotationRowSchema).parse(result ?? []);
}

const guestBookmarkSchema = z.object({
  id: z.string().min(1).max(64),
  anchor: z.unknown(),
  label: z.string().max(ANNOTATION_LIMITS.label).nullable().catch(null),
  createdAt: z.string().max(40),
});

/** Một phần tử của my_bookmarks(): dấu trang còn xem được, mới nhất trước. */
export const myBookmarkSchema = z.object({
  id: z.string(),
  item_id: z.string(),
  title: z.string(),
  type: z.enum(['lesson', 'pdf']),
  space_id: z.string(),
  space_slug: z.string(),
  space_title: z.string(),
  item_slug: z.string(),
  anchor: z.record(z.string(), z.unknown()),
  label: z.string().nullable(),
  created_at: z.string(),
});
export type MyBookmark = z.infer<typeof myBookmarkSchema>;

/** Nguồn dữ liệu: tài khoản (server), khách (localStorage), hay tắt (xem trước, chưa có mục). */
export type BookmarkMode = 'account' | 'guest' | 'off';

/** Khoá localStorage dấu trang của khách cho một mục. */
export function guestBookmarksKey(itemId: string): string {
  return `sv:bookmarks:v1:guest:${itemId}`;
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

/** Đọc dấu trang của khách; dòng hỏng (sửa tay, schema cũ) bị bỏ qua, không làm hỏng cả danh sách. */
export function readGuestBookmarks<T extends AnnotationTarget>(
  itemId: string,
  target: T,
): Bookmark<T>[] {
  let raw: string | null = null;
  try {
    raw = storage()?.getItem(guestBookmarksKey(itemId)) ?? null;
  } catch {
    raw = null;
  }
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const schema = anchorSchemaFor(target);
  const out: Bookmark<T>[] = [];
  for (const entry of data) {
    const row = guestBookmarkSchema.safeParse(entry);
    if (!row.success) continue;
    const anchor = schema.safeParse(row.data.anchor);
    if (!anchor.success) continue;
    out.push({
      id: row.data.id,
      itemId,
      anchor: anchor.data as AnchorFor<T>,
      label: row.data.label,
      createdAt: row.data.createdAt,
    });
  }
  return out;
}

function writeGuestBookmarks(itemId: string, list: readonly Bookmark[]): void {
  const store = storage();
  if (!store) throw new ApiError('storage_unavailable');
  const key = guestBookmarksKey(itemId);
  try {
    if (list.length === 0) store.removeItem(key);
    else
      store.setItem(
        key,
        JSON.stringify(
          list.map((b) => ({ id: b.id, anchor: b.anchor, label: b.label, createdAt: b.createdAt })),
        ),
      );
  } catch (cause) {
    throw new ApiError('storage_unavailable', undefined, { cause });
  }
}

function newId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `g${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
}

function cleanLabel(label: string | null | undefined): string | null {
  const v = (label ?? '').trim();
  return v === '' ? null : Array.from(v).slice(0, ANNOTATION_LIMITS.label).join('');
}

function byCreated(a: Bookmark, b: Bookmark): number {
  return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id.localeCompare(b.id);
}

// ---- Tài khoản: bảng annotations --------------------------------------------------------------

async function fetchAccountBookmarks<T extends AnnotationTarget>(
  itemId: string,
  target: T,
): Promise<Bookmark<T>[]> {
  const rows = await fetchMyAnnotations(itemId, ['bookmark']);
  const schema = anchorSchemaFor(target);
  const out: Bookmark<T>[] = [];
  for (const row of rows) {
    const anchor = schema.safeParse(row.anchor);
    if (!anchor.success) continue;
    out.push({
      id: row.id,
      itemId: row.item_id,
      anchor: anchor.data as AnchorFor<T>,
      label: row.label,
      createdAt: row.created_at,
    });
  }
  return out;
}

async function insertAccountBookmark<T extends AnnotationTarget>(
  itemId: string,
  target: T,
  anchor: AnchorFor<T>,
  label: string | null,
): Promise<Bookmark<T>> {
  const { data, error } = await untypedDb()
    .from('annotations')
    .insert({ item_id: itemId, kind: 'bookmark', anchor, label })
    .select('id, item_id, anchor, label, created_at')
    .single();
  if (error) throw fromPostgrest(error);
  const row = bookmarkRowSchema.parse(data);
  return {
    id: row.id,
    itemId: row.item_id,
    anchor: anchorSchemaFor(target).parse(row.anchor) as AnchorFor<T>,
    label: row.label,
    createdAt: row.created_at,
  };
}

async function deleteAccountAnnotation(id: string): Promise<void> {
  const { error } = await untypedDb().from('annotations').delete().eq('id', id);
  if (error) throw fromPostgrest(error);
}

// ---- Hook ---------------------------------------------------------------------------------------

/**
 * Dấu trang của người đang xem cho một mục (bài học hoặc PDF). `mode` lấy từ danh tính:
 * tài khoản → server, khách → localStorage, 'off' → không đọc gì (danh sách rỗng).
 */
export function useItemBookmarks<T extends AnnotationTarget>(
  itemId: string | undefined,
  target: T,
  mode: BookmarkMode,
) {
  const enabled = mode !== 'off' && !!itemId;
  return useQuery({
    queryKey: queryKeys.annotations.bookmarks(itemId ?? '', mode),
    enabled,
    // Khách: đọc localStorage, đồng bộ và rẻ; không cần thử lại.
    retry: mode === 'guest' ? false : undefined,
    queryFn: async (): Promise<Bookmark<T>[]> => {
      if (!itemId) return [];
      if (mode === 'guest') return readGuestBookmarks(itemId, target).sort(byCreated);
      return fetchAccountBookmarks(itemId, target);
    },
  });
}

export interface AddBookmarkVars<T extends AnnotationTarget> {
  anchor: AnchorFor<T>;
  label?: string | null;
}

function setBookmarks<T extends AnnotationTarget>(
  qc: QueryClient,
  itemId: string,
  mode: BookmarkMode,
  update: (prev: Bookmark<T>[]) => Bookmark<T>[],
) {
  qc.setQueryData<Bookmark<T>[]>(queryKeys.annotations.bookmarks(itemId, mode), (prev) =>
    update(prev ?? []),
  );
}

/** Thêm dấu trang. Anchor kiểm bằng zod trước khi gửi (khớp trigger 014). */
export function useAddBookmark<T extends AnnotationTarget>(
  itemId: string,
  target: T,
  mode: BookmarkMode,
) {
  const qc = useQueryClient();
  return useMutation({
    scope: { id: `bookmarks:${itemId}` },
    mutationFn: async ({ anchor, label }: AddBookmarkVars<T>): Promise<Bookmark<T>> => {
      if (mode === 'off') throw new ApiError('forbidden');
      const parsed = anchorSchemaFor(target).safeParse(anchor);
      if (!parsed.success)
        throw new ApiError('invalid_annotation', undefined, { detail: 'anchor' });
      const clean = parsed.data as AnchorFor<T>;
      const text = cleanLabel(label);
      if (mode === 'account') return insertAccountBookmark(itemId, target, clean, text);
      const list = readGuestBookmarks(itemId, target);
      if (list.length >= ANNOTATION_LIMITS.guestBookmarks) throw new ApiError('annotation_limit');
      const created: Bookmark<T> = {
        id: newId(),
        itemId,
        anchor: clean,
        label: text,
        createdAt: new Date().toISOString(),
      };
      writeGuestBookmarks(itemId, [...list, created]);
      return created;
    },
    onSuccess: (created) => {
      setBookmarks<T>(qc, itemId, mode, (prev) =>
        prev.some((b) => b.id === created.id) ? prev : [...prev, created].sort(byCreated),
      );
      if (mode === 'account') void qc.invalidateQueries({ queryKey: queryKeys.annotations.mine });
    },
  });
}

/** Xoá một dấu trang (theo id). Dòng đã ẩn vì mất quyền thì dùng useDeleteMyAnnotations. */
export function useDeleteBookmark<T extends AnnotationTarget>(
  itemId: string,
  target: T,
  mode: BookmarkMode,
) {
  const qc = useQueryClient();
  return useMutation({
    scope: { id: `bookmarks:${itemId}` },
    mutationFn: async (id: string): Promise<string> => {
      if (mode === 'off') throw new ApiError('forbidden');
      if (mode === 'account') await deleteAccountAnnotation(id);
      else
        writeGuestBookmarks(
          itemId,
          readGuestBookmarks(itemId, target).filter((b) => b.id !== id),
        );
      return id;
    },
    onSuccess: (id) => {
      setBookmarks<T>(qc, itemId, mode, (prev) => prev.filter((b) => b.id !== id));
      if (mode === 'account') void qc.invalidateQueries({ queryKey: queryKeys.annotations.mine });
    },
  });
}

/** my_bookmarks(): mọi dấu trang của tài khoản còn xem được (trang /me, W9). */
export function useMyBookmarks(enabled = true) {
  return useQuery({
    queryKey: queryKeys.annotations.mine,
    enabled,
    queryFn: async () => z.array(myBookmarkSchema).parse(await callRpc('my_bookmarks', {})),
  });
}

export interface DeleteMyAnnotationsVars {
  /** null / bỏ trống = mọi mục. */
  itemId?: string | null;
  /** null / bỏ trống = mọi loại. Mảng rỗng là lỗi invalid_input (không xoá gì). */
  kinds?: readonly AnnotationKind[] | null;
}

/**
 * delete_my_annotations: xoá dòng của chính mình (kể cả dòng đã bị ẩn vì mất quyền xem mục).
 * Trả số dòng đã xoá. Chỉ tài khoản; khách xoá localStorage bằng useDeleteBookmark.
 */
export function useDeleteMyAnnotations() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ itemId, kinds }: DeleteMyAnnotationsVars = {}) => {
      // kinds: [] → invalid_input (server cũng từ chối); KHÔNG đổi thành null = xoá mọi loại.
      const result = await callRpc('delete_my_annotations', {
        p_item_id: itemId ?? null,
        p_kinds: kindsArg(kinds),
      });
      return z.number().int().min(0).parse(result);
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.annotations.all });
    },
  });
}

// ---- Tô sáng / ghi chú / nét vẽ (W9, P6-14) -----------------------------------------------------
// Cùng bảng annotations. Một dòng = một đoạn tô sáng (kind 'highlight', thêm ghi chú thì thành
// 'note') hoặc một nét vẽ trên trang PDF (kind 'ink', mỗi nét một dòng để tẩy xoá được từng nét).
// Tài khoản: ghi từng dòng thẳng vào bảng (RLS + trigger 014), cập nhật lạc quan; id sinh ở máy
// nên sửa / xoá ngay sau khi thêm không phải chờ server. Khách: localStorage
// sv:annot:v1:guest:<itemId>, cùng schema zod với dòng server.

/** Loại dòng của trình đọc (không gồm dấu trang, W8 lo phần đó). */
export const READER_KINDS = ['highlight', 'note', 'ink'] as const;
export type ReaderKind = (typeof READER_KINDS)[number];

export const INK_LIMITS = {
  /** Ràng buộc annotations_ink_check: octet_length(ink::text) ≤ 65536. */
  bytes: 65_536,
  maxPoints: 8_000,
  /** Bề rộng nét theo tỉ lệ bề rộng trang (đổi zoom nét vẫn đúng cỡ). */
  minWidth: 0.0005,
  maxWidth: 0.05,
} as const;

/** Khách: số dòng tô sáng / ghi chú / nét vẽ tối đa mỗi mục trên máy. */
export const GUEST_ANNOTATION_LIMIT = 500;

/** Nét vẽ: toạ độ chuẩn hoá 0..1 theo khung trang (x theo bề rộng, y theo chiều cao). */
export const inkStrokeSchema = z.strictObject({
  v: z.literal(1),
  width: z.number().min(INK_LIMITS.minWidth).max(INK_LIMITS.maxWidth),
  points: z
    .array(z.tuple([unit, unit]))
    .min(1)
    .max(INK_LIMITS.maxPoints),
});
export type InkStroke = z.infer<typeof inkStrokeSchema>;

/**
 * Cỡ của `ink::text` phía Postgres: jsonb in ra thêm một dấu cách sau mỗi dấu phẩy / hai chấm,
 * nên JSON.stringify ngắn hơn. Nét vẽ chỉ có số và khoá ASCII nên đếm ký tự = đếm byte.
 */
export function inkTextBytes(ink: unknown): number {
  const s = JSON.stringify(ink) ?? '';
  let extra = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c === 44 /* , */ || c === 58 /* : */) extra++;
  }
  return s.length + extra;
}

/** Ràng buộc annotations_anchor_check: octet_length(anchor::text) ≤ 4096. */
export const ANCHOR_BYTES = 4096;

const SURROGATE = /[\uD800-\uDFFF]/;

/** Bỏ nửa cặp surrogate lẻ: jsonb của Postgres từ chối "\udXXX" đứng một mình (lỗi 22P02). */
export function wellFormedText(s: string): string {
  if (!SURROGATE.test(s)) return s;
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0xd800 && c <= 0xdbff) {
      const next = s.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        out += s.slice(i, i + 2);
        i++;
      }
      continue;
    }
    if (c >= 0xdc00 && c <= 0xdfff) continue;
    out += s[i];
  }
  return out;
}

/** Cắt còn tối đa `max` đơn vị UTF-16, không tách đôi một cặp surrogate (emoji, chữ hiếm…). */
export function clipText(s: string, max: number): string {
  if (s.length <= max) return s;
  let end = Math.max(0, max);
  const last = s.charCodeAt(end - 1);
  if (end > 0 && last >= 0xd800 && last <= 0xdbff) end--;
  return s.slice(0, end);
}

/** Số byte một ký tự (điểm mã) chiếm trong `anchor::text`: UTF-8, thoát JSON, dấu cách của jsonb. */
function charTextBytes(cp: number): number {
  if (cp === 0x22 || cp === 0x5c) return 2; // \" \\
  if (cp < 0x20) return 6; // \u00XX (đủ cho \n, \t…)
  if (cp === 0x2c || cp === 0x3a) return 2; // , : (đếm như dấu phân cách: thừa thì an toàn)
  if (cp < 0x80) return 1;
  if (cp < 0x800) return 2;
  if (cp < 0x10000) return 3;
  return 4;
}

/**
 * Cỡ (byte) của `anchor::text` phía Postgres, làm tròn lên: UTF-8 của JSON.stringify, thêm một
 * byte cho mỗi dấu phẩy / hai chấm (jsonb in ", " và ": "; đếm cả dấu trong chuỗi, thừa thì an toàn).
 */
export function anchorTextBytes(anchor: unknown): number {
  const s = JSON.stringify(anchor) ?? '';
  let bytes = 0;
  for (const ch of s) {
    const cp = ch.codePointAt(0) ?? 0;
    // Trong JSON.stringify, " và \ ngoài chuỗi chỉ là cú pháp (1 byte): charTextBytes tính 2, thừa.
    bytes += charTextBytes(cp);
  }
  return bytes;
}

/** Phần đầu dài nhất của `s` (theo điểm mã) mà `anchor::text` của nó không quá `budget` byte. */
function fitTextBytes(s: string, budget: number): string {
  let used = 0;
  let end = 0;
  for (const ch of s) {
    const b = charTextBytes(ch.codePointAt(0) ?? 0);
    if (used + b > budget) break;
    used += b;
    end += ch.length;
  }
  return s.slice(0, end);
}

/**
 * Đưa anchor về đúng ràng buộc của 014 trước khi ghi: chuỗi không có surrogate lẻ, cả anchor không
 * quá ANCHOR_BYTES byte (chữ CJK / có dấu 3 byte mỗi ký tự: 1000 ký tự + 50 khung PDF vượt 4 KB,
 * server báo 23514 "dữ liệu không hợp lệ"). Thừa thì bỏ dần thứ ít quan trọng: bài học bỏ ngữ cảnh
 * trước / sau, rồi heading, cuối cùng mới cắt đoạn trích; PDF cắt đoạn trích (chỉ để hiển thị),
 * thêm "…".
 */
export function fitAnchor<A extends LessonAnchor | PdfAnchor>(
  target: AnnotationTarget,
  anchor: A,
): A {
  const out: Record<string, unknown> = { ...anchor };
  for (const k of ['heading', 'quote', 'prefix', 'suffix'] as const) {
    const v = out[k];
    if (typeof v === 'string') out[k] = wellFormedText(v);
  }
  if (anchorTextBytes(out) <= ANCHOR_BYTES) return out as A;
  if (target === 'lesson') {
    for (const k of ['prefix', 'suffix', 'heading'] as const) {
      delete out[k];
      if (anchorTextBytes(out) <= ANCHOR_BYTES) return out as A;
    }
  }
  const quote = typeof out.quote === 'string' ? out.quote : '';
  const ellipsis = target === 'pdf' ? '…' : '';
  const rest = anchorTextBytes({ ...out, quote: '' });
  const kept = fitTextBytes(quote, ANCHOR_BYTES - rest - charTextBytes(0x2026)).trimEnd();
  if (kept === '') delete out.quote;
  else out.quote = kept === quote ? kept : kept + ellipsis;
  return out as A;
}

/** Tô sáng / ghi chú / nét vẽ đã chuẩn hoá (của tài khoản hoặc của khách). */
export interface ReaderAnnotation<T extends AnnotationTarget = AnnotationTarget> {
  id: string;
  itemId: string;
  kind: ReaderKind;
  anchor: AnchorFor<T>;
  color: AnnotationColor;
  noteMd: string | null;
  ink: InkStroke | null;
  createdAt: string;
  updatedAt: string;
}

/** Dòng khách trong localStorage (anchor / ink kiểm tiếp bằng schema của server). */
const guestAnnotationSchema = z.object({
  id: z.string().min(1).max(64),
  kind: z.enum(READER_KINDS),
  anchor: z.unknown(),
  color: z.enum(ANNOTATION_COLORS).catch('yellow'),
  noteMd: z.string().max(ANNOTATION_LIMITS.noteMd).nullable().catch(null),
  ink: z.unknown().optional(),
  createdAt: z.string().max(40),
  updatedAt: z.string().max(40).optional(),
});

/** Khoá localStorage tô sáng / ghi chú / nét vẽ của khách cho một mục. */
export function guestAnnotationsKey(itemId: string): string {
  return `sv:annot:v1:guest:${itemId}`;
}

/** Ghi chú rỗng (chỉ khoảng trắng) = không có ghi chú. */
export function cleanNote(note: string | null | undefined): string | null {
  const v = (note ?? '').trim();
  if (v === '') return null;
  return v.length > ANNOTATION_LIMITS.noteMd ? v.slice(0, ANNOTATION_LIMITS.noteMd) : v;
}

/** Loại dòng tô sáng theo ghi chú: có ghi chú → 'note'. Nét vẽ giữ 'ink'. */
export function kindFor(kind: ReaderKind, noteMd: string | null): ReaderKind {
  if (kind === 'ink') return 'ink';
  return noteMd ? 'note' : 'highlight';
}

/**
 * Chuẩn hoá + kiểm một dòng trước khi ghi (khớp trigger check_annotation_row của 014): anchor đúng
 * hình dạng theo loại mục, nét vẽ chỉ cho PDF và ≤ 64 KB, tô sáng phải có đoạn trích (bài học) hoặc
 * khung (PDF). Sai → ApiError('invalid_annotation', detail anchor | ink).
 */
export function parseReaderAnnotation<T extends AnnotationTarget>(
  target: T,
  input: {
    kind: ReaderKind;
    anchor: unknown;
    color?: AnnotationColor | null;
    noteMd?: string | null;
    ink?: unknown;
  },
): Pick<ReaderAnnotation<T>, 'kind' | 'anchor' | 'color' | 'noteMd' | 'ink'> {
  const parsed = anchorSchemaFor(target).safeParse(input.anchor);
  if (!parsed.success) throw new ApiError('invalid_annotation', undefined, { detail: 'anchor' });
  const anchor = fitAnchor(target, parsed.data) as AnchorFor<T>;
  const color = ANNOTATION_COLORS.includes(input.color as AnnotationColor)
    ? (input.color as AnnotationColor)
    : 'yellow';
  if (input.kind === 'ink') {
    const ink = inkStrokeSchema.safeParse(input.ink);
    if (target !== 'pdf' || !ink.success || inkTextBytes(ink.data) > INK_LIMITS.bytes) {
      throw new ApiError('invalid_annotation', undefined, { detail: 'ink' });
    }
    return { kind: 'ink', anchor, color, noteMd: null, ink: ink.data };
  }
  if (input.ink !== undefined && input.ink !== null) {
    throw new ApiError('invalid_annotation', undefined, { detail: 'ink' });
  }
  const a = anchor as LessonAnchor & PdfAnchor;
  const placed = target === 'pdf' ? (a.rects?.length ?? 0) > 0 : (a.quote ?? '').trim() !== '';
  if (!placed) throw new ApiError('invalid_annotation', undefined, { detail: 'anchor' });
  const noteMd = cleanNote(input.noteMd);
  return {
    kind: kindFor(input.kind, noteMd),
    anchor,
    color,
    noteMd,
    ink: null,
  };
}

/** Đọc dòng của khách; dòng hỏng bị bỏ qua (không làm hỏng cả danh sách). */
export function readGuestAnnotations<T extends AnnotationTarget>(
  itemId: string,
  target: T,
): ReaderAnnotation<T>[] {
  let raw: string | null = null;
  try {
    raw = storage()?.getItem(guestAnnotationsKey(itemId)) ?? null;
  } catch {
    raw = null;
  }
  if (!raw) return [];
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(data)) return [];
  const out: ReaderAnnotation<T>[] = [];
  for (const entry of data) {
    const row = guestAnnotationSchema.safeParse(entry);
    if (!row.success) continue;
    try {
      const clean = parseReaderAnnotation(target, row.data);
      out.push({
        id: row.data.id,
        itemId,
        ...clean,
        createdAt: row.data.createdAt,
        updatedAt: row.data.updatedAt ?? row.data.createdAt,
      });
    } catch {
      // Dòng sai hình dạng (sửa tay, schema cũ): bỏ qua.
    }
  }
  return out.sort(byCreatedAt);
}

function writeGuestAnnotations(itemId: string, list: readonly ReaderAnnotation[]): void {
  const store = storage();
  if (!store) throw new ApiError('storage_unavailable');
  const key = guestAnnotationsKey(itemId);
  try {
    if (list.length === 0) store.removeItem(key);
    else
      store.setItem(
        key,
        JSON.stringify(
          list.map((a) => ({
            id: a.id,
            kind: a.kind,
            anchor: a.anchor,
            color: a.color,
            noteMd: a.noteMd,
            ink: a.ink ?? undefined,
            createdAt: a.createdAt,
            updatedAt: a.updatedAt,
          })),
        ),
      );
  } catch (cause) {
    throw new ApiError('storage_unavailable', undefined, { cause });
  }
}

function byCreatedAt(a: { createdAt: string; id: string }, b: { createdAt: string; id: string }) {
  return a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id.localeCompare(b.id);
}

/** uuid cho dòng mới (server nhận id do client đặt: cột id có trong quyền insert). */
export function newAnnotationId(): string {
  return newUuid();
}

function newUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  // Trình duyệt rất cũ: uuid v4 từ Math.random (chỉ cần không trùng trong một người, một mục).
  const hex = (n: number) =>
    Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('');
  return `${hex(8)}-${hex(4)}-4${hex(3)}-${'89ab'[Math.floor(Math.random() * 4)]}${hex(3)}-${hex(12)}`;
}

function rowToAnnotation<T extends AnnotationTarget>(
  target: T,
  row: AnnotationRow,
): ReaderAnnotation<T> | null {
  if (row.kind === 'bookmark') return null;
  try {
    const clean = parseReaderAnnotation(target, {
      kind: row.kind,
      anchor: row.anchor,
      color: row.color,
      noteMd: row.note_md,
      ink: row.ink ?? undefined,
    });
    // Giữ đúng loại đã lưu (một ghi chú cũ có thể mất chữ do sửa tay vẫn hiện như tô sáng).
    return {
      id: row.id,
      itemId: row.item_id,
      ...clean,
      createdAt: row.created_at,
      updatedAt: row.updated_at,
    };
  } catch {
    return null;
  }
}

const ROW_COLUMNS = 'id, item_id, kind, anchor, color, label, note_md, ink, created_at, updated_at';

async function insertAccountRows<T extends AnnotationTarget>(
  target: T,
  rows: readonly ReaderAnnotation<T>[],
): Promise<ReaderAnnotation<T>[]> {
  const { data, error } = await untypedDb()
    .from('annotations')
    .insert(
      rows.map((a) => ({
        id: a.id,
        item_id: a.itemId,
        kind: a.kind,
        anchor: a.anchor,
        color: a.color,
        note_md: a.noteMd,
        ink: a.ink,
      })),
    )
    .select(ROW_COLUMNS);
  if (error) throw fromPostgrest(error);
  const parsed = z.array(annotationRowSchema).parse(data ?? []);
  return parsed
    .map((r) => rowToAnnotation(target, r))
    .filter((a): a is ReaderAnnotation<T> => a !== null);
}

/**
 * Tô sáng / ghi chú / nét vẽ của người đang xem cho một mục, cũ trước. `mode` như dấu trang
 * (useBookmarkMode): tài khoản → server (my_annotations), khách → localStorage, 'off' → tắt.
 */
export function useItemAnnotations<T extends AnnotationTarget>(
  itemId: string | undefined,
  target: T,
  mode: BookmarkMode,
) {
  return useQuery({
    queryKey: queryKeys.annotations.item(itemId ?? '', mode),
    enabled: mode !== 'off' && !!itemId,
    retry: mode === 'guest' ? false : undefined,
    queryFn: async (): Promise<ReaderAnnotation<T>[]> => {
      if (!itemId) return [];
      if (mode === 'guest') return readGuestAnnotations(itemId, target);
      const rows = await fetchMyAnnotations(itemId, READER_KINDS);
      return rows
        .map((r) => rowToAnnotation(target, r))
        .filter((a): a is ReaderAnnotation<T> => a !== null);
    },
  });
}

export interface NewAnnotationVars<T extends AnnotationTarget> {
  /** newAnnotationId() */
  id: string;
  kind: 'highlight' | 'ink';
  anchor: AnchorFor<T>;
  color: AnnotationColor;
  noteMd?: string | null;
  ink?: InkStroke | null;
}

export interface UpdateAnnotationVars {
  id: string;
  color?: AnnotationColor;
  /** undefined = giữ nguyên; null / '' = bỏ ghi chú. */
  noteMd?: string | null;
}

type ListCtx<T extends AnnotationTarget> = { prev: ReaderAnnotation<T>[] | undefined };

function useAnnotationCache<T extends AnnotationTarget>(itemId: string, mode: BookmarkMode) {
  const qc = useQueryClient();
  const key = queryKeys.annotations.item(itemId, mode);
  return {
    qc,
    /** Huỷ lượt đọc đang chạy (kẻo ghi đè bản lạc quan), chụp bản cũ, áp bản mới. */
    async optimistic(
      update: (prev: ReaderAnnotation<T>[]) => ReaderAnnotation<T>[],
    ): Promise<ListCtx<T>> {
      await qc.cancelQueries({ queryKey: key });
      const prev = qc.getQueryData<ReaderAnnotation<T>[]>(key);
      qc.setQueryData<ReaderAnnotation<T>[]>(key, update(prev ?? []));
      return { prev };
    },
    rollback(ctx: ListCtx<T> | undefined) {
      if (ctx) qc.setQueryData(key, ctx.prev);
    },
    set(update: (prev: ReaderAnnotation<T>[]) => ReaderAnnotation<T>[]) {
      qc.setQueryData<ReaderAnnotation<T>[]>(key, (prev) => update(prev ?? []));
    },
    settledAccount() {
      // Trang /me đọc ghi chú mọi mục: đánh dấu cũ để lần mở sau đọc lại.
      if (mode === 'account') void qc.invalidateQueries({ queryKey: queryKeys.annotations.notes });
    },
  };
}

/**
 * Thêm một đoạn tô sáng (có thể kèm ghi chú) hoặc một nét vẽ. Cập nhật lạc quan. `id` do nơi gọi
 * sinh bằng newAnnotationId(): dòng lạc quan mang đúng id sẽ lưu, nên sửa / xoá ngay sau khi thêm
 * (cùng scope, chạy nối tiếp) không phải chờ server trả id.
 */
export function useAddAnnotation<T extends AnnotationTarget>(
  itemId: string,
  target: T,
  mode: BookmarkMode,
) {
  const cache = useAnnotationCache<T>(itemId, mode);
  const build = (vars: NewAnnotationVars<T>): ReaderAnnotation<T> => {
    const now = new Date().toISOString();
    return {
      id: vars.id,
      itemId,
      ...parseReaderAnnotation(target, vars),
      createdAt: now,
      updatedAt: now,
    };
  };
  return useMutation({
    scope: { id: `annotations:${itemId}` },
    onMutate: async (vars: NewAnnotationVars<T>) => {
      if (mode === 'off') return { prev: undefined };
      let row: ReaderAnnotation<T>;
      try {
        row = build(vars);
      } catch {
        return { prev: undefined }; // mutationFn báo lỗi, không có gì để hiện trước
      }
      return cache.optimistic((prev) => [...prev.filter((a) => a.id !== row.id), row]);
    },
    mutationFn: async (vars: NewAnnotationVars<T>): Promise<ReaderAnnotation<T>> => {
      if (mode === 'off') throw new ApiError('forbidden');
      const row = build(vars);
      if (mode === 'account') {
        const [saved] = await insertAccountRows(target, [row]);
        return saved ?? row;
      }
      const list = readGuestAnnotations(itemId, target);
      if (list.length >= GUEST_ANNOTATION_LIMIT) throw new ApiError('annotation_limit');
      writeGuestAnnotations(itemId, [...list.filter((a) => a.id !== row.id), row]);
      return row;
    },
    onError: (_e, _vars, ctx) => cache.rollback(ctx),
    onSuccess: (saved) => {
      cache.set((prev) => [...prev.filter((a) => a.id !== saved.id), saved].sort(byCreatedAt));
      cache.settledAccount();
    },
  });
}

/** Đổi màu / ghi chú của một dòng tô sáng. Cập nhật lạc quan. */
export function useUpdateAnnotation<T extends AnnotationTarget>(
  itemId: string,
  target: T,
  mode: BookmarkMode,
) {
  const cache = useAnnotationCache<T>(itemId, mode);
  const apply = (a: ReaderAnnotation<T>, vars: UpdateAnnotationVars): ReaderAnnotation<T> => {
    const noteMd = vars.noteMd === undefined ? a.noteMd : cleanNote(vars.noteMd);
    return {
      ...a,
      color: vars.color ?? a.color,
      noteMd: a.kind === 'ink' ? null : noteMd,
      kind: kindFor(a.kind, noteMd),
      updatedAt: new Date().toISOString(),
    };
  };
  return useMutation({
    scope: { id: `annotations:${itemId}` },
    onMutate: (vars: UpdateAnnotationVars) =>
      cache.optimistic((prev) => prev.map((a) => (a.id === vars.id ? apply(a, vars) : a))),
    mutationFn: async (vars: UpdateAnnotationVars): Promise<UpdateAnnotationVars> => {
      if (mode === 'off') throw new ApiError('forbidden');
      if (vars.color !== undefined && !ANNOTATION_COLORS.includes(vars.color)) {
        throw new ApiError('invalid_input');
      }
      if (mode === 'account') {
        const patch: Record<string, unknown> = {};
        if (vars.color !== undefined) patch.color = vars.color;
        if (vars.noteMd !== undefined) {
          const noteMd = cleanNote(vars.noteMd);
          patch.note_md = noteMd;
          patch.kind = noteMd ? 'note' : 'highlight';
        }
        if (Object.keys(patch).length === 0) return vars;
        // Nét vẽ không có ghi chú: chỉ đổi màu (lọc kind để không biến nét vẽ thành tô sáng).
        let q = untypedDb().from('annotations').update(patch).eq('id', vars.id);
        if (vars.noteMd !== undefined) q = q.neq('kind', 'ink');
        const { error } = await q;
        if (error) throw fromPostgrest(error);
        return vars;
      }
      const list = readGuestAnnotations(itemId, target);
      writeGuestAnnotations(
        itemId,
        list.map((a) => (a.id === vars.id ? apply(a, vars) : a)),
      );
      return vars;
    },
    onError: (_e, _vars, ctx) => cache.rollback(ctx),
    onSuccess: () => cache.settledAccount(),
  });
}

/** Xoá một dòng (tô sáng, ghi chú hoặc một nét vẽ: cục tẩy). Cập nhật lạc quan. */
export function useDeleteAnnotation<T extends AnnotationTarget>(
  itemId: string,
  target: T,
  mode: BookmarkMode,
) {
  const cache = useAnnotationCache<T>(itemId, mode);
  return useMutation({
    scope: { id: `annotations:${itemId}` },
    onMutate: (id: string) => cache.optimistic((prev) => prev.filter((a) => a.id !== id)),
    mutationFn: async (id: string): Promise<string> => {
      if (mode === 'off') throw new ApiError('forbidden');
      if (mode === 'account') await deleteAccountAnnotation(id);
      else
        writeGuestAnnotations(
          itemId,
          readGuestAnnotations(itemId, target).filter((a) => a.id !== id),
        );
      return id;
    },
    onError: (_e, _id, ctx) => cache.rollback(ctx),
    onSuccess: () => cache.settledAccount(),
  });
}

/** Khoá "Để sau" của lời mời chuyển ghi chú khách lên tài khoản (theo phiên trình duyệt). */
export function guestMoveDismissKey(itemId: string): string {
  return `sv:annot:v1:move-dismissed:${itemId}`;
}

/**
 * Chuyển tô sáng / ghi chú / nét vẽ khách lưu trên máy (cho mục này) lên tài khoản: một lệnh
 * insert nhiều dòng (một câu lệnh, cả lô cùng thành công hoặc cùng thất bại), xong thì xoá bản
 * trên máy. Chỉ dùng khi mode = 'account'.
 */
export function useMoveGuestAnnotations<T extends AnnotationTarget>(itemId: string, target: T) {
  const qc = useQueryClient();
  return useMutation({
    scope: { id: `annotations:${itemId}` },
    mutationFn: async (): Promise<number> => {
      const list = readGuestAnnotations(itemId, target);
      if (list.length === 0) return 0;
      // id mới: dòng khách có thể mang id không phải uuid (trình duyệt cũ).
      await insertAccountRows(
        target,
        list.map((a) => ({ ...a, id: newUuid() })),
      );
      writeGuestAnnotations(itemId, []);
      return list.length;
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: queryKeys.annotations.item(itemId, 'account') });
      void qc.invalidateQueries({ queryKey: queryKeys.annotations.item(itemId, 'guest') });
      void qc.invalidateQueries({ queryKey: queryKeys.annotations.notes });
    },
  });
}

// ---- Trang /me: ghi chú của tôi ở mọi mục -------------------------------------------------------

const noteItemSchema = z.object({
  id: z.string(),
  title: z.string(),
  slug: z.string(),
  type: z.string(),
  deleted_at: z.string().nullable().optional(),
  spaces: z
    .object({
      slug: z.string(),
      title: z.string(),
      deleted_at: z.string().nullable().optional(),
    })
    .nullable(),
});

export interface MyNote {
  id: string;
  kind: 'highlight' | 'note';
  color: AnnotationColor;
  quote: string | null;
  noteMd: string | null;
  /** Bài học: slug heading (không tiền tố h-). */
  heading: string | null;
  /** PDF: trang (từ 1). */
  page: number | null;
  updatedAt: string;
}

export interface MyNoteGroup {
  itemId: string;
  title: string;
  type: 'lesson' | 'pdf';
  itemSlug: string;
  spaceSlug: string;
  spaceTitle: string;
  notes: MyNote[];
  /** Mới nhất trong nhóm (xếp nhóm). */
  latest: string;
}

/** Gom ghi chú theo mục (mục mới sửa gần nhất trước; trong mục: cũ trước như thứ tự đọc). */
export function groupMyNotes(
  rows: readonly AnnotationRow[],
  items: readonly z.infer<typeof noteItemSchema>[],
): MyNoteGroup[] {
  const byId = new Map(items.map((i) => [i.id, i] as const));
  const groups = new Map<string, MyNoteGroup>();
  for (const row of rows) {
    if (row.kind !== 'highlight' && row.kind !== 'note') continue;
    const item = byId.get(row.item_id);
    if (!item || item.deleted_at || !item.spaces || item.spaces.deleted_at) continue;
    if (item.type !== 'lesson' && item.type !== 'pdf') continue;
    let g = groups.get(item.id);
    if (!g) {
      g = {
        itemId: item.id,
        title: item.title,
        type: item.type,
        itemSlug: item.slug,
        spaceSlug: item.spaces.slug,
        spaceTitle: item.spaces.title,
        notes: [],
        latest: row.updated_at,
      };
      groups.set(item.id, g);
    }
    const a = row.anchor as Record<string, unknown>;
    g.notes.push({
      id: row.id,
      kind: row.kind,
      color: row.color ?? 'yellow',
      quote: typeof a.quote === 'string' ? a.quote : null,
      noteMd: row.note_md,
      heading: typeof a.heading === 'string' ? a.heading : null,
      page: typeof a.page === 'number' ? a.page : null,
      updatedAt: row.updated_at,
    });
    if (row.updated_at > g.latest) g.latest = row.updated_at;
  }
  return [...groups.values()].sort((x, y) =>
    x.latest < y.latest ? 1 : x.latest > y.latest ? -1 : x.title.localeCompare(y.title, 'vi'),
  );
}

/** Số id mỗi lần hỏi bảng items (URL của PostgREST có giới hạn độ dài). */
const ITEM_CHUNK = 100;

/**
 * Tô sáng / ghi chú của tài khoản ở mọi mục còn xem được (my_annotations), kèm tên mục và không gian
 * đọc thẳng bảng items (RLS: chỉ mục còn xem được), gom theo mục. Nét vẽ không liệt kê (chỉ có nghĩa
 * trên trang PDF).
 */
export function useMyNotes(enabled = true) {
  return useQuery({
    queryKey: queryKeys.annotations.notes,
    enabled,
    queryFn: async (): Promise<MyNoteGroup[]> => {
      const rows = await fetchMyAnnotations(null, ['highlight', 'note']);
      const ids = [...new Set(rows.map((r) => r.item_id))];
      const items: z.infer<typeof noteItemSchema>[] = [];
      for (let i = 0; i < ids.length; i += ITEM_CHUNK) {
        const { data, error } = await untypedDb()
          .from('items')
          .select('id, title, slug, type, deleted_at, spaces(slug, title, deleted_at)')
          .in('id', ids.slice(i, i + ITEM_CHUNK));
        if (error) throw fromPostgrest(error);
        items.push(...z.array(noteItemSchema).parse(data ?? []));
      }
      return groupMyNotes(rows, items);
    },
  });
}

/**
 * Xoá mọi tô sáng / ghi chú / nét vẽ của mục này (giữ dấu trang). Tài khoản: delete_my_annotations
 * (một RPC, xoá cả dòng đã ẩn vì mất quyền); khách: xoá bản trên máy. Trả số dòng đã xoá.
 */
export function useClearItemAnnotations<T extends AnnotationTarget>(
  itemId: string,
  target: T,
  mode: BookmarkMode,
) {
  const qc = useQueryClient();
  return useMutation({
    scope: { id: `annotations:${itemId}` },
    mutationFn: async (): Promise<number> => {
      if (mode === 'off') throw new ApiError('forbidden');
      if (mode === 'account') {
        const result = await callRpc('delete_my_annotations', {
          p_item_id: itemId,
          p_kinds: [...READER_KINDS],
        });
        return z.number().int().min(0).parse(result);
      }
      const n = readGuestAnnotations(itemId, target).length;
      writeGuestAnnotations(itemId, []);
      return n;
    },
    onSuccess: () => {
      qc.setQueryData(queryKeys.annotations.item(itemId, mode), []);
      if (mode === 'account') void qc.invalidateQueries({ queryKey: queryKeys.annotations.notes });
    },
  });
}

/** Số dòng khách còn trên máy cho mục này (để mời chuyển lên tài khoản). */
export function guestAnnotationCount(itemId: string, target: AnnotationTarget): number {
  return readGuestAnnotations(itemId, target).length;
}

function sessionStore(): Storage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    return null;
  }
}

/** Người dùng đã bấm "Để sau" cho lời mời chuyển ghi chú của mục này (trong phiên trình duyệt). */
export function isGuestMoveDismissed(itemId: string): boolean {
  try {
    return sessionStore()?.getItem(guestMoveDismissKey(itemId)) === '1';
  } catch {
    return false;
  }
}

export function dismissGuestMove(itemId: string): void {
  try {
    sessionStore()?.setItem(guestMoveDismissKey(itemId), '1');
  } catch {
    // sessionStorage bị chặn: lời mời hiện lại lần sau, vô hại
  }
}
