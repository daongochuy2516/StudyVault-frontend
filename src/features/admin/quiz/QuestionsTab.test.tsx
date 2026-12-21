import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../../components/ui';
import { QuestionsTab } from './QuestionsTab';
import { makeQuestion, makeQuiz } from './testing';

const m = vi.hoisted(() => ({
  deleteQuestions: vi.fn<(ids: string[]) => Promise<number>>(),
  moveQuestions: vi.fn<(v: { ids: string[]; sectionId: string }) => Promise<number>>(),
  setTags: vi.fn<(v: unknown) => Promise<number>>(),
  clearFlags: vi.fn<(ids: string[]) => Promise<number>>(),
  other: vi.fn<(v: unknown) => Promise<unknown>>(),
}));

vi.mock('../../../api/quizzes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/quizzes')>();
  const { fakeMutation: fake } = await import('./testing');
  return {
    ...actual,
    useQuizMutations: () => ({
      deleteQuestions: fake(m.deleteQuestions),
      moveQuestions: fake(m.moveQuestions),
      setTags: fake(m.setTags),
      clearFlags: fake(m.clearFlags),
      saveQuestion: fake(m.other),
      saveSection: fake(m.other),
      deleteSection: fake(m.other),
      reorderSections: fake(m.other),
    }),
  };
});

const quiz = makeQuiz([
  makeQuestion('q1', { number: 1, stem_md: 'Câu **một**', tags: ['chương 1'] }),
  makeQuestion('q2', { number: 2, flags: ['ai_unsure'] }),
  makeQuestion('q3', { number: 3, type: 'true_false', tags: ['chương 2'] }),
  makeQuestion('q4', { number: 1, section_id: 's2', stem_md: 'Ở phần hai' }),
]);

function renderTab(url = '/admin/spaces/sp1/quiz/item1') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ToastProvider>
        <QuestionsTab quiz={quiz} />
      </ToastProvider>
    </MemoryRouter>,
  );
}

const editorHeading = (n: number) => screen.queryByRole('heading', { name: `Sửa câu ${n}` });

const rows = () =>
  within(screen.getByRole('list', { name: 'Danh sách câu hỏi' })).getAllByRole('listitem');

beforeEach(() => {
  vi.clearAllMocks();
  m.deleteQuestions.mockImplementation((ids) => Promise.resolve(ids.length));
  m.moveQuestions.mockImplementation((v) => Promise.resolve(v.ids.length));
});

describe('QuestionsTab', () => {
  it('mặc định hiện câu của phần đầu, đề xem trước dạng chữ thô', () => {
    renderTab();
    expect(rows()).toHaveLength(3);
    expect(screen.getByText('Câu một')).toBeVisible();
    expect(screen.queryByText('Ở phần hai')).not.toBeInTheDocument();
    expect(screen.getByText('AI chưa chắc')).toBeVisible();
  });

  it('chọn phần khác qua cột trái', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole('button', { name: /Phần hai/ }));
    expect(rows()).toHaveLength(1);
    expect(screen.getByText('Ở phần hai')).toBeVisible();
  });

  it('lọc câu có cờ và tìm không dấu', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole('switch', { name: /Chỉ câu có cờ/ }));
    expect(rows()).toHaveLength(1);
    await user.click(screen.getByRole('switch', { name: /Chỉ câu có cờ/ }));
    await user.type(screen.getByLabelText('Tìm câu'), 'cau mot');
    expect(rows()).toHaveLength(1);
  });

  it('xoá hàng loạt gửi đúng các id đã chọn', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole('checkbox', { name: 'Chọn câu 1' }));
    await user.click(screen.getByRole('checkbox', { name: 'Chọn câu 3' }));
    const bar = screen.getByRole('region', { name: 'Thao tác với các câu đã chọn' });
    expect(within(bar).getByText('Đã chọn 2 câu')).toBeVisible();
    await user.click(within(bar).getByRole('button', { name: 'Xoá' }));

    const dialog = screen.getByRole('dialog', { name: 'Xoá 2 câu?' });
    await user.click(within(dialog).getByRole('button', { name: 'Xoá 2 câu' }));
    expect(m.deleteQuestions).toHaveBeenCalledWith(['q1', 'q3']);
    expect(await screen.findByText('Đã xoá 2 câu.')).toBeVisible();
  });

  it('chọn tất cả rồi chuyển sang phần khác', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole('checkbox', { name: /Chọn cả 3 câu/ }));
    const bar = screen.getByRole('region', { name: 'Thao tác với các câu đã chọn' });
    await user.click(within(bar).getByRole('button', { name: 'Chuyển phần' }));
    const dialog = screen.getByRole('dialog');
    await user.click(within(dialog).getByRole('combobox', { name: 'Phần đích' }));
    await user.click(screen.getByRole('option', { name: 'Phần hai' }));
    await user.click(within(dialog).getByRole('button', { name: 'Chuyển phần' }));
    expect(m.moveQuestions).toHaveBeenCalledWith({ ids: ['q1', 'q2', 'q3'], sectionId: 's2' });
  });

  it('bấm câu mở trình soạn (cột phải trên màn rộng)', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole('button', { name: /Câu 2/ }));
    expect(screen.getByRole('heading', { name: 'Sửa câu 2' })).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Đóng trình soạn' }));
    expect(screen.queryByRole('heading', { name: 'Sửa câu 2' })).not.toBeInTheDocument();
  });

  it('mở thẳng câu từ URL', () => {
    renderTab('/x?section=s2&question=q4');
    expect(screen.getByRole('heading', { name: 'Sửa câu 1' })).toBeVisible();
  });

  it('lọc theo thẻ trên URL', async () => {
    const user = userEvent.setup();
    renderTab('/x?tag=chương 2');
    expect(rows()).toHaveLength(1);
    expect(screen.getByRole('button', { name: /Câu 3/ })).toBeVisible();
    await user.click(screen.getByRole('combobox', { name: 'Thẻ' }));
    await user.click(screen.getByRole('option', { name: 'Mọi thẻ' }));
    expect(rows()).toHaveLength(3);
  });

  it('đang sửa dở mà bấm câu khác thì hỏi trước khi bỏ thay đổi', async () => {
    const user = userEvent.setup();
    renderTab('/x?question=q1');
    expect(editorHeading(1)).toBeVisible();
    await user.type(screen.getByLabelText(/Đề bài/), ' thêm');

    await user.click(screen.getByRole('button', { name: /Câu 2/ }));
    const dialog = screen.getByRole('dialog', { name: 'Bỏ thay đổi?' });
    expect(editorHeading(1)).toBeVisible();
    expect(editorHeading(2)).not.toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Bỏ thay đổi' }));
    expect(editorHeading(2)).toBeVisible();
    expect(editorHeading(1)).not.toBeInTheDocument();
  });

  it('chưa sửa gì thì bấm câu khác chuyển ngay', async () => {
    const user = userEvent.setup();
    renderTab('/x?question=q1');
    await user.click(screen.getByRole('button', { name: /Câu 2/ }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(editorHeading(2)).toBeVisible();
  });
});
