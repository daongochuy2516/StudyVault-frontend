import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EmailAuthHelpSection } from './EmailAuthHelpSection';

vi.mock('../../auth/AuthContext', () => ({ useAuth: () => ({ isAccount: false }) }));

function renderSection() {
  return render(
    <MemoryRouter>
      <EmailAuthHelpSection id="quen-mat-khau" titleKey="emailAuth.help.title" />
    </MemoryRouter>,
  );
}

describe('EmailAuthHelpSection (/help#quen-mat-khau)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('cờ tắt: chỉ hướng dẫn liên hệ admin, không nhắc thư / lời mời qua email', () => {
    renderSection();
    expect(screen.getByText(/liên hệ admin/)).toBeInTheDocument();
    expect(screen.queryByText(/Được mời qua email/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Liên kết trong thư/)).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Mở trang Quên mật khẩu' })).not.toBeInTheDocument();
  });

  it('cờ bật: tự đặt lại mật khẩu, lời mời qua email, cảnh báo an toàn, link tới trang quên mật khẩu', () => {
    vi.stubEnv('VITE_EMAIL_AUTH_ENABLED', 'true');
    renderSection();
    expect(screen.getByText(/bấm "Quên mật khẩu\?"/)).toBeInTheDocument();
    expect(screen.getByText(/Được mời qua email/)).toBeInTheDocument();
    expect(screen.getByText(/Liên kết trong thư/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Mở trang Quên mật khẩu' })).toHaveAttribute(
      'href',
      '/forgot-password',
    );
  });
});
