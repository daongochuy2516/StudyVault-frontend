// Lớp hình nền và hộp thoại chọn (D-78): khách một ảnh trong localStorage, thành viên theo tài khoản.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ACCOUNT_MIRROR_KEY } from '../../api/wallpapers';
import { AuthContext, type AuthState } from '../../auth/AuthContext';
import { ToastProvider } from '../../components/ui';
import { GUEST_IMAGE_KEY, GUEST_PREFS_KEY } from './guestStore';
import { WallpaperDialog } from './WallpaperDialog';
import { WallpaperLayer } from './WallpaperLayer';

const IMAGE = 'data:image/webp;base64,AAAA';
const h = vi.hoisted(() => ({
  state: null as unknown,
  rpc: [] as unknown[][],
  stored: null as string | null,
}));

vi.mock('../../api/untyped', () => ({
  callRpc: async (fn: string, args: unknown) => {
    h.rpc.push([fn, args]);
    return h.state;
  },
}));
vi.mock('../../api/offline', () => ({ storedAccountUid: () => h.stored }));
vi.mock('../../api/files', () => ({
  signDownloads: async (paths: string[]) => Object.fromEntries(paths.map((p) => [p, `u:${p}`])),
}));
vi.mock('./prepare', () => ({
  prepareForGuest: async () => IMAGE,
  prepareForAccount: async () => new Blob(),
}));

const guest = { status: 'ready', isAccount: false, user: null } as unknown as AuthState;
const member = { status: 'ready', isAccount: true, user: { id: 'u1' } } as unknown as AuthState;
const anonymous = {
  status: 'ready',
  isAccount: false,
  isAnonymous: true,
  user: { id: 'anon' },
} as unknown as AuthState;
/** Mất mạng, token còn hạn: có người dùng nhưng không tải được hồ sơ nên isAccount là false. */
const noProfile = { ...member, isAccount: false, refreshProfile: async () => {} } as AuthState;

function show(auth: AuthState) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AuthContext value={auth}>
        <ToastProvider>
          <WallpaperLayer />
          <WallpaperDialog open onClose={() => {}} />
        </ToastProvider>
      </AuthContext>
    </QueryClientProvider>,
  );
}
const layerImage = () => screen.queryByTestId('wallpaper')?.querySelector('img') ?? null;

beforeEach(() => {
  localStorage.clear();
  h.rpc = [];
  h.stored = null;
  h.state = {
    wallpapers: [
      { id: 'a', slot: 1 },
      { id: 'b', slot: 2 },
    ],
    active_id: 'a',
    cover: 60,
    blur: 0,
  };
  vi.stubGlobal(
    'fetch',
    async () => new Response('x', { headers: { 'content-type': 'image/webp' } }),
  );
  let n = 0;
  URL.createObjectURL = () => `blob:${++n}`;
});

describe('khách', () => {
  it('chọn ảnh thì hiện ngay và lưu vào localStorage, không gọi server', async () => {
    const user = userEvent.setup();
    show(guest);
    expect(layerImage()).toBeNull();
    expect(screen.getByText(/chỉ lưu trên trình duyệt này/)).toBeInTheDocument();

    await user.upload(
      document.querySelector<HTMLInputElement>('input[type="file"]')!,
      new File(['x'], 'nen.png', { type: 'image/png' }),
    );
    await waitFor(() => expect(layerImage()).toHaveAttribute('src', IMAGE));
    expect(localStorage.getItem(GUEST_IMAGE_KEY)).toBe(IMAGE);
    expect(document.documentElement).toHaveAttribute('data-wallpaper');
    expect(h.rpc).toEqual([]);
  });

  it('tắt hình nền vẫn giữ ảnh; xoá thì mất hẳn', async () => {
    localStorage.setItem(GUEST_IMAGE_KEY, IMAGE);
    const user = userEvent.setup();
    show(guest);
    expect(layerImage()).toHaveAttribute('src', IMAGE);

    await user.click(screen.getByRole('button', { name: 'Không dùng' }));
    expect(layerImage()).toBeNull();
    expect(document.documentElement).not.toHaveAttribute('data-wallpaper');
    expect(localStorage.getItem(GUEST_IMAGE_KEY)).toBe(IMAGE);

    await user.click(screen.getByRole('button', { name: 'Xoá Ảnh của bạn' }));
    await user.click(await screen.findByRole('button', { name: 'Xoá ảnh' }));
    await waitFor(() => expect(localStorage.getItem(GUEST_IMAGE_KEY)).toBeNull());
  });

  it('bỏ qua dữ liệu lạ trong localStorage', () => {
    localStorage.setItem(GUEST_IMAGE_KEY, 'https://xau.test/a.png');
    localStorage.setItem(GUEST_PREFS_KEY, '{"cover":0,"blur":"x"}');
    show(guest);
    expect(layerImage()).toBeNull();
  });

  it('trình duyệt hết chỗ thì báo, không có hình nền dở dang', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('đầy', 'QuotaExceededError');
    });
    show(guest);
    await userEvent.upload(
      document.querySelector<HTMLInputElement>('input[type="file"]')!,
      new File(['x'], 'nen.png', { type: 'image/png' }),
    );
    expect(await screen.findByText(/không còn chỗ để lưu ảnh/)).toBeInTheDocument();
    expect(layerImage()).toBeNull();
    setItem.mockRestore();
  });

  it('phiên ẩn danh (mở khoá mật khẩu) vẫn là khách', () => {
    localStorage.setItem(GUEST_IMAGE_KEY, IMAGE);
    show(anonymous);
    expect(layerImage()).toHaveAttribute('src', IMAGE);
    expect(h.rpc).toEqual([]);
  });
});

describe('thành viên', () => {
  it('dùng ảnh của tài khoản, không dùng ảnh khách còn trên máy', async () => {
    localStorage.setItem(GUEST_IMAGE_KEY, IMAGE);
    show(member);
    expect(layerImage()).toBeNull();
    await waitFor(() => expect(layerImage()?.getAttribute('src')).toMatch(/^blob:/));

    const group = screen.getByRole('group', { name: 'Chọn hình nền' });
    expect(within(group).getByRole('button', { name: 'Ảnh 1' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(within(group).getByRole('button', { name: 'Thêm ảnh (2/5)' })).toBeEnabled();
  });

  it('chọn ảnh khác: đổi ngay rồi ghi lên server', async () => {
    const user = userEvent.setup();
    show(member);
    await user.click(await screen.findByRole('button', { name: 'Ảnh 2' }));
    expect(screen.getByRole('button', { name: 'Ảnh 2' })).toHaveAttribute('aria-pressed', 'true');
    await waitFor(() =>
      expect(h.rpc).toContainEqual([
        'set_wallpaper_prefs',
        { p_active_id: 'b', p_cover: 60, p_blur: 0 },
      ]),
    );
  });

  it('không tải được hồ sơ: vẫn là thành viên, giữ hình nền và bản nhớ trên máy', async () => {
    const mirror = JSON.stringify({ uid: 'u1', state: h.state });
    localStorage.setItem(ACCOUNT_MIRROR_KEY, mirror);
    localStorage.setItem(GUEST_IMAGE_KEY, IMAGE);
    show(noProfile);
    await waitFor(() => expect(layerImage()?.getAttribute('src')).toMatch(/^blob:/));
    expect(localStorage.getItem(ACCOUNT_MIRROR_KEY)).toBe(mirror);
    expect(screen.getByRole('group', { name: 'Chọn hình nền' })).toBeInTheDocument();
  });

  it('không tải được hồ sơ, máy chưa có bản nhớ: báo lỗi thay vì xoay mãi', () => {
    show(noProfile);
    expect(screen.getByRole('alert')).toHaveTextContent(/mạng/);
    expect(h.rpc).toEqual([]);
  });

  it('đủ 5 ảnh thì không còn ô thêm', async () => {
    h.state = {
      wallpapers: [1, 2, 3, 4, 5].map((slot) => ({ id: `w${slot}`, slot })),
      active_id: null,
      cover: 75,
      blur: 0,
    };
    show(member);
    expect(await screen.findByText(/Đã đủ 5 ảnh/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Thêm ảnh/ })).not.toBeInTheDocument();
  });
});
