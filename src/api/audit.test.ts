import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react';
import { createElement, type ReactNode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import {
  AUDIT_PAGE_SIZE,
  EMPTY_AUDIT_FILTERS,
  dayStartIso,
  keysetFilter,
  listAuditLogs,
  useAuditSpaces,
  type AuditFilters,
} from './audit';
import { ApiError } from './errors';
import { queryKeys } from './keys';
import { createFakeDb, type FakeHandlers } from './testing';

const fake = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('./client', () => ({ db: () => fake.client }));
const spaces = vi.hoisted(() => ({
  list: vi.fn<(includeTrashed?: boolean) => Promise<unknown[]>>(async () => []),
}));
vi.mock('./spaces', () => ({ listEditableSpaces: spaces.list }));

function setup(handlers: FakeHandlers) {
  const f = createFakeDb(handlers);
  fake.client = f.client;
  return f;
}

const SPACE = '11111111-2222-4333-8444-555555555555';
const ACTOR = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

function row(id: number, at: string) {
  return {
    id,
    created_at: at,
    actor_id: ACTOR,
    actor_name: 'Huy',
    actor_role: 'admin',
    action: 'update',
    entity: 'items',
    entity_id: 'i1',
    entity_label: 'Quiz A',
    space_id: SPACE,
    item_id: 'i1',
    diff: { old: { title: 'A' }, new: { title: 'B' } },
  };
}

describe('dayStartIso', () => {
  it('đổi ngày (giờ máy) sang ISO của 00:00, cộng ngày được', () => {
    const start = new Date(dayStartIso('2026-12-21') ?? '');
    expect(start.getFullYear()).toBe(2026);
    expect(start.getMonth()).toBe(11);
    expect(start.getDate()).toBe(21);
    expect(start.getHours()).toBe(0);
    const next = new Date(dayStartIso('2026-12-31', 1) ?? '');
    expect([next.getFullYear(), next.getMonth(), next.getDate()]).toEqual([2027, 0, 1]);
  });

  it('sai dạng → null', () => {
    expect(dayStartIso(null)).toBeNull();
    expect(dayStartIso('21/12/2026')).toBeNull();
    expect(dayStartIso('2026-13-45')).toBeNull();
  });
});

describe('keysetFilter', () => {
  it('bọc nháy kép timestamp, so (created_at, id)', () => {
    expect(keysetFilter({ created_at: '2026-12-21T08:00:00.123456+00:00', id: '42' })).toBe(
      'created_at.lt."2026-12-21T08:00:00.123456+00:00",and(created_at.eq."2026-12-21T08:00:00.123456+00:00",id.lt.42)',
    );
  });

  it('id không phải số không lọt vào bộ lọc', () => {
    expect(keysetFilter({ created_at: 'x', id: '1),or(id.gt.0' })).toContain('id.lt.0)');
  });
});

describe('listAuditLogs', () => {
  it('đọc bảng audit_logs theo bộ lọc, sắp (created_at, id) giảm dần, lấy dư một dòng', async () => {
    const f = setup({ from: () => ({ data: [row(2, '2026-12-21T08:00:00+00:00')] }) });
    const filters: AuditFilters = {
      entity: 'items',
      action: 'update',
      actor: ACTOR,
      space: SPACE,
      from: '2026-12-01',
      to: '2026-12-21',
    };
    const page = await listAuditLogs(filters, null);
    expect(page.rows).toHaveLength(1);
    expect(page.rows[0]?.id).toBe('2');
    expect(page.next).toBeNull();
    const q = f.queries[0];
    expect(q?.table).toBe('audit_logs');
    const ops = q?.ops ?? [];
    expect(ops).toContainEqual(['eq', 'entity', 'items']);
    expect(ops).toContainEqual(['eq', 'action', 'update']);
    expect(ops).toContainEqual(['eq', 'actor_id', ACTOR]);
    expect(ops).toContainEqual(['eq', 'space_id', SPACE]);
    expect(ops).toContainEqual(['gte', 'created_at', dayStartIso('2026-12-01')]);
    expect(ops).toContainEqual(['lt', 'created_at', dayStartIso('2026-12-21', 1)]);
    expect(ops).toContainEqual(['order', 'created_at', { ascending: false }]);
    expect(ops).toContainEqual(['order', 'id', { ascending: false }]);
    expect(ops).toContainEqual(['limit', AUDIT_PAGE_SIZE + 1]);
    expect(ops.some(([op]) => op === 'or')).toBe(false);
  });

  it('bộ lọc rỗng / id sai dạng không thêm điều kiện', async () => {
    const f = setup({ from: () => ({ data: [] }) });
    await listAuditLogs({ ...EMPTY_AUDIT_FILTERS, actor: 'x', space: 'not-a-uuid' }, null);
    const ops = f.queries[0]?.ops ?? [];
    expect(ops.filter(([op]) => op === 'eq' || op === 'gte' || op === 'lt')).toEqual([]);
  });

  it('còn dòng thì trả con trỏ của dòng cuối trong trang; trang sau dùng keyset', async () => {
    const data = [row(5, 't5'), row(4, 't4'), row(3, 't3')];
    const f = setup({ from: () => ({ data }) });
    const page = await listAuditLogs(EMPTY_AUDIT_FILTERS, null, 2);
    expect(page.rows.map((r) => r.id)).toEqual(['5', '4']);
    expect(page.next).toEqual({ created_at: 't4', id: '4' });

    await listAuditLogs(EMPTY_AUDIT_FILTERS, page.next, 2);
    expect(f.queries[1]?.ops).toContainEqual(['or', keysetFilter({ created_at: 't4', id: '4' })]);
  });

  it('diff hỏng thành {}; dòng sai dạng → invalid_input; lỗi Postgres → ApiError', async () => {
    setup({ from: () => ({ data: [{ ...row(1, 't'), diff: 'x' }] }) });
    expect((await listAuditLogs(EMPTY_AUDIT_FILTERS, null)).rows[0]?.diff).toEqual({});

    setup({ from: () => ({ data: [{ id: 1 }] }) });
    await expect(listAuditLogs(EMPTY_AUDIT_FILTERS, null)).rejects.toMatchObject({
      code: 'invalid_input',
    });

    setup({ from: () => ({ error: { code: '42501', message: 'permission denied' } }) });
    await expect(listAuditLogs(EMPTY_AUDIT_FILTERS, null)).rejects.toBeInstanceOf(ApiError);
  });

  it('query key theo bộ lọc nằm dưới tiền tố audit', () => {
    const key = queryKeys.audit.list(EMPTY_AUDIT_FILTERS);
    expect(key.slice(0, 2)).toEqual(queryKeys.audit.all);
  });

  it('danh sách không gian của bộ lọc gồm cả thùng rác; tắt được (tab không gian)', async () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) =>
      createElement(QueryClientProvider, { client: qc }, children);
    spaces.list.mockResolvedValue([{ id: SPACE, title: 'T', deleted_at: '2026-12-20T00:00:00Z' }]);

    const off = renderHook(() => useAuditSpaces(false), { wrapper });
    expect(off.result.current.fetchStatus).toBe('idle');
    expect(spaces.list).not.toHaveBeenCalled();
    off.unmount();

    const on = renderHook(() => useAuditSpaces(), { wrapper });
    await waitFor(() => expect(on.result.current.isSuccess).toBe(true));
    expect(spaces.list).toHaveBeenCalledWith(true);
    expect(queryKeys.audit.spaces.slice(0, 2)).toEqual(queryKeys.audit.all);
  });
});
