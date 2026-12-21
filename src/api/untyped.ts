import type { SupabaseClient } from '@supabase/supabase-js';
import { db } from './client';
import { fromPostgrest } from './errors';

// Bảng / RPC của 009_lessons_files chưa có trong database.types.ts (sinh lại sau). Client không kiểu
// chỉ dùng trong src/api; mọi kết quả đi qua zod trước khi ra ngoài.

/** Client Supabase không kiểu (tên bảng / RPC tuỳ ý, dữ liệu `any` → luôn parse bằng zod). */
export function untypedDb(): SupabaseClient {
  return db() as unknown as SupabaseClient;
}

/** Gọi RPC chưa có kiểu sinh tự động. Lỗi → ApiError (giữ detail). */
export async function callRpc(fn: string, args: Record<string, unknown>): Promise<unknown> {
  const { data, error } = await untypedDb().rpc(fn, args);
  if (error) throw fromPostgrest(error);
  return data as unknown;
}
