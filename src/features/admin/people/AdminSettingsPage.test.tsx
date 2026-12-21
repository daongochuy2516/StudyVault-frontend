import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../../components/ui';
import AdminSettingsPage from './AdminSettingsPage';

const mocks = vi.hoisted(() => ({ mutate: vi.fn<(...args: unknown[]) => void>() }));

vi.mock('../../../api/settings', () => ({
  useSiteSettings: () => ({
    isPending: false,
    isError: false,
    data: {
      id: true,
      site_name: 'StudyVault',
      tagline: null,
      og_image_path: null,
      default_grant_ttl: '30 days',
      signup_enabled: true,
      created_at: '',
      updated_at: '',
    },
  }),
  useUpdateSiteSettings: () => ({ mutate: mocks.mutate, isPending: false }),
}));

describe('AdminSettingsPage', () => {
  it('chỉ bật Lưu khi có thay đổi và chỉ gửi trường đã đổi', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ToastProvider>
          <AdminSettingsPage />
        </ToastProvider>
      </MemoryRouter>,
    );

    const save = screen.getByRole('button', { name: 'Lưu thay đổi' });
    expect(save).toBeDisabled();
    expect(screen.getByRole('combobox')).toHaveTextContent('30 ngày');

    await user.click(screen.getByRole('switch'));
    expect(screen.getByText('Có thay đổi chưa lưu')).toBeInTheDocument();
    expect(save).toBeEnabled();

    await user.type(screen.getByRole('textbox', { name: 'Khẩu hiệu' }), '  Ôn thi  ');
    await user.click(save);
    expect(mocks.mutate).toHaveBeenCalledWith(
      { signup_enabled: false, tagline: 'Ôn thi' },
      expect.anything(),
    );

    // Hoàn tác đưa form về bản trên server.
    await user.click(screen.getByRole('button', { name: 'Hoàn tác' }));
    expect(save).toBeDisabled();
    expect(screen.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
  });

  it('báo lỗi tại ô khi tên site rỗng, không gửi', async () => {
    const user = userEvent.setup();
    mocks.mutate.mockClear();
    render(
      <MemoryRouter>
        <ToastProvider>
          <AdminSettingsPage />
        </ToastProvider>
      </MemoryRouter>,
    );
    await user.clear(screen.getByRole('textbox', { name: /Tên site/ }));
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(screen.getByText('Nhập tên site (1–60 ký tự).')).toBeInTheDocument();
    expect(mocks.mutate).not.toHaveBeenCalled();
  });
});
