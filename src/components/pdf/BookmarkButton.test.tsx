import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { guestBookmarksKey } from '../../api/annotations';
import { AuthContext } from '../../auth/AuthContext';
import { ToastProvider } from '../ui';
import { PdfBookmarks } from './BookmarkButton';

const h = vi.hoisted(() => ({ account: null as { userId: string } | null }));
vi.mock('../../auth/AuthContext', async () => {
  const { createContext } = await import('react');
  return {
    AuthContext: createContext<{ status: 'loading' | 'ready' } | null>(null),
    useAccountIdentity: () => h.account,
  };
});

const ITEM = 'pdf-1';

function renderControls(
  page: number,
  onGoTo = vi.fn<(page: number) => void>(),
  authStatus?: 'loading' | 'ready',
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const controls = (
    <QueryClientProvider client={client}>
      <ToastProvider>
        <PdfBookmarks itemId={ITEM} page={page} numPages={10} onGoTo={onGoTo} />
      </ToastProvider>
    </QueryClientProvider>
  );
  const utils = render(
    authStatus ? (
      <AuthContext value={{ status: authStatus } as never}>{controls}</AuthContext>
    ) : (
      controls
    ),
  );
  return { ...utils, onGoTo };
}

beforeEach(() => {
  localStorage.clear();
  h.account = null;
});

describe('PdfBookmarks (khách)', () => {
  it('đánh dấu trang hiện tại, bỏ đánh dấu; lưu trên máy', async () => {
    const user = userEvent.setup();
    renderControls(3);
    await user.click(await screen.findByRole('button', { name: 'Đánh dấu trang 3' }));
    const pressed = await screen.findByRole('button', { name: 'Bỏ dấu trang 3' });
    expect(pressed).toHaveAttribute('aria-pressed', 'true');
    expect(JSON.parse(localStorage.getItem(guestBookmarksKey(ITEM))!)).toEqual([
      expect.objectContaining({ anchor: { page: 3 }, label: 'Trang 3' }),
    ]);
    await user.click(pressed);
    await screen.findByRole('button', { name: 'Đánh dấu trang 3' });
    expect(localStorage.getItem(guestBookmarksKey(ITEM))).toBeNull();
  });

  it('danh sách theo số trang; mở dấu trang thì nhảy trang (trang không còn → trang cuối)', async () => {
    localStorage.setItem(
      guestBookmarksKey(ITEM),
      JSON.stringify([
        { id: 'b', anchor: { page: 12 }, label: 'Trang 12', createdAt: '2026-12-01' },
        { id: 'a', anchor: { page: 2 }, label: 'Trang 2', createdAt: '2026-12-02' },
      ]),
    );
    const user = userEvent.setup();
    const { onGoTo } = renderControls(1);
    await user.click(await screen.findByRole('button', { name: 'Dấu trang (2)' }));
    const dialog = await screen.findByRole('dialog', { name: 'Dấu trang' });
    const items = within(dialog).getAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual([
      expect.stringContaining('Trang 2 / 10'),
      expect.stringContaining('Tài liệu không còn trang này'),
    ]);
    await user.click(within(dialog).getByRole('button', { name: /^Trang 12/ }));
    expect(onGoTo).toHaveBeenCalledWith(10);
  });

  it('nút trong hộp danh sách thêm dấu trang cho trang hiện tại (cách dùng dưới 640px)', async () => {
    const user = userEvent.setup();
    renderControls(5);
    await user.click(await screen.findByRole('button', { name: 'Dấu trang (0)' }));
    const dialog = await screen.findByRole('dialog', { name: 'Dấu trang' });
    expect(within(dialog).getByText('Chưa có dấu trang nào trong mục này.')).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Đánh dấu trang 5' }));
    await waitFor(() => expect(within(dialog).getAllByRole('listitem')).toHaveLength(1));
    expect(within(dialog).getByText(/chỉ lưu trên trình duyệt này/)).toBeVisible();
  });
});

describe('PdfBookmarks (đang đọc phiên)', () => {
  it('chưa biết danh tính: không hiện dấu trang của khách, không quay vòng, không ghi vào máy', async () => {
    localStorage.setItem(
      guestBookmarksKey(ITEM),
      JSON.stringify([{ id: 'g', anchor: { page: 2 }, label: 'Trang 2', createdAt: '2026-12-01' }]),
    );
    const before = localStorage.getItem(guestBookmarksKey(ITEM));
    const user = userEvent.setup();
    renderControls(5, undefined, 'loading');
    expect(screen.getByRole('button', { name: 'Đánh dấu trang 5' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Dấu trang (0)' }));
    const dialog = await screen.findByRole('dialog', { name: 'Dấu trang' });
    expect(within(dialog).queryByRole('status')).toBeNull();
    expect(within(dialog).getByText('Chưa có dấu trang nào trong mục này.')).toBeVisible();
    expect(within(dialog).queryByText(/chỉ lưu trên trình duyệt này/)).toBeNull();
    const add = within(dialog).getByRole('button', { name: 'Đánh dấu trang 5' });
    expect(add).toBeDisabled();
    expect(localStorage.getItem(guestBookmarksKey(ITEM))).toBe(before);
  });

  it('phiên đã đọc xong (khách): dấu trang trên máy hiện ra', async () => {
    localStorage.setItem(
      guestBookmarksKey(ITEM),
      JSON.stringify([{ id: 'g', anchor: { page: 2 }, label: 'Trang 2', createdAt: '2026-12-01' }]),
    );
    renderControls(2, undefined, 'ready');
    expect(await screen.findByRole('button', { name: 'Bỏ dấu trang 2' })).toBeEnabled();
  });
});
