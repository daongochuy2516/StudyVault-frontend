import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { makeQuiz, q } from './engine/testing';
import { initialDraft, type SetupDraft } from './setup';
import { SetupScreen, type SetupScreenProps } from './SetupScreen';
import type { QuizData } from './types';

const tagged: QuizData = makeQuiz(0, 0, [
  q({ id: 'a', number: 1, tags: ['Chương 1'], difficulty: 1 }),
  q({ id: 'b', number: 2, tags: ['Chương 2'], difficulty: 3 }),
  q({ id: 'c', number: 3, tags: ['Chương 2'], difficulty: null }),
]);

function Harness(props: Partial<SetupScreenProps> & { quiz: QuizData }) {
  const [draft, setDraft] = useState<SetupDraft>(() => initialDraft(props.quiz, null));
  return (
    <SetupScreen
      title="Quiz"
      summary={null}
      isDraft={false}
      draft={draft}
      onDraft={setDraft}
      onStart={vi.fn<() => void>()}
      wrongCount={0}
      onRetrySaved={vi.fn<() => void>()}
      resume={null}
      onResume={vi.fn<() => void>()}
      onDiscard={vi.fn<() => void>()}
      onOpenBank={vi.fn<() => void>()}
      onOpenData={vi.fn<() => void>()}
      {...props}
    />
  );
}

describe('SetupScreen (Phase 5)', () => {
  it('tài khoản: câu sai tính mọi thiết bị và "Chỉ câu đã đánh dấu"', async () => {
    const user = userEvent.setup();
    const onRetrySaved = vi.fn<() => void>();
    const onRetryFlagged = vi.fn<() => void>();
    render(
      <Harness
        quiz={tagged}
        wrongCount={2}
        wrongSynced
        flaggedCount={1}
        onRetrySaved={onRetrySaved}
        onRetryFlagged={onRetryFlagged}
      />,
    );
    expect(
      screen.getByText(/còn 2 câu sai chưa làm lại đúng, tính trên mọi thiết bị/),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Làm lại 2 câu sai (mọi thiết bị)' }));
    expect(onRetrySaved).toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Chỉ câu đã đánh dấu (1)' }));
    expect(onRetryFlagged).toHaveBeenCalled();
  });

  it('khách: chữ cũ, không có nút đánh dấu; tài khoản chưa tải xong thì ẩn lối tắt', () => {
    const { rerender } = render(<Harness quiz={tagged} wrongCount={2} />);
    expect(screen.getByRole('button', { name: 'Làm lại 2 câu sai' })).toBeVisible();
    expect(screen.queryByRole('button', { name: /đánh dấu/ })).not.toBeInTheDocument();
    rerender(<Harness quiz={tagged} wrongCount={2} wrongSynced progressReady={false} />);
    expect(screen.queryByRole('button', { name: /Làm lại/ })).not.toBeInTheDocument();
  });

  it('tải tiến độ tài khoản lỗi: báo lỗi kèm nút thử lại', async () => {
    const user = userEvent.setup();
    const onRetryProgress = vi.fn<() => void>();
    const { rerender } = render(
      <Harness
        quiz={tagged}
        wrongSynced
        progressReady={false}
        progressFailed
        onRetryProgress={onRetryProgress}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(
      'Không tải được câu sai và đánh dấu đã lưu trên tài khoản.',
    );
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(onRetryProgress).toHaveBeenCalled();
    rerender(<Harness quiz={tagged} wrongSynced progressReady={false} />);
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('lọc theo thẻ / độ khó: số câu dự kiến đổi theo', async () => {
    const user = userEvent.setup();
    render(<Harness quiz={tagged} />);
    const planned = () => screen.getByText('câu sẽ được làm').previousElementSibling?.textContent;
    expect(planned()).toBe('3');
    const tags = screen.getByRole('group', { name: 'Thẻ' });
    await user.click(screen.getByRole('button', { name: 'Chương 2' }));
    expect(planned()).toBe('2');
    expect(tags).toContainElement(screen.getByRole('button', { name: 'Mọi thẻ' }));
    expect(screen.getByRole('button', { name: 'Mọi thẻ' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    await user.click(screen.getByRole('button', { name: 'Khó' }));
    expect(planned()).toBe('1');
    await user.click(screen.getByRole('button', { name: 'Mọi mức' }));
    await user.click(screen.getByRole('button', { name: 'Mọi thẻ' }));
    expect(planned()).toBe('3');
  });

  it('số câu: có chip 50, nhập số khác, xoá trống thì về mặc định của quiz', async () => {
    const user = userEvent.setup();
    const quiz = makeQuiz(80, 0);
    quiz.settings = { ...quiz.settings, defaultCount: 40 };
    render(<Harness quiz={quiz} />);
    const planned = () => screen.getByText('câu sẽ được làm').previousElementSibling?.textContent;
    const chip = (name: string) => screen.getByRole('button', { name });
    const input = screen.getByRole('textbox', { name: 'Nhập số câu khác' });
    await user.click(chip('50'));
    expect(planned()).toBe('50');
    expect(input).toHaveValue('');

    await user.type(input, '0a37');
    expect(input).toHaveValue('37');
    expect(planned()).toBe('37');
    expect(chip('50')).toHaveAttribute('aria-pressed', 'false');

    // Số trùng một chip vẫn nằm trong ô; nhiều hơn số câu có thì làm hết.
    await user.clear(input);
    expect(planned()).toBe('40');
    expect(chip('40')).toHaveAttribute('aria-pressed', 'true');
    await user.type(input, '200');
    expect(input).toHaveValue('200');
    expect(planned()).toBe('80');

    await user.click(chip('20'));
    expect(input).toHaveValue('');
    expect(planned()).toBe('20');
  });

  it('số câu tự nhập đã lưu từ lần trước hiện lại trong ô', () => {
    const quiz = makeQuiz(80, 0);
    const draft = { ...initialDraft(quiz, null), count: 37 };
    render(<Harness quiz={quiz} draft={draft} />);
    expect(screen.getByRole('textbox', { name: 'Nhập số câu khác' })).toHaveValue('37');
  });

  it('quiz không có thẻ / độ khó thì không hiện bộ lọc', () => {
    render(<Harness quiz={makeQuiz(3, 0)} />);
    expect(screen.queryByRole('group', { name: 'Thẻ' })).not.toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'Độ khó' })).not.toBeInTheDocument();
  });
});
