import { FunctionsHttpError } from '@supabase/supabase-js';
import { db } from './client';
import { ApiError } from './errors';

/** Gọi Edge Function trên VPS. Lỗi trả dạng { error: 'mã' } → ApiError('mã', status). */
export async function invokeFunction<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await db().functions.invoke<T>(name, { body });
  if (error) {
    if (error instanceof FunctionsHttpError) {
      const res = error.context as Response;
      let code = 'unknown';
      let detail: string | undefined;
      try {
        const json: unknown = await res.json();
        if (json && typeof json === 'object' && 'error' in json && typeof json.error === 'string')
          code = json.error;
        if (json && typeof json === 'object' && 'detail' in json && typeof json.detail === 'string')
          detail = json.detail;
      } catch {
        // thân không phải JSON
      }
      throw new ApiError(code, res.status, { detail });
    }
    throw new ApiError('network', undefined, { cause: error });
  }
  return data as T;
}
