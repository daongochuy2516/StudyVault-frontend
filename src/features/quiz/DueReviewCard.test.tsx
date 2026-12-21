import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { DueReviewCard, dueCardState, type DueReviewInfo } from './DueReviewCard';

function info(patch: Partial<DueReviewInfo> = {}): DueReviewInfo {
  return {
    ids: [],
    failed: false,
    onRetry: vi.fn<() => void>(),
    nextDueAt: null,
    highlighted: false,
    onStart: vi.fn<() => void>(),
    ...patch,
  };
}

function renderCard(props: DueReviewInfo) {
  return render(
    <MemoryRouter>
      <DueReviewCard {...props} />
    </MemoryRouter>,
  );
}

describe('dueCardState', () => {
  it.each([
    [{ ids: ['a'], failed: false, highlighted: false }, 'ready'],
    [{ ids: ['a'], failed: false, highlighted: true }, 'ready'],
    [{ ids: [], failed: false, highlighted: false }, 'hidden'],
    [{ ids: null, failed: false, highlighted: false }, 'hidden'],
    [{ ids: null, failed: true, highlighted: false }, 'hidden'],
    [{ ids: [], failed: false, highlighted: true }, 'empty'],
    [{ ids: null, failed: false, highlighted: true }, 'loading'],
    [{ ids: null, failed: true, highlighted: true }, 'failed'],
  ] as const)('%o → %s', (input, expected) => {
    expect(dueCardState(input)).toBe(expected);
  });
});

describe('DueReviewCard', () => {
  it('có câu đến hạn: nút "Ôn tập đến hạn (N)" gọi onStart', async () => {
    const props = info({ ids: ['a', 'b', 'c'] });
    renderCard(props);
    expect(screen.getByRole('heading', { name: 'Ôn tập đến hạn' })).toBeVisible();
    expect(screen.getByText(/3 câu đến hạn ôn/)).toBeVisible();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Ôn tập đến hạn (3)' }));
    expect(props.onStart).toHaveBeenCalledOnce();
    expect(screen.queryByText(/tối đa/)).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Cách ôn tập ngắt quãng/ })).toHaveAttribute(
      'href',
      '/help#on-tap-ngat-quang',
    );
  });

  it('đủ 200 câu: báo mỗi lượt tối đa 200 câu', () => {
    renderCard(info({ ids: Array.from({ length: 200 }, (_, i) => `q${i}`) }));
    expect(screen.getByText('Mỗi lượt ôn tối đa 200 câu, quá hạn lâu nhất trước.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Ôn tập đến hạn (200)' })).toBeVisible();
  });

  it('không có câu đến hạn và không vào từ /me: không hiện gì', () => {
    const { container } = renderCard(info({ ids: [] }));
    expect(container).toBeEmptyDOMElement();
  });

  it('vào từ /me mà không còn câu nào: báo trống, kèm lần ôn tới nếu có', () => {
    const next = new Date(Date.now() + 2 * 3600_000).toISOString();
    renderCard(info({ ids: [], highlighted: true, nextDueAt: next }));
    expect(screen.getByRole('status')).toHaveTextContent('Hôm nay không còn câu nào cần ôn');
    expect(screen.getByText(/Lần ôn tới:/)).toHaveTextContent('sau 2 giờ nữa');
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('vào từ /me, đang tải / lỗi', async () => {
    const { rerender } = renderCard(info({ ids: null, highlighted: true }));
    expect(screen.getByRole('status')).toHaveTextContent('Đang tải câu đến hạn');
    const props = info({ ids: null, highlighted: true, failed: true });
    rerender(
      <MemoryRouter>
        <DueReviewCard {...props} />
      </MemoryRouter>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Không tải được câu đến hạn ôn.');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(props.onRetry).toHaveBeenCalledOnce();
  });
});
