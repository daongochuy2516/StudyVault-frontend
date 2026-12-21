import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ReviewSection } from '../help/sections/review';

// Mục trợ giúp "Ôn tập ngắt quãng" (/help#on-tap-ngat-quang, P6-12): nội dung khớp luật của
// 013_srs (D-38), link tới /me chỉ cho tài khoản thật.
const h = vi.hoisted(() => ({ isAccount: false }));

vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({ isAccount: h.isAccount }),
}));

function renderSection() {
  return render(
    <MemoryRouter>
      <ReviewSection id="on-tap-ngat-quang" titleKey="help.review.title" />
    </MemoryRouter>,
  );
}

beforeEach(() => {
  h.isAccount = false;
});

describe('ReviewSection', () => {
  it('có neo và tiêu đề', () => {
    const { container } = renderSection();
    expect(screen.getByRole('heading', { name: 'Ôn tập ngắt quãng' })).toBeVisible();
    expect(container.querySelector('section#on-tap-ngat-quang')).not.toBeNull();
  });

  it('gộp dữ liệu khách: chỉ câu chưa từng sai trên tài khoản mới bị xếp lại lịch (013_srs)', () => {
    renderSection();
    expect(
      screen.getByText(/được tính là một lần sai nếu câu đó chưa từng sai trên tài khoản/),
    ).toBeVisible();
    expect(screen.getByText(/câu đã từng sai giữ nguyên lịch ôn/)).toBeVisible();
  });

  it('khách không thấy link tới /me; tài khoản thì có', () => {
    renderSection();
    expect(screen.queryByRole('link', { name: 'Hôm nay cần ôn' })).toBeNull();
    h.isAccount = true;
    renderSection();
    expect(screen.getByRole('link', { name: 'Hôm nay cần ôn' })).toHaveAttribute('href', '/me');
  });
});
