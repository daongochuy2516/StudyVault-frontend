import type { AuthChangeEvent, Session } from '@supabase/supabase-js';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { queryKeys } from '../api/keys';
import { AuthProvider } from './AuthProvider';

type Listener = (event: AuthChangeEvent, s: Session | null) => void;

const h = vi.hoisted(() => ({ listener: null as Listener | null }));

vi.mock('../api/auth', () => ({
  getSession: async () => null,
  onAuthChange: (cb: Listener) => {
    h.listener = cb;
    return () => {};
  },
  fetchProfile: async () => null,
  touchLastSeen: async () => {},
}));

const session = (id: string, anon = false) =>
  ({ user: { id, is_anonymous: anon } }) as unknown as Session;

async function setup() {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={qc}>
      <AuthProvider>{null}</AuthProvider>
    </QueryClientProvider>,
  );
  await act(async () => {}); // getSession → danh tính ban đầu = khách
  // Dữ liệu cache của danh tính hiện tại, không có observer (trang đã đóng).
  qc.setQueryData(queryKeys.spaces.home, ['secret-space']);
  qc.setQueryData(queryKeys.items.bySpace('s1'), ['secret-item']);
  qc.setQueryData(queryKeys.adminUsers, ['u']);
  return qc;
}

async function emit(event: AuthChangeEvent, s: Session | null) {
  await act(async () => h.listener?.(event, s));
}

beforeEach(() => {
  h.listener = null;
});

describe('AuthProvider: đổi danh tính', () => {
  it('đăng nhập / đăng xuất / đổi tài khoản → xoá cache theo quyền của người trước', async () => {
    const qc = await setup();
    await emit('SIGNED_IN', session('a'));
    expect(qc.getQueryData(queryKeys.spaces.home)).toBeUndefined();
    expect(qc.getQueryData(queryKeys.items.bySpace('s1'))).toBeUndefined();
    expect(qc.getQueryData(queryKeys.adminUsers)).toBeUndefined();

    qc.setQueryData(queryKeys.spaces.home, ['a-space']);
    await emit('SIGNED_OUT', null);
    expect(qc.getQueryData(queryKeys.spaces.home)).toBeUndefined();
  });

  it('SIGNED_IN lặp lại cho cùng người dùng → giữ cache', async () => {
    const qc = await setup();
    await emit('SIGNED_IN', session('a'));
    qc.setQueryData(queryKeys.spaces.home, ['a-space']);
    await emit('SIGNED_IN', session('a'));
    await emit('TOKEN_REFRESHED', session('a'));
    expect(qc.getQueryData(queryKeys.spaces.home)).toEqual(['a-space']);
  });

  it('phiên ẩn danh → khách: xoá; khách → ẩn danh: chỉ đánh dấu cũ', async () => {
    const qc = await setup();
    await emit('SIGNED_IN', session('anon', true));
    expect(qc.getQueryData(queryKeys.spaces.home)).toEqual(['secret-space']);
    expect(qc.getQueryState(queryKeys.spaces.home)?.isInvalidated).toBe(true);

    await emit('SIGNED_OUT', null);
    expect(qc.getQueryData(queryKeys.spaces.home)).toBeUndefined();
  });

  it('USER_UPDATED cùng người dùng → đánh dấu cũ, không xoá', async () => {
    const qc = await setup();
    await emit('SIGNED_IN', session('a'));
    qc.setQueryData(queryKeys.spaces.home, ['a-space']);
    await emit('USER_UPDATED', session('a'));
    expect(qc.getQueryData(queryKeys.spaces.home)).toEqual(['a-space']);
    expect(qc.getQueryState(queryKeys.spaces.home)?.isInvalidated).toBe(true);
  });
});
