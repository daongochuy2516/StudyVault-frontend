import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { answer, buildSession, finish, select, summarize, type Session } from '../engine';
import { q } from '../engine/testing';
import { DEFAULT_QUIZ_SETTINGS, type PlayerQuestion, type QuizData } from '../types';
import { AnswerSheet } from './AnswerSheet';
import { paperConfig } from './paperSession';

const quiz: QuizData = {
  item_id: 'paper-1',
  language: 'vi',
  settings: DEFAULT_QUIZ_SETTINGS,
  question_count: 4,
  updated_at: '2026-01-01T00:00:00Z',
  sections: [{ id: 's1', key: 'p1', title: 'Phần I', description: null, sort_order: 0 }],
  questions: [
    q({ id: 'q1', number: 1, stem_md: 'Câu 1', answer: 'b', source_ref: 'tr. 2' }),
    q({
      id: 'q2',
      number: 2,
      stem_md: 'Câu 2',
      type: 'multiple',
      answer: ['a', 'c'],
      sort_order: 2,
      explanation_md: 'A và C đều đúng.',
    }),
    q({
      id: 'q3',
      number: 3,
      stem_md: 'Câu 3a',
      type: 'true_false',
      options: [
        { id: 'a', md: 'Đúng' },
        { id: 'b', md: 'Sai' },
      ],
      answer: 'a',
      sort_order: 3,
    }),
    q({
      id: 'q4',
      number: 4,
      stem_md: 'Câu 4',
      type: 'short_text',
      options: [],
      answer: ['0,5', '0.5'],
      sort_order: 4,
    }),
  ],
};

const byId = new Map<string, PlayerQuestion>(quiz.questions.map((x) => [x.id, x]));

function Harness({
  initial,
  onPage,
  onSession,
}: {
  initial: Session;
  onPage?: (page: number) => void;
  onSession?: (s: Session) => void;
}) {
  const [session, setSession] = useState(initial);
  return (
    <AnswerSheet
      quiz={quiz}
      session={session}
      questionsById={byId}
      mode="play"
      onPage={onPage}
      onChange={(fn) =>
        setSession((s) => {
          const next = fn(s);
          onSession?.(next);
          return next;
        })
      }
    />
  );
}

function row(id: string): HTMLElement {
  const el = document.querySelector<HTMLElement>(`[data-question="${id}"]`);
  if (!el) throw new Error(`không thấy dòng ${id}`);
  return el;
}

describe('AnswerSheet', () => {
  it('câu một đáp án: radiogroup, một ô nhận Tab, mũi tên chỉ chuyển ô, Space tô', async () => {
    const user = userEvent.setup();
    let latest: Session | null = null;
    render(
      <Harness
        initial={buildSession(quiz, paperConfig('exam', null), 1)}
        onSession={(s) => (latest = s)}
      />,
    );
    const group = screen.getByRole('radiogroup', { name: 'Câu 1' });
    const radios = within(group).getAllByRole('radio');
    expect(radios.map((r) => r.textContent)).toEqual(['AA', 'BB', 'CC', 'DD']);
    expect(radios.map((r) => r.tabIndex)).toEqual([0, -1, -1, -1]);

    radios[0]!.focus();
    await user.keyboard('{ArrowRight}');
    expect(radios[1]).toHaveFocus();
    expect(radios[1]).toHaveAttribute('aria-checked', 'false');
    await user.keyboard('{End}');
    expect(radios[3]).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(radios[0]).toHaveFocus();
    await user.keyboard('{ArrowLeft}{ArrowLeft}');
    expect(radios[2]).toHaveFocus();
    await user.keyboard(' ');
    expect(radios[2]).toHaveAttribute('aria-checked', 'true');
    expect(latest!.answers.q1).toBe('c');
    // Ô đã tô nhận Tab.
    expect(radios.map((r) => r.tabIndex)).toEqual([-1, -1, 0, -1]);
    // Bấm lại ô đã tô: bỏ tô (thi thử).
    await user.click(radios[2]!);
    expect(radios[2]).toHaveAttribute('aria-checked', 'false');
    expect(latest!.answers.q1).toBeUndefined();
  });

  it('radio đã tô: Space / Enter lần nữa không xoá câu; Delete xoá', async () => {
    const user = userEvent.setup();
    let latest: Session | null = null;
    render(
      <Harness
        initial={buildSession(quiz, paperConfig('exam', null), 1)}
        onSession={(s) => (latest = s)}
      />,
    );
    const radios = within(screen.getByRole('radiogroup', { name: 'Câu 1' })).getAllByRole('radio');
    radios[1]!.focus();
    await user.keyboard('{Enter}');
    expect(latest!.answers.q1).toBe('b');
    await user.keyboard('{Enter}');
    await user.keyboard(' ');
    expect(radios[1]).toHaveAttribute('aria-checked', 'true');
    expect(latest!.answers.q1).toBe('b');
    // Delete trên ô chưa tô: không làm gì.
    await user.keyboard('{ArrowRight}{Delete}');
    expect(latest!.answers.q1).toBe('b');
    await user.keyboard('{ArrowLeft}{Delete}');
    expect(radios[1]).toHaveAttribute('aria-checked', 'false');
    expect(latest!.answers.q1).toBeUndefined();

    // Câu chọn nhiều: Space vẫn bật / tắt, Backspace tắt ô đã bật.
    const c = within(screen.getByRole('group', { name: 'Câu 2 (chọn nhiều)' })).getByRole(
      'button',
      { name: 'C' },
    );
    c.focus();
    await user.keyboard(' ');
    expect(latest!.answers.q2).toEqual(['c']);
    await user.keyboard('{Backspace}');
    expect(latest!.answers.q2).toBeUndefined();
  });

  it('nhãn đầu dòng ngắn, trình đọc màn hình đọc nhãn đầy đủ', () => {
    render(<Harness initial={buildSession(quiz, paperConfig('exam', null), 1)} />);
    const label = row('q3').querySelector('[id]');
    expect(label?.querySelector('[aria-hidden="true"]')?.textContent).toBe('Câu 3a');
    expect(label?.querySelector('.sr-only')?.textContent).toBe('Câu 3a');
    expect(label).toHaveClass('whitespace-nowrap');
  });

  it('câu chọn nhiều: nút bật / tắt aria-pressed, giữ thứ tự phương án', async () => {
    const user = userEvent.setup();
    let latest: Session | null = null;
    render(
      <Harness
        initial={buildSession(quiz, paperConfig('exam', null), 1)}
        onSession={(s) => (latest = s)}
      />,
    );
    const group = screen.getByRole('group', { name: 'Câu 2 (chọn nhiều)' });
    const c = within(group).getByRole('button', { name: 'C' });
    const a = within(group).getByRole('button', { name: 'A' });
    await user.click(c);
    await user.click(a);
    expect(a).toHaveAttribute('aria-pressed', 'true');
    expect(c).toHaveAttribute('aria-pressed', 'true');
    expect(latest!.answers.q2).toEqual(['a', 'c']);
    await user.click(c);
    expect(c).toHaveAttribute('aria-pressed', 'false');
    expect(latest!.answers.q2).toEqual(['a']);
  });

  it('đúng / sai hiện Đ / S; tự luận là ô nhập; nhãn câu theo đề giả', async () => {
    const user = userEvent.setup();
    let latest: Session | null = null;
    render(
      <Harness
        initial={buildSession(quiz, paperConfig('exam', null), 1)}
        onSession={(s) => (latest = s)}
      />,
    );
    const tf = screen.getByRole('radiogroup', { name: 'Câu 3a' });
    const [yes, no] = within(tf).getAllByRole('radio');
    expect(yes).toHaveAccessibleName('Đúng');
    expect(no).toHaveAccessibleName('Sai');
    expect(yes!.querySelector('[aria-hidden="true"]')?.textContent).toBe('Đ');
    await user.click(no!);
    expect(latest!.answers.q3).toBe('b');

    const input = screen.getByRole('textbox', { name: 'Câu 4: câu trả lời' });
    await user.type(input, '0,5');
    expect(latest!.answers.q4).toBe('0,5');
    await user.clear(input);
    expect(latest!.answers.q4).toBeUndefined();
  });

  it('bấm "tr. N" báo trang cần mở', async () => {
    const user = userEvent.setup();
    const onPage = vi.fn<(page: number) => void>();
    render(<Harness initial={buildSession(quiz, paperConfig('exam', null), 1)} onPage={onPage} />);
    await user.click(screen.getByRole('button', { name: 'Câu 1: mở trang 2 của đề' }));
    expect(onPage).toHaveBeenCalledWith(2);
    // Câu không ghi trang: không có nút.
    expect(within(row('q2')).queryByRole('button', { name: /mở trang/ })).toBeNull();
  });

  it('luyện tập: tô là chấm, câu chọn nhiều cần Kiểm tra; câu đã chấm khoá và hiện đáp án', async () => {
    const user = userEvent.setup();
    render(<Harness initial={buildSession(quiz, paperConfig('practice', null), 1)} />);
    await user.click(within(row('q1')).getByRole('radio', { name: 'A' }));
    expect(row('q1')).toHaveAttribute('data-result', 'wrong');
    const correct = within(row('q1')).getByRole('radio', { name: 'B, đáp án đúng' });
    expect(correct).toHaveAttribute('data-correct', 'true');
    // Đã khoá: bấm ô khác không đổi.
    await user.click(correct);
    expect(within(row('q1')).getByRole('radio', { name: 'A' })).toHaveAttribute(
      'aria-checked',
      'true',
    );

    const check = within(row('q2')).getByRole('button', { name: 'Kiểm tra' });
    expect(check).toBeDisabled();
    await user.click(within(row('q2')).getByRole('button', { name: 'A' }));
    await user.click(within(row('q2')).getByRole('button', { name: 'C' }));
    await user.click(check);
    expect(row('q2')).toHaveAttribute('data-result', 'correct');
    const toggle = within(row('q2')).getByRole('button', { name: /Giải thích/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await user.click(toggle);
    expect(screen.getByText('A và C đều đúng.')).toBeInTheDocument();
  });

  it('xem lại: không có chi tiết thì chỉ lựa chọn của mình, có chi tiết thì đúng / sai + đáp án', () => {
    let s = buildSession(quiz, paperConfig('exam', null), 1);
    s = select(s, quiz.questions[0]!, 'a');
    s = answer(s, 'q4', '0.5');
    s = finish(s);
    const { rerender } = render(
      <AnswerSheet quiz={quiz} session={s} questionsById={byId} mode="review" results={null} />,
    );
    expect(document.querySelector('[data-correct]')).toBeNull();
    expect(document.querySelector('[data-result]')).toBeNull();
    expect(screen.queryByText(/Đáp án:/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Giải thích/ })).toBeNull();
    expect(within(row('q1')).getByRole('radio', { name: 'A' })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    expect(screen.getByRole('textbox', { name: 'Câu 4: câu trả lời' })).toHaveAttribute('readonly');

    const summary = summarize(s, quiz);
    rerender(
      <AnswerSheet
        quiz={quiz}
        session={s}
        questionsById={byId}
        mode="review"
        results={summary.results}
      />,
    );
    expect(row('q1')).toHaveAttribute('data-result', 'wrong');
    expect(row('q2')).toHaveAttribute('data-result', 'blank');
    expect(row('q4')).toHaveAttribute('data-result', 'correct');
    expect(within(row('q1')).getByRole('radio', { name: 'B, đáp án đúng' })).toHaveAttribute(
      'data-correct',
      'true',
    );
    expect(within(row('q4')).getByText('Đáp án: 0,5 / 0.5')).toBeInTheDocument();
    // Câu chưa mở đáp án (phiếu thi): không có vòng đáp án dù có kết quả.
    const sheetQ1 = { ...quiz.questions[0]!, answer: null, explanation_md: null };
    rerender(
      <AnswerSheet
        quiz={quiz}
        session={s}
        questionsById={new Map([...byId, ['q1', sheetQ1]])}
        mode="review"
        results={summary.results}
      />,
    );
    expect(within(row('q1')).queryByRole('radio', { name: /đáp án đúng/ })).toBeNull();
    expect(row('q1')).toHaveAttribute('data-result', 'wrong');
  });
});
