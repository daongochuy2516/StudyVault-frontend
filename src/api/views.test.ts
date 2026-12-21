import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './errors';
import { createFakeDb, type FakeHandlers } from './testing';
import {
  getSiteViewTop,
  getSpaceViewStats,
  shouldSendView,
  toViewRange,
  useRecordView,
  viewStorageKey,
} from './views';

const fake = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./client', () => ({ db: () => fake.client }));

function setup(handlers: FakeHandlers = {}) {
  const f = createFakeDb(handlers);
  fake.client = f.client;
  return f;
}

const SPACE = '11111111-2222-4333-8444-555555555555';
const ITEM = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

function wrapper() {
  const qc = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  return ({ children }: { children: ReactNode }) =>
    createElement(QueryClientProvider, { client: qc }, children);
}

function nav(over: Partial<Navigator>): Navigator {
  return { webdriver: false, onLine: true, ...over } as Navigator;
}

beforeEach(() => sessionStorage.clear());
afterEach(() => vi.unstubAllGlobals());

describe('shouldSendView', () => {
  const target = { spaceId: SPACE, itemId: null };

  it('trình duyệt thường, chưa gửi trong phiên: gửi', () => {
    expect(shouldSendView(target, nav({}), document)).toBe(true);
  });

  it('bỏ qua navigator.webdriver (Playwright / Selenium) và khi mất mạng', () => {
    expect(shouldSendView(target, nav({ webdriver: true }), document)).toBe(false);
    expect(shouldSendView(target, nav({ onLine: false }), document)).toBe(false);
  });

  it('bỏ qua trang đang prerender', () => {
    const doc = { prerendering: true } as unknown as Document;
    expect(shouldSendView(target, nav({}), doc)).toBe(false);
  });

  it('đã gửi trong phiên (sessionStorage): không gửi lại; khoá riêng cho trang không gian và từng mục', () => {
    sessionStorage.setItem(viewStorageKey(target), '1');
    expect(shouldSendView(target, nav({}), document)).toBe(false);
    expect(shouldSendView({ spaceId: SPACE, itemId: ITEM }, nav({}), document)).toBe(true);
    expect(viewStorageKey({ spaceId: SPACE, itemId: ITEM })).not.toBe(viewStorageKey(target));
  });
});

describe('useRecordView', () => {
  it('gọi record_view đúng một lần mỗi trang mỗi phiên, kể cả khi dựng lại / mở lại', async () => {
    const f = setup({ rpc: () => ({ data: null }) });
    const first = renderHook(() => useRecordView(SPACE, ITEM, true), { wrapper: wrapper() });
    await waitFor(() => expect(f.rpcCalls).toHaveLength(1));
    expect(f.rpcCalls[0]).toEqual({
      fn: 'record_view',
      args: { p_space_id: SPACE, p_item_id: ITEM },
    });
    first.rerender();
    first.unmount();
    // Mở lại trang trong cùng phiên (component mới): không gửi nữa.
    renderHook(() => useRecordView(SPACE, ITEM, true), { wrapper: wrapper() });
    await new Promise((r) => setTimeout(r, 20));
    expect(f.rpcCalls).toHaveLength(1);
    expect(sessionStorage.getItem(viewStorageKey({ spaceId: SPACE, itemId: ITEM }))).toBe('1');
  });

  it('không gửi khi enabled = false (người sửa được không gian, mục chưa tìm thấy)', async () => {
    const f = setup({ rpc: () => ({ data: null }) });
    renderHook(() => useRecordView(SPACE, null, false), { wrapper: wrapper() });
    await new Promise((r) => setTimeout(r, 20));
    expect(f.rpcCalls).toHaveLength(0);
  });

  it('không gửi khi navigator.webdriver (e2e không làm bẩn số liệu)', async () => {
    vi.stubGlobal('navigator', nav({ webdriver: true }));
    const f = setup({ rpc: () => ({ data: null }) });
    renderHook(() => useRecordView(SPACE, null, true), { wrapper: wrapper() });
    await new Promise((r) => setTimeout(r, 20));
    expect(f.rpcCalls).toHaveLength(0);
  });

  it('lỗi server không ném ra ngoài và không gửi lại', async () => {
    const f = setup({ rpc: () => ({ error: { code: '42501', message: 'permission denied' } }) });
    const { rerender } = renderHook(() => useRecordView(SPACE, null, true), {
      wrapper: wrapper(),
    });
    await waitFor(() => expect(f.rpcCalls).toHaveLength(1));
    rerender();
    await new Promise((r) => setTimeout(r, 20));
    expect(f.rpcCalls).toHaveLength(1);
  });
});

describe('số liệu', () => {
  it('toViewRange: chỉ 30 hoặc 90', () => {
    expect(toViewRange(null)).toBe(30);
    expect(toViewRange('90')).toBe(90);
    expect(toViewRange('7')).toBe(30);
  });

  it('space_view_stats qua zod', async () => {
    const data = {
      from: '2026-11-22',
      to: '2026-12-21',
      days: [{ day: '2026-12-21', views: 3, visitors: 2 }],
      items: [
        {
          item_id: ITEM,
          slug: 'muc',
          title: 'Mục',
          type: 'quiz',
          deleted: false,
          views: 3,
          last_day: '2026-12-21',
        },
      ],
      totals: { views: 3, visitors: 2 },
    };
    const f = setup({ rpc: () => ({ data }) });
    await expect(getSpaceViewStats(SPACE, 90)).resolves.toEqual(data);
    expect(f.rpcCalls[0]).toEqual({
      fn: 'space_view_stats',
      args: { p_space_id: SPACE, p_days: 90 },
    });
  });

  it('dữ liệu sai dạng → invalid_input; forbidden giữ mã', async () => {
    setup({ rpc: () => ({ data: { days: 'x' } }) });
    await expect(getSpaceViewStats(SPACE, 30)).rejects.toMatchObject({ code: 'invalid_input' });
    setup({ rpc: () => ({ error: { code: '42501', message: 'forbidden' } }) });
    await expect(getSiteViewTop(30, 5)).rejects.toBeInstanceOf(ApiError);
  });
});
