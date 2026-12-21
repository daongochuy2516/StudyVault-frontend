import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ItemProgressBadge } from './ItemProgressBadge';

describe('ItemProgressBadge', () => {
  it('quiz: điểm tốt nhất, câu sai còn lại, số câu đã làm', () => {
    render(
      <ItemProgressBadge
        progress={{
          item_id: 'q',
          type: 'quiz',
          attempts: 2,
          last_score_pct: 50,
          best_score_pct: 80,
          wrong_remaining: 3,
          seen_count: 12,
          question_count: 20,
        }}
      />,
    );
    expect(screen.getByText('Tốt nhất 80%')).toBeVisible();
    expect(screen.getByText('3 câu sai')).toBeVisible();
    expect(screen.getByText('Đã làm 12/20 câu')).toBeVisible();
  });

  it('quiz mới làm từng câu (chưa nộp): không có điểm', () => {
    render(
      <ItemProgressBadge
        progress={{
          item_id: 'q',
          type: 'quiz',
          attempts: 0,
          last_score_pct: null,
          best_score_pct: null,
          wrong_remaining: 0,
          seen_count: 2,
          question_count: 5,
        }}
      />,
    );
    expect(screen.queryByText(/Tốt nhất/)).not.toBeInTheDocument();
    expect(screen.queryByText(/câu sai/)).not.toBeInTheDocument();
    expect(screen.getByText('Đã làm 2/5 câu')).toBeVisible();
  });

  it('bài học: % đã đọc, hoặc Đã xong; chưa có vị trí thì không vẽ', () => {
    const { rerender, container } = render(
      <ItemProgressBadge
        progress={{ item_id: 'l', type: 'lesson', ratio: 0.456, completed_at: null }}
      />,
    );
    expect(screen.getByText('Đã đọc 46%')).toBeVisible();
    rerender(
      <ItemProgressBadge
        progress={{
          item_id: 'l',
          type: 'lesson',
          ratio: 0.5,
          completed_at: '2026-12-20T08:00:00Z',
        }}
      />,
    );
    expect(screen.getByText('Đã xong')).toBeVisible();
    rerender(
      <ItemProgressBadge
        progress={{ item_id: 'l', type: 'lesson', ratio: null, completed_at: null }}
      />,
    );
    expect(container).toBeEmptyDOMElement();
  });
});
