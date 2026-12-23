// Mở trang với lựa chọn en nhưng chunk tiếng Anh lỗi (W15i #4): giao diện ở tiếng Việt, lựa chọn
// đã lưu vẫn en; nút đổi ngôn ngữ thử tải lại, vẫn lỗi thì báo và giữ tiếng Việt.
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '../i18n/LanguageProvider';
import { getLocale, getPreferredLocale, whenLocaleReady } from '../i18n/locale';
import { LanguageButton } from './LanguageButton';
import { ToastProvider } from './ui';

// Chạy trước mọi import (locale.ts đọc 'sv.lang' khi module nạp).
vi.hoisted(() => localStorage.setItem('sv.lang', 'en'));
vi.mock('../i18n/en', () => {
  throw new Error('offline');
});

describe('Nút đổi ngôn ngữ sau khi chunk tiếng Anh lỗi lúc mở trang', () => {
  it('bấm nút: thử lại tiếng Anh, vẫn lỗi thì báo và giữ tiếng Việt', async () => {
    await whenLocaleReady();
    expect(getLocale()).toBe('vi');
    expect(getPreferredLocale()).toBe('en');
    const user = userEvent.setup();
    render(
      <LanguageProvider>
        <ToastProvider>
          <LanguageButton />
        </ToastProvider>
      </LanguageProvider>,
    );
    await user.click(await screen.findByRole('button', { name: 'Đổi ngôn ngữ sang English' }));
    expect(await screen.findByText(/Không tải được bản tiếng Anh/)).toBeInTheDocument();
    expect(getLocale()).toBe('vi');
    expect(screen.getByRole('button', { name: 'Đổi ngôn ngữ sang English' })).toBeInTheDocument();
    localStorage.setItem('sv.lang', 'vi');
  });
});
