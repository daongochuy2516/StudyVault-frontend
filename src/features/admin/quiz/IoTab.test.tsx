import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../../components/ui';
import type { ImportMode, ImportPayload, ImportResult } from '../../quiz/types';
import { issueLocation } from './issueText';
import { IoTab } from './IoTab';
import { makeQuestion, makeQuiz } from './testing';

const m = vi.hoisted(() => ({
  importQuiz: vi.fn<(v: { payload: ImportPayload; mode: ImportMode }) => Promise<ImportResult>>(),
  exportQuiz: vi.fn<() => Promise<Record<string, unknown>>>(),
}));

vi.mock('../../../api/quizzes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/quizzes')>();
  const { fakeMutation: fake } = await import('./testing');
  return {
    ...actual,
    useQuizMutations: () => ({
      importQuiz: fake(m.importQuiz),
      exportQuiz: fake(m.exportQuiz),
    }),
  };
});

// Mục Lịch sử nhập (W5, P6-07) có test riêng (ImportHistoryPanel.test.tsx).
vi.mock('../../../api/imports', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/imports')>();
  const { fakeMutation: fake } = await import('./testing');
  return {
    ...actual,
    useImportRuns: () => ({ data: [], isPending: false, isError: false }),
    useUndoImportRun: () => fake(() => Promise.resolve({ restored: 0, deleted: 0, reinserted: 0 })),
  };
});

const quiz = makeQuiz([
  makeQuestion('q1', { number: 1 }),
  makeQuestion('q2', { number: 2 }),
  makeQuestion('q3', { number: 1, section_id: 's2' }),
]);

const svqf = {
  format: 'studyvault.quiz',
  version: 1,
  sections: [
    {
      key: 'p1',
      title: 'Phần một',
      questions: [
        { n: 1, stem: 'Câu có tiền tố', options: ['A. Một', 'B. Hai', 'C. Ba'], answer: 'A' },
        {
          n: 2,
          stem: 'Câu nên khoá',
          options: ['Một', 'Hai', 'Tất cả đều đúng'],
          answer: 'C',
          confidence: 'low',
          note: 'Không chắc đáp án',
        },
      ],
    },
  ],
};

function renderTab() {
  return render(
    <ToastProvider>
      <IoTab quiz={quiz} slug="triet-hoc" />
    </ToastProvider>,
  );
}

async function upload(user: ReturnType<typeof userEvent.setup>, content: string, name: string) {
  const input = screen.getByLabelText('Chọn file', { selector: 'input' });
  await user.upload(input, new File([content], name, { type: 'application/json' }));
}

beforeEach(() => {
  vi.clearAllMocks();
  m.importQuiz.mockResolvedValue({ inserted: 0, updated: 2, deleted: 0, sections_created: 0 });
});

describe('IoTab', () => {
  it('nhập SVQF: hiện tóm tắt, cảnh báo, sửa tự động rồi nhập theo cách đã chọn', async () => {
    const user = userEvent.setup();
    renderTab();
    await upload(user, JSON.stringify(svqf), 'de.svqf.json');

    expect(await screen.findByText('1 phần, 2 câu hỏi')).toBeVisible();
    expect(screen.getByText('Đã có trong quiz')).toBeVisible();
    expect(screen.getByText(/cảnh báo/)).toBeVisible();
    expect(screen.getByText('Phương án còn tiền tố')).toBeInTheDocument();
    expect(screen.getByText('Không chắc đáp án')).toBeInTheDocument();

    // Sửa tự động: hai nút biến mất khi hết cảnh báo tương ứng.
    await user.click(screen.getByRole('button', { name: /Bỏ tiền tố/ }));
    expect(screen.queryByRole('button', { name: /Bỏ tiền tố/ })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /Khoá thứ tự phương án/ }));
    expect(screen.queryByRole('button', { name: /Khoá thứ tự phương án/ })).not.toBeInTheDocument();

    await user.click(screen.getByRole('radio', { name: 'Thay các phần có trong file' }));
    await user.click(screen.getByRole('button', { name: 'Nhập 2 câu' }));
    const dialog = screen.getByRole('dialog', { name: 'Thay các phần có trong file?' });
    expect(within(dialog).getByText(/hiện có 2 câu/)).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Nhập và thay' }));

    expect(m.importQuiz).toHaveBeenCalledTimes(1);
    const { payload, mode } = m.importQuiz.mock.calls[0]![0];
    expect(mode).toBe('replace_section');
    const [q1, q2] = payload.sections[0]!.questions;
    expect(q1!.options.map((o) => o.md)).toEqual(['Một', 'Hai', 'Ba']);
    expect(q2!.lock_options).toBe(true);
    expect(q2!.flags).toEqual(['ai_unsure']);
    expect(await screen.findByText(/sửa 2 câu/)).toBeVisible();
  });

  it('thay cả quiz phải gõ lại slug', async () => {
    const user = userEvent.setup();
    renderTab();
    await upload(user, JSON.stringify(svqf), 'de.json');
    await screen.findByText('1 phần, 2 câu hỏi');
    await user.click(screen.getByRole('radio', { name: 'Thay cả quiz' }));
    await user.click(screen.getByRole('button', { name: 'Nhập 2 câu' }));
    const dialog = screen.getByRole('dialog', { name: 'Thay cả quiz?' });
    const confirm = within(dialog).getByRole('button', { name: 'Nhập và thay' });
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByRole('textbox'), 'triet-hoc');
    await user.click(confirm);
    expect(m.importQuiz).toHaveBeenCalledWith(expect.objectContaining({ mode: 'replace_all' }));
  });

  it('thêm vào: nhập luôn, không hỏi lại', async () => {
    const user = userEvent.setup();
    renderTab();
    await upload(user, JSON.stringify(svqf), 'de.json');
    await user.click(await screen.findByRole('button', { name: 'Nhập 2 câu' }));
    expect(m.importQuiz).toHaveBeenCalledWith(expect.objectContaining({ mode: 'append' }));
  });

  it('file lỗi: liệt kê lỗi có vị trí, không cho nhập', async () => {
    const user = userEvent.setup();
    renderTab();
    const broken = structuredClone(svqf);
    broken.sections[0]!.questions[1]!.answer = 'E';
    await upload(user, JSON.stringify(broken), 'loi.json');
    expect(await screen.findByText(/lỗi phải sửa/)).toBeVisible();
    expect(screen.getByText('Phần 1 · Câu 2 · Đáp án')).toBeVisible();
    expect(screen.queryByRole('button', { name: /^Nhập / })).not.toBeInTheDocument();
  });

  it('data.js cũ được nhận ra', async () => {
    const user = userEvent.setup();
    renderTab();
    const js = `window.QUIZ_DATA = { banks: [{ id: 'p1', name: 'Phần 1', qs: [{ q: 'Hỏi?', o: ['X', 'Y'], a: 0 }] }] };`;
    await upload(user, js, 'data.js');
    expect(await screen.findByText('data.js cũ')).toBeVisible();
    expect(screen.getByText('1 phần, 1 câu hỏi')).toBeVisible();
  });
});

describe('issueLocation', () => {
  it('đường dẫn → vị trí đọc được', () => {
    expect(issueLocation({ path: 'sections[0].questions[12].answer', batch: null })).toBe(
      'Phần 1 · Câu 13 · Đáp án',
    );
    expect(issueLocation({ path: 'sections[1].questions[0].options[2]', batch: 1 })).toBe(
      'Lô 2 · Phần 2 · Câu 1 · Phương án C',
    );
    expect(issueLocation({ path: '', batch: null })).toBe('');
  });
});
