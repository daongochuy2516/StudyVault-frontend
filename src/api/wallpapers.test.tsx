// Hình nền của tài khoản (D-78): chọn ô trống theo server, tải lên trước rồi mới ghi nhận, xoá file
// trước rồi mới nhả ô, ảnh đọc từ Cache API trước khi hỏi mạng, đổi cài đặt gộp thành một lần ghi, dọn
// ảnh của người dùng trước.
import { onlineManager, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from './errors';
import {
  ACCOUNT_MIRROR_KEY,
  pruneWallpapers,
  useWallpaperFilesBusy,
  useWallpaperImage,
  useWallpaperMutations,
  useWallpaperPrefs,
  useWallpaperState,
  type WallpaperState,
} from './wallpapers';

const h = vi.hoisted(() => ({
  log: [] as unknown[][],
  state: null as unknown,
  rpcError: null as Error | null,
  signed: {} as Record<string, string>,
  /** Tài khoản của phiên đang lưu trên máy. */
  stored: 'u1' as string | null,
  /** Giữ phản hồi của lệnh tải lên tới khi test cho qua. */
  uploadGate: null as Promise<void> | null,
}));

vi.mock('./untyped', () => ({
  callRpc: async (fn: string, args: unknown) => {
    h.log.push([fn, args]);
    if (h.rpcError && fn !== 'my_wallpapers') throw h.rpcError;
    const s = h.state as WallpaperState;
    if (fn === 'add_wallpaper') {
      const { p_slot } = args as { p_slot: number };
      h.state = {
        ...s,
        wallpapers: [...s.wallpapers, { id: `new-${p_slot}`, slot: p_slot }],
        active_id: `new-${p_slot}`,
      };
    }
    if (fn === 'set_wallpaper_prefs') {
      const p = args as { p_active_id: string | null; p_cover: number; p_blur: number };
      h.state = { ...s, active_id: p.p_active_id, cover: p.p_cover, blur: p.p_blur };
    }
    return h.state;
  },
}));
vi.mock('./files', () => ({
  uploadFile: async (area: string, path: string) => {
    h.log.push(['upload', area, path]);
    await h.uploadGate;
  },
  deleteFiles: async (area: string, paths: string[]) => void h.log.push(['delete', area, paths]),
  signDownloads: async (paths: string[], opts: unknown) => {
    h.log.push(['sign', paths, opts]);
    return h.signed;
  },
}));
vi.mock('./offline', () => ({ storedAccountUid: () => h.stored }));

class FakeCache {
  map = new Map<string, Blob>();
  url = (key: string | Request) =>
    new URL(typeof key === 'string' ? key : key.url, 'https://app.test').pathname;
  match = async (key: string) => {
    const blob = this.map.get(this.url(key));
    return blob && { blob: async () => blob };
  };
  put = async (key: string, res: Response) => void this.map.set(this.url(key), await res.blob());
  keys = async () => [...this.map.keys()].map((p) => ({ url: `https://app.test${p}` }));
  delete = async (key: Request) => this.map.delete(this.url(key));
}
let cache: FakeCache;
let client: QueryClient;

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);
const names = () => h.log.map(([name]) => name);
// Blob của Node, không phải của jsdom: Response của Node 22 không đọc được Blob của jsdom.
const blob = await new Response('x', { headers: { 'content-type': 'image/webp' } }).blob();

beforeEach(() => {
  localStorage.clear();
  h.log = [];
  h.rpcError = null;
  h.signed = {};
  h.stored = 'u1';
  h.uploadGate = null;
  h.state = {
    wallpapers: [
      { id: 'a', slot: 1 },
      { id: 'c', slot: 3 },
    ],
    active_id: 'a',
    cover: 75,
    blur: 0,
  };
  cache = new FakeCache();
  vi.stubGlobal('caches', { open: async () => cache, has: async () => true });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('trạng thái hình nền', () => {
  it('lần mở sau hiện ngay bản nhớ trên máy của đúng người, rồi hỏi lại server', async () => {
    const first = renderHook(() => useWallpaperState('u1', true), { wrapper });
    await waitFor(() => expect(first.result.current.isSuccess).toBe(true));
    client = new QueryClient();
    const again = renderHook(() => useWallpaperState('u1', false), { wrapper });
    expect(again.result.current.data?.active_id).toBe('a');
    const other = renderHook(() => useWallpaperState('u2', false), { wrapper });
    expect(other.result.current.data).toBeUndefined();
  });
});

describe('thêm, xoá ảnh', () => {
  it('thêm vào ô trống đầu tiên: tải file rồi mới ghi nhận, giữ ảnh trong máy', async () => {
    const { result } = renderHook(() => useWallpaperMutations('u1'), { wrapper });
    await act(() => result.current.add.mutateAsync({ blob }));
    expect(h.log).toEqual([
      ['my_wallpapers', {}],
      ['upload', 'wallpaper', 'u1/2'],
      ['add_wallpaper', { p_slot: 2, p_mime: 'image/webp', p_size_bytes: 1 }],
    ]);
    expect([...cache.map.keys()]).toEqual(['/__wallpapers/u1/new-2']);
  });

  it('đủ 5 ảnh: từ chối, không tải gì lên', async () => {
    (h.state as WallpaperState).wallpapers = [1, 2, 3, 4, 5].map((slot) => ({
      id: `w${slot}`,
      slot,
    }));
    const { result } = renderHook(() => useWallpaperMutations('u1'), { wrapper });
    await act(async () => {
      await expect(result.current.add.mutateAsync({ blob })).rejects.toMatchObject({
        code: 'wallpaper_full',
      });
    });
    expect(names()).not.toContain('upload');
  });

  it('đổi sang tài khoản khác khi ảnh đang tải lên: không ghi vào tài khoản mới', async () => {
    let release = () => {};
    h.uploadGate = new Promise((resolve) => (release = resolve));
    const { result } = renderHook(() => useWallpaperMutations('u1'), { wrapper });
    act(() => result.current.add.mutate({ blob }));
    await waitFor(() => expect(names()).toContain('upload'));
    h.stored = 'u2';
    release();
    await waitFor(() => expect(result.current.add.error).toMatchObject({ code: 'forbidden' }));
    expect(names()).not.toContain('add_wallpaper');
  });

  it('mất mạng: xoá báo lỗi ngay, không treo chờ có mạng lại', async () => {
    onlineManager.setOnline(false);
    h.rpcError = new ApiError('network');
    try {
      const { result } = renderHook(() => useWallpaperMutations('u1'), { wrapper });
      act(() => result.current.remove.mutate({ id: 'c', slot: 3 }));
      await waitFor(() => expect(result.current.remove.error).toMatchObject({ code: 'network' }));
    } finally {
      onlineManager.setOnline(true);
    }
  });

  it('xoá file trước, nhả ô sau', async () => {
    const { result } = renderHook(() => useWallpaperMutations('u1'), { wrapper });
    await act(() => result.current.remove.mutateAsync({ id: 'c', slot: 3 }));
    expect(h.log).toEqual([
      ['my_wallpapers', {}],
      ['delete', 'wallpaper', ['u1/3']],
      ['remove_wallpaper', { p_id: 'c' }],
    ]);
  });

  it('danh sách trên máy đã cũ, ô đó nay là ảnh khác: không xoá gì, lấy danh sách mới', async () => {
    const { result } = renderHook(() => useWallpaperMutations('u1'), { wrapper });
    await act(() => result.current.remove.mutateAsync({ id: 'cu', slot: 1 }));
    expect(names()).toEqual(['my_wallpapers']);
    expect(client.getQueryData(['sv', 'wallpapers', 'state', 'u1'])).toEqual(h.state);
  });
});

describe('đổi ảnh đang dùng, độ phủ, độ mờ', () => {
  const setup = (onError = vi.fn<(e: unknown) => void>()) => {
    client.setQueryData(['sv', 'wallpapers', 'state', 'u1'], h.state);
    return { onError, ...renderHook(() => useWallpaperPrefs('u1', onError), { wrapper }) };
  };
  it('danh sách ảnh trên máy đã cũ: ghi xong thì lấy theo server', async () => {
    const { result } = setup();
    const added = { id: 'moi', slot: 2 };
    h.state = {
      ...(h.state as WallpaperState),
      wallpapers: [...(h.state as WallpaperState).wallpapers, added],
    };
    act(() => {
      result.current.change({ cover: 40 });
      result.current.flush();
    });
    await waitFor(() => expect(shown()?.wallpapers).toContainEqual(added));
    expect(shown()?.cover).toBe(40);
  });

  it('phản hồi về lúc đang kéo tiếp: không đè lên giá trị mới', async () => {
    const { result } = setup();
    act(() => {
      result.current.change({ cover: 40 });
      result.current.flush();
      result.current.change({ cover: 50 });
    });
    await waitFor(() => expect(names()).toEqual(['set_wallpaper_prefs']));
    await waitFor(() => expect(client.isMutating()).toBe(0));
    expect(shown()?.cover).toBe(50);
  });

  it('đổi ảnh khi ảnh khác đang tải lên: màn hình cuối cùng khớp server', async () => {
    let release = () => {};
    h.uploadGate = new Promise((resolve) => (release = resolve));
    const { result } = setup();
    const files = renderHook(
      () => ({ ...useWallpaperMutations('u1'), busy: useWallpaperFilesBusy('u1') }),
      { wrapper },
    );
    act(() => files.result.current.add.mutate({ blob }));
    await waitFor(() => expect(files.result.current.busy).toBe(true));
    act(() => {
      result.current.change({ active_id: 'c' });
      result.current.flush();
    });
    release();
    await waitFor(() => expect(names()).toContain('set_wallpaper_prefs'));
    await waitFor(() => expect(client.isMutating()).toBe(0));
    expect(shown()).toEqual(h.state);
    expect(shown()?.active_id).toBe('c');
    expect(files.result.current.busy).toBe(false);
  });

  const shown = () => client.getQueryData<WallpaperState>(['sv', 'wallpapers', 'state', 'u1']);

  it('giao diện đổi ngay, kéo liên tục chỉ ghi một lần', async () => {
    vi.useFakeTimers();
    const { result } = setup();
    act(() => {
      result.current.change({ cover: 60 });
      result.current.change({ cover: 50 });
      result.current.change({ blur: 4 });
    });
    expect(shown()).toMatchObject({ cover: 50, blur: 4 });
    expect(names()).toEqual([]);
    await act(() => vi.advanceTimersByTimeAsync(600));
    expect(h.log).toEqual([['set_wallpaper_prefs', { p_active_id: 'a', p_cover: 50, p_blur: 4 }]]);
  });

  it('đóng hộp thoại thì ghi ngay phần đang chờ', async () => {
    const { result, unmount } = setup();
    act(() => result.current.change({ active_id: null }));
    unmount();
    await waitFor(() => expect(names()).toEqual(['set_wallpaper_prefs']));
  });

  it('server từ chối thì báo lỗi', async () => {
    h.rpcError = new ApiError('not_found');
    const { result, onError } = setup();
    act(() => {
      result.current.change({ cover: 40 });
      result.current.flush();
    });
    await waitFor(() => expect(onError).toHaveBeenCalledWith(h.rpcError));
    expect(localStorage.getItem(ACCOUNT_MIRROR_KEY)).toContain('"cover":40');
  });
});

describe('file ảnh', () => {
  it('có trong máy thì không hỏi mạng', async () => {
    cache.map.set('/__wallpapers/u1/a', blob);
    const { result } = renderHook(() => useWallpaperImage('u1', { id: 'a', slot: 1 }), { wrapper });
    await waitFor(() => expect(result.current.data).toBe(blob));
    expect(names()).toEqual([]);
  });

  it('chưa có thì ký URL vùng wallpaper, tải rồi giữ lại', async () => {
    h.signed = { 'u1/1': 'https://files.test/o/x' };
    const fetchMock = vi.fn<typeof fetch>(async () => new Response(blob));
    vi.stubGlobal('fetch', fetchMock);
    const { result } = renderHook(() => useWallpaperImage('u1', { id: 'a', slot: 1 }), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(h.log).toEqual([['sign', ['u1/1'], { area: 'wallpaper' }]]);
    expect(fetchMock).toHaveBeenCalledWith('https://files.test/o/x');
    expect([...cache.map.keys()]).toEqual(['/__wallpapers/u1/a']);
  });

  it('đăng xuất khi ảnh đang tải: không để lại ảnh trên máy', async () => {
    h.signed = { 'u1/1': 'https://files.test/o/x' };
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>(async () => {
        h.stored = null;
        return new Response(blob);
      }),
    );
    const { result } = renderHook(() => useWallpaperImage('u1', { id: 'a', slot: 1 }), { wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(cache.map.size).toBe(0);
  });

  it('không được ký thì báo không tìm thấy', async () => {
    const { result } = renderHook(() => useWallpaperImage('u1', { id: 'a', slot: 1 }), { wrapper });
    await waitFor(() => expect(result.current.error).toMatchObject({ code: 'not_found' }));
  });
});

describe('pruneWallpapers', () => {
  const fill = () => {
    for (const k of ['u1/a', 'u1/b', 'u2/z']) cache.map.set(`/__wallpapers/${k}`, blob);
    localStorage.setItem(ACCOUNT_MIRROR_KEY, JSON.stringify({ uid: 'u1', state: h.state }));
  };

  it('đăng xuất: xoá hết ảnh và bản nhớ', async () => {
    fill();
    await pruneWallpapers(null);
    expect(cache.map.size).toBe(0);
    expect(localStorage.getItem(ACCOUNT_MIRROR_KEY)).toBeNull();
  });

  it('cùng người: chỉ xoá ảnh của người khác và ảnh không còn dùng', async () => {
    fill();
    await pruneWallpapers('u1');
    expect([...cache.map.keys()]).toEqual(['/__wallpapers/u1/a', '/__wallpapers/u1/b']);
    expect(localStorage.getItem(ACCOUNT_MIRROR_KEY)).not.toBeNull();
    await pruneWallpapers('u1', ['a']);
    expect([...cache.map.keys()]).toEqual(['/__wallpapers/u1/a']);
  });

  it('đổi tài khoản: bỏ bản nhớ của người trước', async () => {
    fill();
    await pruneWallpapers('u2');
    expect([...cache.map.keys()]).toEqual(['/__wallpapers/u2/z']);
    expect(localStorage.getItem(ACCOUNT_MIRROR_KEY)).toBeNull();
  });
});
