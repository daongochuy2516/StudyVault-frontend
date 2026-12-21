import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import type { Tables, TablesInsert, TablesUpdate } from '../lib/database.types';
import { db } from './client';
import { ApiError, fromPostgrest } from './errors';
import { queryKeys } from './keys';
import { trashSpace } from './trash';
import { untypedDb } from './untyped';

export type Space = Tables<'spaces'>;
export type SpaceInsert = TablesInsert<'spaces'>;
export type SpaceUpdate = TablesUpdate<'spaces'>;
export type Visibility = 'public' | 'password' | 'members' | 'restricted' | 'private';
export const VISIBILITIES: readonly Visibility[] = [
  'public',
  'password',
  'members',
  'restricted',
  'private',
];

/** Siêu dữ liệu không gian ở trang chủ (kèm số mục xuất bản mà người xem thấy được). */
export type HomeSpace = Pick<
  Space,
  | 'id'
  | 'slug'
  | 'title'
  | 'description_md'
  | 'cover_path'
  | 'accent'
  | 'icon'
  | 'visibility'
  | 'members_skip_password'
  | 'sort_order'
  | 'published_at'
  | 'status'
> & {
  /** Số mục đã xuất bản người xem đọc được (RLS lọc). Không gian còn khoá thì là 0. */
  item_count: number;
};

const HOME_COLUMNS =
  'id, slug, title, description_md, cover_path, accent, icon, visibility, members_skip_password, sort_order, published_at, status, items(count)';

export async function listHomeSpaces(): Promise<HomeSpace[]> {
  const { data, error } = await db()
    .from('spaces')
    .select(HOME_COLUMNS)
    .eq('status', 'published')
    .eq('listed', true)
    .is('deleted_at', null)
    .eq('items.status', 'published')
    .is('items.deleted_at', null)
    .order('sort_order')
    .order('published_at', { ascending: false });
  if (error) throw fromPostgrest(error);
  return data.map(({ items, ...space }) => ({ ...space, item_count: items[0]?.count ?? 0 }));
}

export function useHomeSpaces() {
  return useQuery({ queryKey: queryKeys.spaces.home, queryFn: listHomeSpaces });
}

// space_access trả jsonb: kiểm bằng zod trước khi dùng.
const accessSpaceSchema = z.object({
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
});

const accessSchema = z.object({
  space: accessSpaceSchema.nullable(),
  can_view: z.boolean(),
  reason: z.enum(['ok', 'need_password', 'need_login', 'not_invited', 'not_found']),
  can_edit: z.boolean().optional(),
});

export type SpaceAccess = z.infer<typeof accessSchema>;
export type AccessSpace = z.infer<typeof accessSpaceSchema>;

export async function getSpaceAccess(slug: string): Promise<SpaceAccess> {
  const { data, error } = await db().rpc('space_access', { p_slug: slug });
  if (error) throw fromPostgrest(error);
  const parsed = accessSchema.safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input', undefined, { cause: parsed.error });
  return parsed.data;
}

export function useSpaceAccess(slug: string) {
  return useQuery({
    queryKey: queryKeys.spaces.access(slug),
    queryFn: () => getSpaceAccess(slug),
    staleTime: 10_000,
  });
}

// ---- Admin ---------------------------------------------------------------------------

/**
 * Đọc thẳng bảng spaces (admin thấy hết), bỏ không gian đã xoá. Trang quản trị dùng
 * listEditableSpaces (biên tập viên đọc bảng sẽ thấy cả không gian công khai của người khác);
 * hàm này chỉ còn là đường lui khi Postgres chưa có 011.
 */
export async function listAllSpaces(): Promise<Space[]> {
  const { data, error } = await db()
    .from('spaces')
    .select('*')
    .is('deleted_at', null)
    .order('sort_order')
    .order('created_at', { ascending: false });
  if (error) throw fromPostgrest(error);
  return data;
}

// list_editable_spaces trả setof spaces (chưa có trong database.types.ts): kiểm các cột trang
// quản trị dùng, giữ nguyên phần còn lại.
const editableSpaceSchema = z
  .object({
    id: z.string(),
    slug: z.string(),
    title: z.string(),
    visibility: z.string(),
    status: z.string(),
    listed: z.boolean(),
    owner_id: z.string().nullable(),
    sort_order: z.number(),
    created_at: z.string(),
    updated_at: z.string(),
    deleted_at: z.string().nullable(),
  })
  .passthrough();

/**
 * Không gian người gọi sửa được (admin: mọi không gian; biên tập viên: của mình và được mời sửa).
 * includeTrashed cho thùng rác (Phase 6).
 */
export async function listEditableSpaces(includeTrashed = false): Promise<Space[]> {
  const { data, error } = await untypedDb()
    .rpc('list_editable_spaces', { p_include_trashed: includeTrashed })
    .order('sort_order')
    .order('created_at', { ascending: false });
  if (error) {
    // Postgres chưa có 011 (PGRST202: không có hàm; Deploy Preview dùng prod): khi đó chỉ admin
    // vào được trang quản trị và admin sửa được mọi không gian, nên đọc thẳng bảng là đủ.
    if (error.code === 'PGRST202' && !includeTrashed) return listAllSpaces();
    throw fromPostgrest(error);
  }
  const parsed = z.array(editableSpaceSchema).safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input', undefined, { cause: parsed.error });
  return parsed.data as unknown as Space[];
}

export function useAdminSpaces() {
  return useQuery({ queryKey: queryKeys.spaces.admin, queryFn: () => listEditableSpaces(false) });
}

export interface SpaceRights {
  /** Sửa nội dung (can_edit_space). */
  canEdit: boolean;
  /** Quản lý: mức truy cập, mật khẩu, xuất bản, thành viên, xoá (can_manage_space). */
  canManage: boolean;
  /**
   * Nhân bản mục / cả không gian (can_duplicate_space, 025_fork_toggle, D-55): người quản lý, hoặc
   * người sửa được khi không gian bật "Cho phép nhân bản". Chỉ để ẩn / hiện nút; Postgres tự kiểm.
   */
  canDuplicate: boolean;
}

/** Quyền của người đang xem trên một không gian, hỏi thẳng Postgres (giao diện chỉ phản ánh). */
export async function getSpaceRights(id: string): Promise<SpaceRights> {
  const client = untypedDb();
  const [edit, manage] = await Promise.all([
    client.rpc('can_edit_space', { p_space_id: id }),
    client.rpc('can_manage_space', { p_space_id: id }),
  ]);
  if (edit.error) throw fromPostgrest(edit.error);
  const canEdit = edit.data === true;
  let canManage: boolean;
  if (manage.error) {
    // Postgres chưa có 011 (PGRST202: không có hàm): khi đó chỉ admin sửa được, sửa = quản lý.
    if (manage.error.code !== 'PGRST202') throw fromPostgrest(manage.error);
    canManage = canEdit;
  } else canManage = canEdit && manage.data === true;
  // Chỉ hỏi can_duplicate_space khi kết quả chưa rõ: không sửa được thì không nhân bản được, người
  // quản lý luôn nhân bản được (can_duplicate_from). Hàm chỉ cấp cho `authenticated`, khách chưa
  // đăng nhập (anon, vd. trang bài học có nhúng quiz) gọi sẽ bị 42501.
  if (!canEdit || canManage) return { canEdit, canManage, canDuplicate: canManage };
  const duplicate = await client.rpc('can_duplicate_space', { p_space_id: id });
  let canDuplicate: boolean;
  if (duplicate.error) {
    // Postgres chưa có 025 (PGRST202): luật 022 = chỉ người quản lý nhân bản được.
    if (duplicate.error.code !== 'PGRST202') throw fromPostgrest(duplicate.error);
    canDuplicate = false;
  } else canDuplicate = duplicate.data === true;
  return { canEdit, canManage, canDuplicate };
}

/**
 * Công tắc "Cho phép nhân bản" của không gian (cột `allow_duplicate`, 025). Đọc thẳng dòng vì
 * database.types.ts chỉ có cột này sau gen:types; thiếu cột (Postgres chưa có 025) = tắt.
 */
export function spaceAllowsDuplicate(space: object): boolean {
  return (space as { allow_duplicate?: unknown }).allow_duplicate === true;
}

/** Dòng không gian có cột `allow_duplicate` chưa (Postgres đã chạy 025). */
export function hasDuplicateToggle(space: object): boolean {
  return typeof (space as { allow_duplicate?: unknown }).allow_duplicate === 'boolean';
}

export function useSpaceRights(id: string) {
  return useQuery({
    queryKey: queryKeys.spaces.rights(id),
    queryFn: () => getSpaceRights(id),
    enabled: id !== '',
    staleTime: 30_000,
  });
}

export async function getSpace(id: string): Promise<Space> {
  const { data, error } = await db().from('spaces').select('*').eq('id', id).maybeSingle();
  if (error) throw fromPostgrest(error);
  if (!data) throw new ApiError('not_found');
  return data;
}

export function useAdminSpace(id: string) {
  return useQuery({ queryKey: queryKeys.spaces.detail(id), queryFn: () => getSpace(id) });
}

export async function spaceHasPassword(id: string): Promise<boolean> {
  const { data, error } = await db().rpc('space_has_password', { p_space_id: id });
  if (error) throw fromPostgrest(error);
  return data === true;
}

export function useSpaceHasPassword(id: string) {
  return useQuery({
    queryKey: queryKeys.spaces.hasPassword(id),
    queryFn: () => spaceHasPassword(id),
  });
}

export async function createSpace(input: SpaceInsert): Promise<Space> {
  const { data, error } = await db().from('spaces').insert(input).select('*').single();
  if (error) throw fromPostgrest(error);
  return data;
}

/**
 * Bản vá không gian. `allow_duplicate` (025) chưa có trong database.types.ts tới khi gen:types: khai
 * báo thêm ở đây; chỉ người quản lý đổi được (check_space_row → forbidden_field).
 */
export type SpacePatch = SpaceUpdate & { allow_duplicate?: boolean };

export async function updateSpace(id: string, patch: SpacePatch): Promise<Space> {
  // Ép kiểu: supabase-js chặn khoá thừa so với kiểu sinh tự động (allow_duplicate trước gen:types).
  const { data, error } = await db()
    .from('spaces')
    .update(patch as SpaceUpdate)
    .eq('id', id)
    .select('*')
    .single();
  if (error) throw fromPostgrest(error);
  return data;
}

// Không có hàm xoá thẳng bảng spaces: 022_lockdown thu quyền DELETE của client. Xoá ở giao diện =
// chuyển vào thùng rác (`useSpaceMutations().remove` → trash_space); xoá vĩnh viễn = purge_space.

export async function setSpacePassword(id: string, password: string | null): Promise<number> {
  const { data, error } = await db().rpc('set_space_password', {
    p_space_id: id,
    // Hàm SQL nhận null để gỡ mật khẩu; kiểu sinh tự động chỉ ghi string.
    p_password: password as string,
  });
  if (error) throw fromPostgrest(error);
  return data;
}

export async function publishSpace(id: string, publish: boolean): Promise<string> {
  const { data, error } = await db().rpc('publish_space', { p_space_id: id, p_publish: publish });
  if (error) throw fromPostgrest(error);
  return data;
}

export async function reorderSpaces(ids: string[]): Promise<void> {
  const { error } = await db().rpc('reorder_spaces', { p_ids: ids });
  if (error) throw fromPostgrest(error);
}

/** Mutation của admin cho không gian: tự invalidate mọi key liên quan. */
export function useSpaceMutations() {
  const qc = useQueryClient();
  const invalidate = (id?: string) => {
    void qc.invalidateQueries({ queryKey: queryKeys.spaces.all });
    if (id) void qc.invalidateQueries({ queryKey: queryKeys.items.bySpace(id) });
  };
  return {
    create: useMutation({ mutationFn: createSpace, onSuccess: (s) => invalidate(s.id) }),
    update: useMutation({
      mutationFn: ({ id, patch }: { id: string; patch: SpacePatch }) => updateSpace(id, patch),
      onSuccess: (s) => invalidate(s.id),
    }),
    /** Chuyển không gian vào thùng rác (015_trash, người quản lý). Trả purge_at. */
    remove: useMutation({
      mutationFn: (id: string) => trashSpace(id),
      onSuccess: (_purgeAt, id) => {
        invalidate(id);
        void qc.invalidateQueries({ queryKey: queryKeys.trash.all });
      },
    }),
    setPassword: useMutation({
      mutationFn: ({ id, password }: { id: string; password: string | null }) =>
        setSpacePassword(id, password),
      onSuccess: (_v, vars) => invalidate(vars.id),
    }),
    publish: useMutation({
      mutationFn: ({ id, publish }: { id: string; publish: boolean }) => publishSpace(id, publish),
      onSuccess: (_v, vars) => invalidate(vars.id),
    }),
    reorder: useMutation({ mutationFn: reorderSpaces, onSuccess: () => invalidate() }),
  };
}
