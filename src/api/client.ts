import type { SupabaseClient } from '@supabase/supabase-js';
import type { Database } from '../lib/database.types';
import { supabase } from '../lib/supabase';
import { ApiError } from './errors';

/** Client Supabase cho src/api/*. Chưa cấu hình env thì ném ApiError('not_configured'). */
export function db(): SupabaseClient<Database> {
  if (!supabase) throw new ApiError('not_configured');
  return supabase;
}
