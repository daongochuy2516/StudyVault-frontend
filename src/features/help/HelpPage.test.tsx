import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../components/ui';
import { ERROR_CODES } from '../../formats';
import HelpPage from './HelpPage';

const h = vi.hoisted(() => ({ isAdmin: false }));
vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({ isAdmin: h.isAdmin }),
  useAccountIdentity: () => null,
}));
// Nút "Tải Claude Skill" (W5) đọc bản mẫu admin sửa qua useQuery.
vi.mock('../../api/prompts', () => ({
  usePromptOverrides: () => ({ data: [], isPending: false, fetchStatus: 'idle' }),
}));
vi.mock('../../theme/ThemeContext', () => ({ useTheme: () => ({ theme: 'dark' }) }));

function renderPage() {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/help#nhap-bang-ai']}>
        <HelpPage />
      </MemoryRouter>
    </ToastProvider>,
  );
}

describe('HelpPage', () => {
  it('có mục Nhập bằng AI, Claude Project và giải thích mọi mã lỗi E_*', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 2, name: 'Nhập bằng AI' })).toBeVisible();
    expect(screen.getByRole('button', { name: 'Tải hướng dẫn cho Claude Project' })).toBeVisible();
    for (const code of ERROR_CODES) expect(screen.getByText(code)).toBeVisible();
    // Người không phải admin không thấy nút mở wizard.
    expect(screen.queryByRole('link', { name: /Mở wizard/ })).not.toBeInTheDocument();
  });

  it('mỗi bước có ảnh minh hoạ theo theme đang dùng', () => {
    renderPage();
    const shot = screen.getByRole('img', { name: 'Ảnh chụp màn hình wizard ở bước "Dán kết quả"' });
    expect(shot).toHaveAttribute('src', '/help/import-step-4-dark.webp');
    expect(screen.getAllByRole('img', { name: /Ảnh chụp màn hình wizard/ })).toHaveLength(7);
  });

  it('có mục Dữ liệu của bạn nói rõ admin xem được lịch sử (D-20)', () => {
    renderPage();
    const section = screen.getByRole('region', { name: 'Dữ liệu của bạn' });
    expect(section).toHaveAttribute('id', 'du-lieu');
    expect(section).toHaveTextContent('Admin xem được lịch sử làm bài của từng người');
    expect(section).toHaveTextContent('Xoá tài khoản sẽ xoá sạch tiến độ');
    expect(screen.getByRole('link', { name: 'Dữ liệu của bạn' })).toHaveAttribute(
      'href',
      '#du-lieu',
    );
  });

  it('admin thấy nút mở wizard', () => {
    h.isAdmin = true;
    renderPage();
    expect(screen.getByRole('link', { name: /Mở wizard/ })).toHaveAttribute(
      'href',
      '/admin/import',
    );
  });
});
