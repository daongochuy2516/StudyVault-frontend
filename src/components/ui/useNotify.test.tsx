import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Modal } from './Modal';
import { ToastProvider } from './toast';
import { useNotify } from './useNotify';

function SaveButton() {
  const notify = useNotify();
  return (
    <>
      <button type="button" onClick={() => notify.success('Đã lưu')}>
        Lưu
      </button>
      <button type="button" onClick={() => notify.error('Không lưu được')}>
        Hỏng
      </button>
    </>
  );
}

describe('useNotify', () => {
  it('hiện thông báo trong vùng aria-live và đóng được', async () => {
    const user = userEvent.setup();
    render(
      <ToastProvider>
        <SaveButton />
      </ToastProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    await user.click(screen.getByRole('button', { name: 'Hỏng' }));
    const message = screen.getByText('Đã lưu');
    expect(message.closest('[aria-live="polite"]')).not.toBeNull();
    expect(screen.getByText('Không lưu được')).toBeInTheDocument();

    const [firstClose] = screen.getAllByRole('button', { name: 'Đóng thông báo' });
    await user.click(firstClose!);
    await waitFor(() => expect(screen.queryByText('Đã lưu')).not.toBeInTheDocument());
    expect(screen.getByText('Không lưu được')).toBeInTheDocument();
  });

  it('đánh dấu vùng toast khi có hộp thoại mở (điện thoại dời toast lên trên, không che nút)', async () => {
    const user = userEvent.setup();
    function WithDialog() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <button type="button" onClick={() => setOpen(true)}>
            Mở
          </button>
          <Modal open={open} onClose={() => setOpen(false)} title="Hộp thoại">
            <button type="button" onClick={() => setOpen(false)}>
              Xong
            </button>
          </Modal>
        </>
      );
    }
    render(
      <ToastProvider>
        <WithDialog />
      </ToastProvider>,
    );
    const region = screen.getByRole('region', { name: 'Thông báo' });
    expect(region).not.toHaveAttribute('data-modal-open');
    await user.click(screen.getByRole('button', { name: 'Mở' }));
    expect(region).toHaveAttribute('data-modal-open', 'true');
    await user.click(screen.getByRole('button', { name: 'Xong' }));
    await waitFor(() => expect(region).not.toHaveAttribute('data-modal-open'));
  });

  it('báo lỗi rõ khi thiếu ToastProvider', () => {
    // React in lỗi của component ra console; tắt để log test gọn.
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<SaveButton />)).toThrow(/ToastProvider/);
    spy.mockRestore();
  });
});
