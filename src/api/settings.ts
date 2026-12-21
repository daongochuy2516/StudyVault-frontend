import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { Tables, TablesUpdate } from '../lib/database.types';
import { db } from './client';
import { fromPostgrest } from './errors';
import { queryKeys } from './keys';

export type SiteSettings = Tables<'site_settings'>;

export async function getSiteSettings(): Promise<SiteSettings | null> {
  const { data, error } = await db().from('site_settings').select('*').eq('id', true).maybeSingle();
  if (error) throw fromPostgrest(error);
  return data;
}

export function useSiteSettings() {
  return useQuery({
    queryKey: queryKeys.settings,
    queryFn: getSiteSettings,
    staleTime: 5 * 60_000,
  });
}

export async function updateSiteSettings(patch: TablesUpdate<'site_settings'>) {
  const { error } = await db().from('site_settings').update(patch).eq('id', true);
  if (error) throw fromPostgrest(error);
}

export function useUpdateSiteSettings() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: updateSiteSettings,
    onSuccess: () => qc.invalidateQueries({ queryKey: queryKeys.settings }),
  });
}
