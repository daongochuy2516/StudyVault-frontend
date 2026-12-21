import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Asset } from '../../../api/assets';
import { ToastProvider } from '../../../components/ui';
import { AssetsTab } from './AssetsTab';

const m = vi.hoisted(() => ({
  upload: vi.fn<(v: unknown) => Promise<unknown>>(),
  rename: vi.fn<(v: { id: string; name: string }) => Promise<unknown>>(),
  remove: vi.fn<(ids: string[]) => Promise<{ cleaned: boolean }>>(),
  assets: [] as Asset[],
  lessons: [] as { item_id: string; title: string; body_md: string }[],
  lessonsEnabled: [] as boolean[],
  lessonsFailed: false,
  refetchLessons: vi.fn<() => void>(),
}));

function makeAsset(id: string, name: string, extra: Partial<Asset> = {}): Asset {
  return {
    id,
    space_id: 'sp1',
    item_id: null,
    name,
    storage_path: `sp1/_shared/${id}-${name}`,
    mime: 'image/webp',
    size_bytes: 2048,
    width: 800,
    height: 600,
    sha256: null,
    created_by: null,
    created_at: '2026-01-01T00:00:00Z',
    updated_at: '2026-01-01T00:00:00Z',
    ...extra,
  };
}

vi.mock('../../../api/assets', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/assets')>();
  const { fakeMutation: fake } = await import('../quiz/testing');
  return {
    ...actual,
    useSpaceAssets: () => ({
      data: m.assets,
      isPending: false,
      isError: false,
      refetch: vi.fn<() => void>(),
    }),
    useAssetUrls: () => ({ resolve: () => null, pending: false }),
    useAssetMutations: () => ({
      upload: fake(m.upload),
      rename: fake(m.rename),
      remove: fake(m.remove),
    }),
  };
});

vi.mock('../../../api/items', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/items')>();
  return {
    ...actual,
    useSpaceItems: () => ({
      data: [{ id: 'it1', title: 'Bài một', type: 'lesson' }],
      isPending: false,
    }),
  };
});

vi.mock('../../../api/lessons', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/lessons')>();
  return {
    ...actual,
    useSpaceLessonBodies: (_spaceId: string, opts: { enabled: boolean }) => {
      m.lessonsEnabled.push(opts.enabled);
      if (m.lessonsFailed && opts.enabled) {
        return {
          data: undefined,
          isPending: false,
          isError: true,
          isFetching: false,
          refetch: m.refetchLessons,
        };
      }
      return { data: opts.enabled ? m.lessons : undefined, isPending: !opts.enabled };
    },
  };
});

function renderTab() {
  return render(
    <MemoryRouter initialEntries={['/admin/spaces/sp1?tab=assets']}>
      <ToastProvider>
        <AssetsTab spaceId="sp1" />
      </ToastProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  m.assets = [
    makeAsset('a1', 'so-do.webp'),
    makeAsset('a2', 'hinh.png', { item_id: 'it1', mime: 'image/png' }),
  ];
  m.lessons = [{ item_id: 'it1', title: 'Bài một', body_md: '![](asset:so-do.webp)' }];
  m.lessonsEnabled = [];
  m.lessonsFailed = false;
  m.rename.mockResolvedValue({ id: 'a1', name: 'so-do-moi.webp', old_name: 'so-do.webp' });
  m.remove.mockResolvedValue({ cleaned: true });
});

describe('AssetsTab', () => {
  it('liệt kê ảnh, ảnh dùng chung / thuộc mục; chưa đọc thân bài khi chưa mở hộp thoại', () => {
    renderTab();
    const list = screen.getByRole('list', { name: 'Ảnh và file của không gian' });
    expect(within(list).getByText('so-do.webp')).toBeVisible();
    expect(within(list).getByText('hinh.png')).toBeVisible();
    expect(within(list).getByText('Dùng chung')).toBeVisible();
    expect(within(list).getByText('Bài một')).toBeVisible();
    expect(m.lessonsEnabled.every((e) => !e)).toBe(true);
  });

  it('đổi tên: cảnh báo bài đang dùng, chặn tên sai / trùng, gọi rename', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole('button', { name: 'Đổi tên “so-do.webp”' }));
    const dialog = screen.getByRole('dialog', { name: 'Đổi tên ảnh' });
    expect(within(dialog).getByText(/Đang dùng trong “Bài một”/)).toBeVisible();

    const input = within(dialog).getByLabelText(/Tên mới/);
    const submit = within(dialog).getByRole('button', { name: 'Đổi tên' });
    await user.clear(input);
    await user.type(input, 'Sơ Đồ');
    await user.click(submit);
    expect(m.rename).not.toHaveBeenCalled();

    await user.clear(input);
    await user.type(input, 'hinh.png');
    await user.click(submit);
    expect(m.rename).not.toHaveBeenCalled();

    await user.clear(input);
    await user.type(input, 'so-do-moi.webp');
    await user.click(submit);
    expect(m.rename).toHaveBeenCalledWith({ id: 'a1', name: 'so-do-moi.webp' });
    expect(await screen.findByText('Đã đổi “so-do.webp” thành “so-do-moi.webp”.')).toBeVisible();
  });

  it('xoá qua hộp xác nhận, có cảnh báo nơi dùng', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole('button', { name: 'Xoá “so-do.webp”' }));
    const dialog = screen.getByRole('dialog', { name: 'Xoá ảnh?' });
    expect(within(dialog).getByText(/Đang dùng trong “Bài một”/)).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Xoá ảnh' }));
    expect(m.remove).toHaveBeenCalledWith(['a1']);
    expect(await screen.findByText('Đã xoá “so-do.webp”.')).toBeVisible();
  });

  it('ảnh không bài nào dùng: báo chưa dùng', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole('button', { name: 'Đổi tên “hinh.png”' }));
    expect(screen.getByText('Chưa bài học nào gọi tới ảnh này.')).toBeVisible();
  });

  it('không đọc được bài đang dùng ảnh: báo không kiểm tra được (không nói "chưa dùng"), thử lại', async () => {
    m.lessonsFailed = true;
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole('button', { name: 'Đổi tên “hinh.png”' }));
    const dialog = screen.getByRole('dialog', { name: 'Đổi tên ảnh' });
    expect(within(dialog).getByText(/Không kiểm tra được bài học nào/)).toBeVisible();
    expect(within(dialog).queryByText('Chưa bài học nào gọi tới ảnh này.')).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Thử lại' }));
    expect(m.refetchLessons).toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Huỷ' }));

    await user.click(screen.getByRole('button', { name: 'Xoá “so-do.webp”' }));
    const del = screen.getByRole('dialog', { name: 'Xoá ảnh?' });
    expect(within(del).getByText(/Không kiểm tra được bài học nào/)).toBeVisible();
  });

  it('không gian chưa có ảnh: trạng thái trống', () => {
    m.assets = [];
    renderTab();
    expect(screen.getByText('Chưa có ảnh nào')).toBeVisible();
  });
});
