import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { QuestionInput } from '../../../api/quizzes';
import { ToastProvider } from '../../../components/ui';
import { QuestionEditor } from './QuestionEditor';
import { makeQuestion, makeQuiz } from './testing';

const m = vi.hoisted(() => ({
  saveQuestion: vi.fn<(q: unknown) => Promise<string>>(),
  deleteQuestions: vi.fn<(ids: string[]) => Promise<number>>(),
}));

vi.mock('../../../api/quizzes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/quizzes')>();
  const { fakeMutation: fake } = await import('./testing');
  return {
    ...actual,
    useQuizMutations: () => ({
      saveQuestion: fake(m.saveQuestion),
      deleteQuestions: fake(m.deleteQuestions),
    }),
  };
});

const onClose = vi.fn<() => void>();
const quiz = makeQuiz();

function renderEditor(question = null as ReturnType<typeof makeQuestion> | null) {
  return render(
    <ToastProvider>
      <QuestionEditor
        itemId="item1"
        sections={quiz.sections}
        question={question}
        defaultSectionId="s1"
        tagSuggestions={[]}
        variant="panel"
        onClose={onClose}
      />
    </ToastProvider>,
  );
}

async function pickType(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(screen.getByRole('combobox', { name: 'Loại câu' }));
  await user.click(screen.getByRole('option', { name: label }));
}

beforeEach(() => {
  vi.clearAllMocks();
  m.saveQuestion.mockResolvedValue('new-id');
  m.deleteQuestions.mockResolvedValue(1);
});

describe('QuestionEditor', () => {
  it('câu một đáp án: chưa chọn đáp án thì báo lỗi, không gửi', async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.type(screen.getByLabelText(/Đề bài/), 'Thủ đô của Việt Nam?');
    await user.type(screen.getByLabelText('Phương án A'), 'Hà Nội');
    await user.type(screen.getByLabelText('Phương án B'), 'Huế');
    // Bỏ hai phương án trống C, D (D thành C sau lần xoá đầu).
    await user.click(screen.getByRole('button', { name: 'Xoá phương án C' }));
    await user.click(screen.getByRole('button', { name: 'Xoá phương án C' }));

    await user.click(screen.getByRole('button', { name: 'Thêm câu' }));
    expect(screen.getByText('Chọn đúng một phương án đúng.')).toBeVisible();
    expect(m.saveQuestion).not.toHaveBeenCalled();

    await user.click(screen.getByRole('radio', { name: 'Phương án A đúng' }));
    await user.click(screen.getByRole('button', { name: 'Thêm câu' }));
    expect(m.saveQuestion).toHaveBeenCalledWith({
      section_id: 's1',
      number: null,
      type: 'single',
      stem_md: 'Thủ đô của Việt Nam?',
      options: [
        { id: 'a', md: 'Hà Nội' },
        { id: 'b', md: 'Huế' },
      ],
      answer: 'a',
      explanation_md: null,
      lock_options: false,
      tags: [],
      difficulty: null,
      source_ref: null,
      flags: [],
    } satisfies QuestionInput);
    expect(onClose).toHaveBeenCalled();
  });

  it('phương án trống bị báo ngay tại ô', async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.type(screen.getByLabelText(/Đề bài/), 'Đề');
    await user.click(screen.getByRole('radio', { name: 'Phương án A đúng' }));
    await user.click(screen.getByRole('button', { name: 'Thêm câu' }));
    expect(screen.getAllByText('Phương án đang trống.')).toHaveLength(4);
    expect(m.saveQuestion).not.toHaveBeenCalled();
  });

  it('câu nhiều đáp án cần ít nhất một đáp án đúng', async () => {
    const user = userEvent.setup();
    renderEditor(makeQuestion('q1', { number: 3 }));
    await pickType(user, 'Nhiều đáp án');
    // Đáp án cũ (A) được giữ khi đổi loại: bỏ tích để kiểm lỗi.
    const a = screen.getByRole('checkbox', { name: 'Phương án A đúng' });
    expect(a).toBeChecked();
    await user.click(a);
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(screen.getByText('Tích ít nhất một phương án đúng.')).toBeVisible();
    expect(m.saveQuestion).not.toHaveBeenCalled();

    await user.click(screen.getByRole('checkbox', { name: 'Phương án B đúng' }));
    await user.click(screen.getByRole('checkbox', { name: 'Phương án A đúng' }));
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(m.saveQuestion).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'q1', number: 3, type: 'multiple', answer: ['a', 'b'] }),
    );
  });

  it('Đúng/Sai: phương án cố định, chọn Sai', async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.type(screen.getByLabelText(/Đề bài/), 'Trái đất phẳng.');
    await pickType(user, 'Đúng / Sai');
    expect(screen.queryByLabelText('Phương án A')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Thêm câu' }));
    expect(screen.getByText('Chọn Đúng hoặc Sai.')).toBeVisible();

    await user.click(screen.getByRole('radio', { name: 'Sai' }));
    await user.click(screen.getByRole('button', { name: 'Thêm câu' }));
    expect(m.saveQuestion).toHaveBeenCalledWith(
      expect.objectContaining({
        type: 'true_false',
        options: [
          { id: 'a', md: 'Đúng' },
          { id: 'b', md: 'Sai' },
        ],
        answer: 'b',
      }),
    );
  });

  it('điền ngắn: danh sách đáp án chấp nhận', async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.type(screen.getByLabelText(/Đề bài/), 'Thủ đô?');
    await pickType(user, 'Điền ngắn');
    await user.click(screen.getByRole('button', { name: 'Thêm câu' }));
    expect(screen.getByText('Nhập ít nhất một đáp án chấp nhận.')).toBeVisible();

    await user.type(screen.getByLabelText('Đáp án chấp nhận 1'), 'Hà Nội');
    await user.click(screen.getByRole('button', { name: 'Thêm đáp án' }));
    await user.type(screen.getByLabelText('Đáp án chấp nhận 2'), 'Ha Noi');
    await user.click(screen.getByRole('button', { name: 'Thêm câu' }));
    expect(m.saveQuestion).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'short_text', options: [], answer: ['Hà Nội', 'Ha Noi'] }),
    );
  });

  it('điền ngắn: đáp án chuẩn hoá ra rỗng (chỉ dấu) không gửi lên server', async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.type(screen.getByLabelText(/Đề bài/), 'Thủ đô?');
    await pickType(user, 'Điền ngắn');
    fireEvent.change(screen.getByLabelText('Đáp án chấp nhận 1'), {
      target: { value: '\u0301\u0323' },
    });
    await user.click(screen.getByRole('button', { name: 'Thêm câu' }));
    expect(
      screen.getByText(
        'Đáp án chỉ có dấu hoặc khoảng trắng đặc biệt, bỏ đi thì rỗng: không ai gõ khớp được.',
      ),
    ).toBeVisible();
    expect(screen.getByLabelText('Đáp án chấp nhận 1')).toHaveAttribute('aria-invalid', 'true');
    expect(m.saveQuestion).not.toHaveBeenCalled();

    await user.clear(screen.getByLabelText('Đáp án chấp nhận 1'));
    await user.type(screen.getByLabelText('Đáp án chấp nhận 1'), 'Hà Nội');
    await user.click(screen.getByRole('button', { name: 'Thêm câu' }));
    expect(m.saveQuestion).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'short_text', answer: ['Hà Nội'] }),
    );
  });

  it('trùng số câu: báo ngay ở ô Số câu', async () => {
    const { ApiError } = await import('../../../api/errors');
    m.saveQuestion.mockRejectedValueOnce(new ApiError('number_conflict'));
    const user = userEvent.setup();
    renderEditor(makeQuestion('q1', { number: 3 }));
    const num = screen.getByLabelText(/Số câu/);
    await user.clear(num);
    await user.type(num, '5');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(await screen.findByText(/Phần này đã có câu 5/)).toBeVisible();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('xoá câu qua hộp xác nhận', async () => {
    const user = userEvent.setup();
    renderEditor(makeQuestion('q9', { number: 9 }));
    await user.click(screen.getByRole('button', { name: 'Xoá câu' }));
    const dialog = screen.getByRole('dialog', { name: 'Xoá câu 9?' });
    await user.click(
      Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent === 'Xoá câu')!,
    );
    expect(m.deleteQuestions).toHaveBeenCalledWith(['q9']);
  });

  it('thẻ đang gõ chưa nhấn Enter vẫn được lưu khi bấm Lưu', async () => {
    const user = userEvent.setup();
    renderEditor(makeQuestion('q1', { number: 3, tags: ['cũ'] }));
    await user.type(screen.getByRole('textbox', { name: 'Thẻ' }), 'chương 2');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(m.saveQuestion).toHaveBeenCalledWith(
      expect.objectContaining({ id: 'q1', tags: ['cũ', 'chương 2'] }),
    );
  });
});
