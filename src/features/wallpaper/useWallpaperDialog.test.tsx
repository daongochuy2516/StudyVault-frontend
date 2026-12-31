// Nút hình nền nằm trên header của cả site: tải chunk hộp thoại lỗi chỉ được thành thông báo.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/ui';
import { useWallpaperDialog } from './useWallpaperDialog';

vi.mock('./WallpaperDialog', () => {
  throw new TypeError('Failed to fetch dynamically imported module');
});

function Header() {
  const [open, dialog] = useWallpaperDialog();
  return (
    <header>
      <button onClick={open}>Mở</button>
      {dialog}
    </header>
  );
}

it('mất mạng: báo lỗi, trang còn nguyên', async () => {
  render(
    <ToastProvider>
      <Header />
    </ToastProvider>,
  );
  await userEvent.click(screen.getByRole('button', { name: 'Mở' }));
  expect(await screen.findByText(/mạng/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Mở' })).toBeInTheDocument();
});
