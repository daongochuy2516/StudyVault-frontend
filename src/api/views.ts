import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { z } from 'zod';
import { ApiError } from './errors';
import { queryKeys } from './keys';
import { callRpc } from './untyped';

// Thống kê lượt xem không cookie (021_ops_stats, P6-24, D-47). RPC chưa có trong database.types.ts:
// gọi qua callRpc, mọi jsonb đi qua zod. Postgres quyết định ai được đếm (xem được, không phải
// người sửa, không phải bot) và băm IP với muối theo ngày; client chỉ gửi một beacon mỗi trang
// mỗi phiên trình duyệt (sessionStorage), không cookie, không localStorage.

function parse<T>(schema: z.ZodType<T>, data: unknown): T {
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ApiError('invalid_input', undefined, { cause: parsed.error });
  return parsed.data;
}

// Beacon ---------------------------------------------------------------------------------

const SENT_PREFIX = 'sv:view:v1:';

export interface ViewTarget {
  spaceId: string;
  itemId: string | null;
}

export function viewStorageKey({ spaceId, itemId }: ViewTarget): string {
  return `${SENT_PREFIX}${spaceId}:${itemId ?? '-'}`;
}

function sessionStore(): Storage | null {
  try {
    return typeof sessionStorage === 'undefined' ? null : sessionStorage;
  } catch {
    // Trình duyệt chặn bộ nhớ (chế độ riêng tư nghiêm ngặt): không ghi nhớ được thì không gửi.
    return null;
  }
}

/**
 * Có nên gửi beacon không: bỏ qua trình duyệt tự động (navigator.webdriver: Playwright, Selenium),
 * trang đang được prerender, và trang đã gửi trong phiên này. Không có sessionStorage thì không
 * gửi (không chống được gửi lặp mỗi lần dựng lại).
 */
export function shouldSendView(
  target: ViewTarget,
  nav: Navigator | undefined = globalThis.navigator,
  doc: Document | undefined = globalThis.document,
): boolean {
  if (nav?.webdriver || nav?.onLine === false) return false;
  if ((doc as (Document & { prerendering?: boolean }) | undefined)?.prerendering) return false;
  const store = sessionStore();
  if (!store) return false;
  try {
    return store.getItem(viewStorageKey(target)) === null;
  } catch {
    return false;
  }
}

function markViewSent(target: ViewTarget): void {
  try {
    sessionStore()?.setItem(viewStorageKey(target), '1');
  } catch {
    // đầy bộ nhớ: lần sau có thể gửi lại, server đã chống trùng theo người xem / ngày
  }
}

export async function recordView({ spaceId, itemId }: ViewTarget): Promise<void> {
  await callRpc('record_view', { p_space_id: spaceId, p_item_id: itemId });
}

/**
 * Gửi một beacon cho trang đang xem (không gian khi itemId null, hoặc mục). Chỉ chạy khi
 * `enabled` (trang thật sự hiện nội dung, người xem không sửa được không gian). Đánh dấu "đã gửi"
 * trước khi gọi: lỗi mạng không gửi lại (lượt xem không đáng để thử lại).
 */
export function useRecordView(spaceId: string | null, itemId: string | null, enabled: boolean) {
  const { mutate } = useMutation({ mutationFn: recordView, retry: false });
  const lastKey = useRef<string | null>(null);
  useEffect(() => {
    if (!enabled || !spaceId) return;
    const target = { spaceId, itemId };
    const key = viewStorageKey(target);
    if (lastKey.current === key) return;
    lastKey.current = key;
    if (!shouldSendView(target)) return;
    markViewSent(target);
    mutate(target);
  }, [enabled, spaceId, itemId, mutate]);
}

// Số liệu --------------------------------------------------------------------------------

const daySchema = z.object({
  day: z.string(),
  views: z.number(),
  visitors: z.number(),
});

const itemStatSchema = z.object({
  item_id: z.string(),
  slug: z.string().nullable(),
  title: z.string().nullable(),
  type: z.string().nullable(),
  deleted: z.boolean(),
  views: z.number(),
  last_day: z.string(),
});

const spaceStatsSchema = z.object({
  from: z.string(),
  to: z.string(),
  days: z.array(daySchema),
  items: z.array(itemStatSchema),
  totals: z.object({ views: z.number(), visitors: z.number() }),
});

export type ViewDay = z.infer<typeof daySchema>;
export type ItemViewStat = z.infer<typeof itemStatSchema>;
export type SpaceViewStats = z.infer<typeof spaceStatsSchema>;

/** Khoảng ngày trên tab Lượt xem (?range=). */
export const VIEW_RANGES = [30, 90] as const;
export type ViewRange = (typeof VIEW_RANGES)[number];

export function toViewRange(v: string | null): ViewRange {
  return v === '90' ? 90 : 30;
}

export async function getSpaceViewStats(spaceId: string, days: number): Promise<SpaceViewStats> {
  return parse(
    spaceStatsSchema,
    await callRpc('space_view_stats', { p_space_id: spaceId, p_days: days }),
  );
}

export function useSpaceViewStats(spaceId: string, days: ViewRange) {
  return useQuery({
    queryKey: queryKeys.views.space(spaceId, days),
    queryFn: () => getSpaceViewStats(spaceId, days),
    staleTime: 60_000,
  });
}

const topSpaceSchema = z.object({
  space_id: z.string(),
  slug: z.string(),
  title: z.string(),
  deleted: z.boolean(),
  views: z.number(),
  visitors: z.number(),
});

export type TopSpace = z.infer<typeof topSpaceSchema>;

export async function getSiteViewTop(days: number, limit: number): Promise<TopSpace[]> {
  return parse(
    z.array(topSpaceSchema),
    await callRpc('site_view_top', { p_days: days, p_limit: limit }),
  );
}

/** Không gian xem nhiều nhất (thẻ ở trang Tổng quan, chỉ admin). */
export function useSiteViewTop(days = 30, limit = 5) {
  return useQuery({
    queryKey: queryKeys.views.top(days, limit),
    queryFn: () => getSiteViewTop(days, limit),
    staleTime: 60_000,
  });
}
