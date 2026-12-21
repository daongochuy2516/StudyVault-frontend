// Dọn dữ liệu e2e qua thùng rác. Từ 022_lockdown không client nào (kể cả admin) xoá thẳng bảng
// items / spaces được (PostgREST trả 403); đường duy nhất là trash_* rồi purge_* của 015 (purge còn
// xếp file R2 vào storage_gc_queue). Lỗi thì ném ra: dọn hỏng phải hiện trong báo cáo, không được
// để dữ liệu test dồn lại im lặng trên stack test dùng chung.

/** Supabase cần gọi: URL gốc, publishable key, access token của người dọn (thường là admin). */
export interface RestTarget {
  api: string;
  key: string;
  bearer: string;
}

async function call(target: RestTarget, path: string, init: RequestInit): Promise<unknown> {
  const res = await fetch(`${target.api.replace(/\/$/, '')}/rest/v1/${path}`, {
    ...init,
    headers: {
      apikey: target.key,
      authorization: `Bearer ${target.bearer}`,
      'content-type': 'application/json',
    },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`dọn dữ liệu e2e, ${path}: ${res.status} ${text}`);
  return text ? (JSON.parse(text) as unknown) : null;
}

function rpc(target: RestTarget, fn: string, args: Record<string, unknown>): Promise<unknown> {
  return call(target, `rpc/${fn}`, { method: 'POST', body: JSON.stringify(args) });
}

/** Xoá vĩnh viễn một mục: trash_item (gọi lại khi đã ở thùng rác cũng được) rồi purge_item. */
export async function purgeItem(target: RestTarget, id: string): Promise<void> {
  await rpc(target, 'trash_item', { p_item_id: id });
  await rpc(target, 'purge_item', { p_item_id: id });
}

/**
 * Xoá vĩnh viễn mọi mục còn sống khớp bộ lọc PostgREST (ví dụ `slug=eq.x&space_id=eq.y`,
 * `slug=in.(a,b)`). Không khớp mục nào thì thôi. Trả số mục đã xoá.
 */
export async function purgeItemsWhere(target: RestTarget, filter: string): Promise<number> {
  const rows = (await call(target, `items?select=id&${filter}`, { method: 'GET' })) as {
    id: string;
  }[];
  for (const { id } of rows) await purgeItem(target, id);
  return rows.length;
}

/** Xoá vĩnh viễn một không gian (kèm mọi mục của nó): trash_space rồi purge_space. */
export async function purgeSpace(target: RestTarget, id: string): Promise<void> {
  await rpc(target, 'trash_space', { p_space_id: id });
  await rpc(target, 'purge_space', { p_space_id: id });
}
