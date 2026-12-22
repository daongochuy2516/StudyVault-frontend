// Mở trang với lựa chọn en nhưng chunk tiếng Anh lỗi (W15i #4): giao diện ở tiếng Việt, lựa chọn
// đã lưu vẫn en; bấm "Tiếng Việt" (đang hiện là đã chọn) phải lưu lại vi.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '../i18n/LanguageProvider';
import { getLocale, getPreferredLocale, whenLocaleReady } from '../i18n/locale';
import { ThemeProvider } from '../theme/ThemeProvider';
import { ThemeMenu } from './ThemeMenu';
import { ToastProvider } from './ui';

// Chạy trước mọi import (locale.ts đọc 'sv.lang' khi module nạp).
vi.hoisted(() => localStorage.setItem('sv.lang', 'en'));
vi.mock('../i18n/en', () => {
  throw new Error('offline');
});

describe('Chọn ngôn ngữ (menu giao diện của khách) sau khi chunk tiếng Anh lỗi lúc mở trang', () => {
  it('bấm "Tiếng Việt" lưu lại vi', async () => {
    await whenLocaleReady();
    expect(getLocale()).toBe('vi');
    expect(getPreferredLocale()).toBe('en');
    const user = userEvent.setup();
    render(
      <ThemeProvider>
        <LanguageProvider>
          <ToastProvider>
            <ThemeMenu showLanguage />
          </ToastProvider>
        </LanguageProvider>
      </ThemeProvider>,
    );
    await user.click(await screen.findByRole('button', { name: /^Giao diện:/ }));
    const viItem = screen.getByRole('menuitemradio', { name: 'Tiếng Việt' });
    // Đang hiển thị tiếng Việt nên mục này được đánh dấu, dù lựa chọn đã lưu vẫn là en.
    expect(viItem).toHaveAttribute('aria-checked', 'true');
    await user.click(viItem);
    await waitFor(() => expect(localStorage.getItem('sv.lang')).toBe('vi'));
    expect(getPreferredLocale()).toBe('vi');
    localStorage.setItem('sv.lang', 'vi');
  });
});
