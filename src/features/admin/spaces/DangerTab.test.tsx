import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Space } from '../../../api/spaces';
import { ToastProvider } from '../../../components/ui';
import { DangerTab } from './DangerTab';

const removeAsync = vi.fn<(id: string) => Promise<string>>();

vi.mock('../../../api/spaces', () => ({
  useSpaceMutations: () => ({ remove: { mutateAsync: removeAsync, isPending: false } }),
}));

const SPACE = { id: 'sp1', slug: 'triet-hoc', title: 'Triết học' } as Space;

function renderTab() {
  return render(
    <MemoryRouter initialEntries={['/admin/spaces/sp1?tab=danger']}>
      <ToastProvider>
        <Routes>
          <Route path="/admin/spaces/sp1" element={<DangerTab space={SPACE} />} />
          <Route path="/admin/spaces" element={<p>Danh sách không gian</p>} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  removeAsync.mockResolvedValue('2027-01-20T00:00:00Z');
});

describe('DangerTab', () => {
  it('chuyển vào thùng rác: hỏi lại (không phải gõ slug), rồi về danh sách', async () => {
    const user = userEvent.setup();
    renderTab();
    expect(screen.getByRole('link', { name: 'Mở thùng rác' })).toHaveAttribute(
      'href',
      '/admin/trash?view=spaces',
    );
    await user.click(screen.getByRole('button', { name: 'Chuyển vào thùng rác' }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText(/Slug triet-hoc vẫn được giữ/)).toBeVisible();
    expect(within(dialog).queryByRole('textbox')).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Chuyển vào thùng rác' }));
    expect(removeAsync).toHaveBeenCalledWith('sp1');
    expect(await screen.findByText('Danh sách không gian')).toBeVisible();
    expect(screen.getByText(/Đã chuyển “Triết học” vào thùng rác/)).toBeVisible();
  });

  it('lỗi: báo lỗi, ở lại trang', async () => {
    const { ApiError } = await import('../../../api/errors');
    removeAsync.mockRejectedValueOnce(new ApiError('forbidden'));
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole('button', { name: 'Chuyển vào thùng rác' }));
    await user.click(
      within(screen.getByRole('dialog')).getByRole('button', { name: 'Chuyển vào thùng rác' }),
    );
    expect(await screen.findByRole('dialog')).toBeVisible();
    expect(screen.queryByText('Danh sách không gian')).toBeNull();
  });
});
