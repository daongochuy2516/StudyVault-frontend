import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog';

describe('ConfirmDialog', () => {
  it('requireText: chỉ bật nút xác nhận khi gõ đúng chuỗi', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn<() => void>();
    const onClose = vi.fn<() => void>();
    render(
      <ConfirmDialog
        open
        onClose={onClose}
        title="Xoá không gian"
        message="Không hoàn tác được."
        confirmLabel="Xoá"
        danger
        requireText="Toán 12"
        onConfirm={onConfirm}
      />,
    );

    const confirm = screen.getByRole('button', { name: 'Xoá' });
    const input = screen.getByRole('textbox');
    expect(confirm).toBeDisabled();

    await user.type(input, 'toán 12');
    expect(confirm).toBeDisabled();

    await user.clear(input);
    await user.type(input, 'Toán 12');
    expect(confirm).toBeEnabled();

    await user.click(confirm);
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('onConfirm reject: giữ hộp thoại mở để thử lại', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn<() => void>();
    const onConfirm = vi.fn<() => Promise<void>>(() => Promise.reject(new Error('mạng lỗi')));
    render(
      <ConfirmDialog
        open
        onClose={onClose}
        title="Rời nhóm"
        message="Bạn chắc chứ?"
        confirmLabel="Rời"
        onConfirm={onConfirm}
      />,
    );

    // Không có requireText thì focus mặc định nằm ở nút Huỷ (an toàn khi lỡ bấm Enter).
    expect(screen.getByRole('button', { name: 'Huỷ' })).toHaveFocus();

    await user.click(screen.getByRole('button', { name: 'Rời' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Rời' })).toBeEnabled();
  });
});
