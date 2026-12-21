// Mở trang với lựa chọn en nhưng chunk tiếng Anh lỗi (W15i #4): giao diện ở tiếng Việt, lựa chọn
// đã lưu vẫn en; bấm "Tiếng Việt" (đang hiện là đã chọn) phải lưu lại vi.
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { LanguageProvider } from '../i18n/LanguageProvider';
import { getLocale, getPreferredLocale, whenLocaleReady } from '../i18n/locale';
import { LanguageSwitcher } from './LanguageSwitcher';
import { ToastProvider } from './ui';

// Chạy trước mọi import (locale.ts đọc 'sv.lang' khi module nạp).
vi.hoisted(() => localStorage.setItem('sv.lang', 'en'));
vi.mock('../i18n/en', () => {
  throw new Error('offline');
});

describe('LanguageSwitcher sau khi chunk tiếng Anh lỗi lúc mở trang', () => {
  it('bấm "Tiếng Việt" lưu lại vi', async () => {
    await whenLocaleReady();
    expect(getLocale()).toBe('vi');
    expect(getPreferredLocale()).toBe('en');
    const user = userEvent.setup();
    render(
      <LanguageProvider>
        <ToastProvider>
          <LanguageSwitcher />
        </ToastProvider>
      </LanguageProvider>,
    );
    const viButton = await screen.findByRole('button', { name: 'Tiếng Việt' });
    expect(viButton).toHaveAttribute('aria-pressed', 'true');
    // Không có gì đang tải: nút English không ở trạng thái chờ mãi.
    expect(screen.getByRole('button', { name: 'English' })).not.toHaveAttribute('aria-busy');
    await user.click(viButton);
    await waitFor(() => expect(localStorage.getItem('sv.lang')).toBe('vi'));
    expect(getPreferredLocale()).toBe('vi');
    localStorage.setItem('sv.lang', 'vi');
  });
});
