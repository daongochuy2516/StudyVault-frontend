import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { PromptOverride } from '../../../ai';
import type {
  ImportQuizRunResult,
  ImportQuizRunVars,
  UndoImportVars,
  UndoResult,
} from '../../../api/imports';
import { ApiError } from '../../../api/errors';
import { ToastProvider } from '../../../components/ui';
import { makeQuestion, makeQuiz } from '../quiz/testing';
import ImportWizardPage from './ImportWizardPage';

const m = vi.hoisted(() => ({
  assets: [] as unknown[],
  upload: vi.fn<(v: { itemId?: string | null; file: Blob; name?: string }) => Promise<unknown>>(),
  importQuiz: vi.fn<(v: ImportQuizRunVars) => Promise<ImportQuizRunResult>>(),
  createItem: vi.fn<(v: { title: string; slug: string }) => Promise<string>>(),
  undo: vi.fn<(v: UndoImportVars) => Promise<UndoResult>>(),
  overrides: [] as PromptOverride[],
}));

const item = {
  id: 'item1',
  space_id: 'sp1',
  type: 'quiz',
  slug: 'trac-nghiem',
  title: 'Trắc nghiệm',
  quizzes: { question_count: 1 },
};
const quiz = makeQuiz([makeQuestion('old1', { number: 1, stem_md: 'Câu đã có trong quiz' })]);

vi.mock('../../../api/items', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/items')>();
  return {
    ...actual,
    useItem: (id: string) => ({ data: id === 'item1' ? item : undefined, isPending: false }),
    useSpaceItems: () => ({ data: [item], isPending: false, isError: false }),
  };
});

vi.mock('../../../api/spaces', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/spaces')>();
  return {
    ...actual,
    useAdminSpaces: () => ({
      data: [{ id: 'sp1', slug: 'triet-hoc', title: 'Triết học' }],
      isPending: false,
    }),
  };
});

// Wizard đọc asset của không gian đích (bài học: tải ngay; quiz, batch E: chọn tệp, tải khi lưu).
vi.mock('../../../api/assets', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/assets')>();
  const { fakeMutation: fake } = await import('../quiz/testing');
  return {
    ...actual,
    useSpaceAssets: () => ({
      data: m.assets,
      isPending: false,
      refetch: () => Promise.resolve({ data: m.assets }),
    }),
    useAssetMutations: () => ({ upload: fake(m.upload) }),
    useAssetUrls: () => ({ resolve: () => undefined, pending: false }),
  };
});

vi.mock('../../../api/quizItems', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/quizItems')>();
  const { fakeMutation: fake } = await import('../quiz/testing');
  return { ...actual, useCreateQuizItem: () => fake(m.createItem) };
});

vi.mock('../../../api/quizzes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/quizzes')>();
  const { fakeMutation: fake } = await import('../quiz/testing');
  const noop = fake(() => Promise.resolve());
  return {
    ...actual,
    useQuiz: (id: string | undefined) => ({
      data: id === 'item1' ? quiz : undefined,
      isPending: id !== 'item1',
    }),
    // Trình soạn câu gọi hook này; wizard truyền onSave / onDelete nên không dùng tới.
    useQuizMutations: () => ({ saveQuestion: noop, deleteQuestions: noop }),
  };
});

// Wizard lưu qua useImportQuizRun (trả run_id, P6-07) và đọc bản mẫu admin sửa (P6-08).
vi.mock('../../../api/imports', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/imports')>();
  const { fakeMutation: fake } = await import('../quiz/testing');
  return {
    ...actual,
    useImportQuizRun: () => fake(m.importQuiz),
    useUndoImportRun: () => fake(m.undo),
  };
});

vi.mock('../../../api/prompts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/prompts')>();
  return {
    ...actual,
    usePromptOverrides: () => ({ data: m.overrides, isPending: false, fetchStatus: 'idle' }),
  };
});

const FENCE = '```';
const svqf = (questions: unknown[]) =>
  `Đây là kết quả:\n${FENCE}json\n${JSON.stringify({
    format: 'studyvault.quiz',
    version: 1,
    title: 'Đề mới',
    sections: [{ key: 'p1', title: 'Phần một', questions }],
  })}\n${FENCE}\nHẾT`;

const valid = svqf([
  { n: 2, stem: 'Thủ đô của Việt Nam?', options: ['Hà Nội', 'Huế'], answer: 'A' },
  { n: 3, stem: '1 + 1 = ?', options: ['1', '2', '3'], answer: 'B' },
]);

function Where() {
  const loc = useLocation();
  return <output data-testid="where">{`${loc.pathname}${loc.search}`}</output>;
}

function renderAt(url: string) {
  // Trình làm quiz ở bước Xem trước có thể đọc dữ liệu qua React Query (không gọi mạng ở đây).
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route path="/admin/import" element={<ImportWizardPage />} />
            <Route path="/admin/spaces/:spaceId/quiz/:itemId" element={<p>Trang soạn quiz</p>} />
          </Routes>
          <Where />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

async function pasteBatch(user: ReturnType<typeof userEvent.setup>, text: string) {
  await user.click(screen.getByLabelText('Kết quả của Claude'));
  await user.paste(text);
  await user.click(screen.getByRole('button', { name: 'Thêm lô' }));
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  m.importQuiz.mockResolvedValue({
    inserted: 2,
    updated: 0,
    deleted: 0,
    sections_created: 0,
    run_id: 'run1',
  });
  m.undo.mockResolvedValue({ restored: 0, deleted: 2, reinserted: 0 });
  m.overrides = [];
  m.createItem.mockResolvedValue('newitem');
  m.assets = [];
  m.upload.mockImplementation((v) => Promise.resolve({ name: v.name }));
});

describe('ImportWizardPage', () => {
  it('dán một lô hợp lệ → bảng kiểm tra → xem trước → lưu gọi import_quiz, "Đã lưu" rồi mở trang soạn', async () => {
    const user = userEvent.setup();
    renderAt('/admin/import?item=item1&step=paste');

    expect(screen.getByRole('heading', { name: 'Bước 4. Dán kết quả' })).toBeVisible();
    await pasteBatch(user, valid);
    const batches = screen.getByRole('heading', { name: 'Các lô đã dán (1)' }).closest('section')!;
    expect(within(batches).getByText('2 câu mới')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
    expect(screen.getByText('2 câu ổn · 0 câu có cảnh báo · 0 chỗ lỗi')).toBeVisible();
    expect(screen.getByTestId('where')).toHaveTextContent('step=check');
    // So với quiz đích: phần p1 đã có 1 câu.
    expect(screen.getByText('2 câu dán vào · đang có 1 câu')).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Tiếp: Xem trước' }));
    expect(await screen.findByRole('button', { name: /Bắt đầu/ })).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Tiếp: Lưu' }));
    expect(screen.getByText('Sẽ lưu 2 câu trong 1 phần.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Lưu 2 câu' }));

    expect(m.importQuiz).toHaveBeenCalledTimes(1);
    const vars = m.importQuiz.mock.calls[0]![0];
    expect(vars).toMatchObject({ itemId: 'item1', mode: 'append', source: { via: 'ai-paste' } });
    expect(vars.payload.sections[0]?.questions.map((q) => q.stem_md)).toEqual([
      'Thủ đô của Việt Nam?',
      '1 + 1 = ?',
    ]);
    expect(vars.source).not.toHaveProperty('override');
    expect(vars.source).not.toHaveProperty('saveMode');
    // Lưu xong: ở lại bước Lưu với "Đã lưu · Hoàn tác"; bản nháp đã bỏ.
    expect(await screen.findByRole('heading', { name: 'Đã lưu' })).toBeVisible();
    expect(
      screen.getByText('Thêm 2, sửa 0, xoá 0 câu.', { selector: '[role="status"]' }),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Hoàn tác' })).toBeVisible();
    expect(localStorage.getItem('sv:import:v1:item:item1')).toBeNull();
    await user.click(screen.getByRole('link', { name: /Mở trang soạn quiz/ }));
    expect(await screen.findByText('Trang soạn quiz')).toBeVisible();
    expect(screen.getByTestId('where')).toHaveTextContent('/admin/spaces/sp1/quiz/item1');
  });

  it('"Hoàn tác" ngay sau khi lưu gọi undo_import_run với run_id vừa trả', async () => {
    const user = userEvent.setup();
    renderAt('/admin/import?item=item1&step=paste');
    await pasteBatch(user, valid);
    await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
    await user.click(screen.getByRole('button', { name: 'Tiếp: Xem trước' }));
    await user.click(await screen.findByRole('button', { name: 'Tiếp: Lưu' }));
    await user.click(screen.getByRole('button', { name: 'Lưu 2 câu' }));
    await user.click(await screen.findByRole('button', { name: 'Hoàn tác' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Hoàn tác' }));
    expect(m.undo).toHaveBeenCalledWith({
      runId: 'run1',
      itemId: 'item1',
      kind: 'quiz',
      force: false,
    });
    expect(await screen.findByText('Đã hoàn tác lần lưu này.')).toBeVisible();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.queryByRole('button', { name: 'Hoàn tác' })).toBeNull();
  });

  it('lưu xong: ẩn thanh bước và Quay lại (không lưu trùng cùng lô); hỏi hoàn tác ghi số câu đã thêm', async () => {
    const user = userEvent.setup();
    renderAt('/admin/import?item=item1&step=paste');
    await pasteBatch(user, valid);
    await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
    await user.click(screen.getByRole('button', { name: 'Tiếp: Xem trước' }));
    await user.click(await screen.findByRole('button', { name: 'Tiếp: Lưu' }));
    await user.click(screen.getByRole('button', { name: 'Lưu 2 câu' }));
    expect(await screen.findByRole('heading', { name: 'Đã lưu' })).toBeVisible();
    // Review W5 #4: trước đây Quay lại → Tiếp dựng lại form Lưu, một cú bấm là nhập lại cả lô.
    expect(screen.queryByRole('navigation', { name: 'Các bước nhập' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Quay lại' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Lưu/ })).toBeNull();
    expect(screen.getByRole('heading', { name: 'Bước 7. Lưu' })).toBeVisible();
    // Review W5 #5: câu xác nhận có số câu, không còn "{inserted}" thô.
    await user.click(screen.getByRole('button', { name: 'Hoàn tác' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Câu lần nhập đã thêm \(2\) bị xoá/)).toBeVisible();
    expect(dialog.textContent).not.toContain('{inserted}');
    await user.click(within(dialog).getByRole('button', { name: 'Huỷ' }));
    expect(m.importQuiz).toHaveBeenCalledTimes(1);
  });

  it('"Nhập lô khác" bỏ bản nháp, về bước Chọn mẫu; sau hoàn tác "Sửa lại rồi lưu" mở lại form Lưu', async () => {
    const user = userEvent.setup();
    renderAt('/admin/import?item=item1&step=paste');
    await pasteBatch(user, valid);
    await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
    await user.click(screen.getByRole('button', { name: 'Tiếp: Xem trước' }));
    await user.click(await screen.findByRole('button', { name: 'Tiếp: Lưu' }));
    await user.click(screen.getByRole('button', { name: 'Lưu 2 câu' }));
    expect(await screen.findByRole('heading', { name: 'Đã lưu' })).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Sửa lại rồi lưu' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Hoàn tác' }));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', { name: 'Hoàn tác' }),
    );
    expect(await screen.findByText('Đã hoàn tác lần lưu này.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Sửa lại rồi lưu' }));
    expect(screen.getByRole('button', { name: 'Lưu 2 câu' })).toBeVisible();
    expect(screen.getByRole('navigation', { name: 'Các bước nhập' })).toBeVisible();
    expect(screen.getByTestId('where')).toHaveTextContent('step=save');

    await user.click(screen.getByRole('button', { name: 'Lưu 2 câu' }));
    expect(await screen.findByRole('heading', { name: 'Đã lưu' })).toBeVisible();
    expect(m.importQuiz).toHaveBeenCalledTimes(2);
    await user.click(screen.getByRole('button', { name: 'Nhập lô khác' }));
    expect(screen.getByRole('heading', { name: 'Bước 1. Chọn mẫu' })).toBeVisible();
    expect(screen.getByRole('navigation', { name: 'Các bước nhập' })).toBeVisible();
    expect(screen.queryByRole('heading', { name: 'Đã lưu' })).toBeNull();
    expect(localStorage.getItem('sv:import:v1:item:item1')).toBeNull();
  });

  it('server cũ không trả run_id: không có nút Hoàn tác, chỉ đường tới Lịch sử nhập', async () => {
    m.importQuiz.mockResolvedValue({ inserted: 2, updated: 0, deleted: 0, sections_created: 0 });
    const user = userEvent.setup();
    renderAt('/admin/import?item=item1&step=paste');
    await pasteBatch(user, valid);
    await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
    await user.click(screen.getByRole('button', { name: 'Tiếp: Xem trước' }));
    await user.click(await screen.findByRole('button', { name: 'Tiếp: Lưu' }));
    await user.click(screen.getByRole('button', { name: 'Lưu 2 câu' }));
    expect(await screen.findByRole('heading', { name: 'Đã lưu' })).toBeVisible();
    expect(screen.getByText(/xem mục Lịch sử nhập/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Hoàn tác' })).toBeNull();
  });

  it('bản nháp còn sau khi tải lại trang; URL bước chưa vào được thì lùi về bước hợp lệ', async () => {
    const user = userEvent.setup();
    const first = renderAt('/admin/import?item=item1&step=paste');
    await pasteBatch(user, valid);
    first.unmount();

    renderAt('/admin/import?item=item1&step=save');
    // Có lô hợp lệ, không lỗi → vào thẳng bước Lưu được.
    expect(screen.getByRole('heading', { name: 'Bước 7. Lưu' })).toBeVisible();
    expect(screen.getByText('Sẽ lưu 2 câu trong 1 phần.')).toBeVisible();
  });

  it('chọn mẫu → tuỳ chọn → prompt có số câu đã nhập', async () => {
    const user = userEvent.setup();
    renderAt('/admin/import?space=sp1');
    await user.click(screen.getByRole('button', { name: /Soạn câu hỏi mới/ }));
    await user.click(screen.getByRole('button', { name: 'Tiếp: Tuỳ chọn' }));
    const count = screen.getByLabelText('Số câu');
    await user.clear(count);
    await user.type(count, '25');
    await user.click(screen.getByRole('button', { name: 'Tiếp: Copy prompt' }));
    const prompt = screen.getByLabelText<HTMLTextAreaElement>('Prompt (chỉ đọc)');
    expect(prompt.value).toContain('Soạn 25 câu hỏi');
    expect(screen.getByRole('link', { name: /Mở Claude/ })).toHaveAttribute(
      'href',
      'https://claude.ai/new',
    );
    expect(screen.getByRole('button', { name: 'Tải Claude Skill (.zip)' })).toBeVisible();
  });

  it('mẫu admin đã sửa: prompt dùng bản sửa; lưu ghi source.override', async () => {
    m.overrides = [
      {
        templateId: 'quiz-generate',
        body: 'BẢN SỬA: soạn {{count}} câu.\n{{SPEC_SVQF}}',
        basedOnVersion: 4,
      },
    ];
    const user = userEvent.setup();
    renderAt('/admin/import?space=sp1');
    await user.click(screen.getByRole('button', { name: /Soạn câu hỏi mới/ }));
    await user.click(screen.getByRole('button', { name: 'Tiếp: Tuỳ chọn' }));
    const count = screen.getByLabelText('Số câu');
    await user.clear(count);
    await user.type(count, '25');
    await user.click(screen.getByRole('button', { name: 'Tiếp: Copy prompt' }));
    const prompt = screen.getByLabelText<HTMLTextAreaElement>('Prompt (chỉ đọc)');
    expect(prompt.value).toContain('BẢN SỬA: soạn 25 câu.');
    expect(prompt.value).not.toContain('Soạn 25 câu hỏi');
  });

  it('bản sửa sai chỗ trống bị bỏ qua: prompt dùng mẫu trong code', async () => {
    m.overrides = [
      { templateId: 'quiz-generate', body: 'Thiếu đặc tả {{count}}', basedOnVersion: 4 },
    ];
    const user = userEvent.setup();
    renderAt('/admin/import?space=sp1');
    await user.click(screen.getByRole('button', { name: /Soạn câu hỏi mới/ }));
    await user.click(screen.getByRole('button', { name: 'Tiếp: Tuỳ chọn' }));
    await user.click(screen.getByRole('button', { name: 'Tiếp: Copy prompt' }));
    const prompt = screen.getByLabelText<HTMLTextAreaElement>('Prompt (chỉ đọc)');
    expect(prompt.value).not.toContain('Thiếu đặc tả');
  });

  it('câu lỗi chặn bước Lưu; sửa tại chỗ trong trình soạn thì hết lỗi', async () => {
    const user = userEvent.setup();
    renderAt('/admin/import?item=item1&step=paste');
    await pasteBatch(
      user,
      svqf([
        { n: 1, stem: 'Câu tốt', options: ['A1', 'B1'], answer: 'A' },
        { n: 2, stem: 'Câu sai đáp án', options: ['Một', 'Hai', 'Ba'], answer: 'E' },
      ]),
    );
    await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
    expect(screen.getByText('1 câu ổn · 0 câu có cảnh báo · 1 chỗ lỗi')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Tiếp: Xem trước' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Tiếp: Xem trước' })).toHaveAccessibleDescription(
      'Còn lỗi phải sửa ở bước Kiểm tra.',
    );

    await user.click(screen.getByRole('button', { name: /Sửa Phần p1 · Câu 2/ }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('radio', { name: 'Phương án B đúng' }));
    await user.click(within(dialog).getByRole('button', { name: 'Lưu thay đổi' }));

    expect(await screen.findByText('2 câu ổn · 0 câu có cảnh báo · 0 chỗ lỗi')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Tiếp: Xem trước' })).toBeEnabled();
  });

  it('dán kết quả prompt sửa lỗi thay câu cùng key + n', async () => {
    const user = userEvent.setup();
    renderAt('/admin/import?item=item1&step=paste');
    await pasteBatch(user, valid);
    await pasteBatch(
      user,
      svqf([{ n: 3, stem: '1 + 2 = ?', options: ['1', '2', '3'], answer: 'C' }]),
    );
    expect(screen.getByText('thay 1 câu')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
    expect(screen.getByText('1 + 2 = ?')).toBeVisible();
    expect(screen.queryByText('1 + 1 = ?')).not.toBeInTheDocument();
  });

  it('câu lỗi được thay bằng kết quả prompt sửa lỗi (cùng key + n) thì hết lỗi, lưu được', async () => {
    const user = userEvent.setup();
    renderAt('/admin/import?item=item1&step=paste');
    await pasteBatch(
      user,
      svqf([
        { n: 2, stem: 'Câu tốt', options: ['A1', 'B1'], answer: 'A' },
        { n: 3, stem: 'Câu sai đáp án', options: ['Một', 'Hai', 'Ba'], answer: 'E' },
      ]),
    );
    await pasteBatch(
      user,
      svqf([{ n: 3, stem: 'Câu đã sửa', options: ['Một', 'Hai', 'Ba'], answer: 'C' }]),
    );
    await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
    expect(screen.getByText('2 câu ổn · 0 câu có cảnh báo · 0 chỗ lỗi')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Tiếp: Xem trước' })).toBeEnabled();
  });

  it('chữ còn trong ô dán được tự thêm thành lô khi đi tiếp', async () => {
    const user = userEvent.setup();
    renderAt('/admin/import?item=item1&step=paste');
    await user.click(screen.getByLabelText('Kết quả của Claude'));
    await user.paste(valid);
    await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
    expect(screen.getByText('2 câu ổn · 0 câu có cảnh báo · 0 chỗ lỗi')).toBeVisible();
    // Focus chuyển vào tiêu đề bước mới.
    expect(screen.getByRole('heading', { name: 'Bước 5. Kiểm tra' })).toHaveFocus();
  });

  it('câu trùng số trong cùng phần chặn bước Lưu', async () => {
    const user = userEvent.setup();
    renderAt('/admin/import?item=item1&step=paste');
    await pasteBatch(
      user,
      svqf([
        { n: 2, stem: 'Câu một', options: ['A1', 'B1'], answer: 'A' },
        { n: 2, stem: 'Câu hai', options: ['A2', 'B2'], answer: 'B' },
      ]),
    );
    await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
    expect(screen.getByText(/1 câu trùng số với câu khác trong cùng phần/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Tiếp: Xem trước' }));
    expect(await screen.findByRole('button', { name: 'Tiếp: Lưu' })).toBeDisabled();
  });

  it('"Tạo phần mới" đổi mã phần trùng với quiz rồi gọi import_quiz append', async () => {
    const user = userEvent.setup();
    renderAt('/admin/import?item=item1&step=paste');
    await pasteBatch(user, valid);
    await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
    await user.click(screen.getByRole('button', { name: 'Tiếp: Xem trước' }));
    await user.click(await screen.findByRole('button', { name: 'Tiếp: Lưu' }));
    await user.click(screen.getByRole('radio', { name: /Tạo phần mới/ }));
    expect(screen.getByText('Mã phần sẽ đổi: p1 → p1-2.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Lưu 2 câu' }));
    const vars = m.importQuiz.mock.calls[0]![0];
    expect(vars.mode).toBe('append');
    expect(vars.source.saveMode).toBe('new_section');
    expect(vars.payload.sections.map((s) => s.key)).toEqual(['p1-2']);
  });

  it('nhập bị từ chối vì trùng số: báo đúng phần và số câu', async () => {
    m.importQuiz.mockRejectedValue(new ApiError('number_conflict', 400, { detail: 'p1#2' }));
    const user = userEvent.setup();
    renderAt('/admin/import?item=item1&step=paste');
    await pasteBatch(user, valid);
    await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
    await user.click(screen.getByRole('button', { name: 'Tiếp: Xem trước' }));
    await user.click(await screen.findByRole('button', { name: 'Tiếp: Lưu' }));
    await user.click(screen.getByRole('button', { name: 'Lưu 2 câu' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/Câu 2 của phần “p1”/);
  });

  it('thay cả quiz phải gõ đường dẫn quiz để xác nhận', async () => {
    const user = userEvent.setup();
    renderAt('/admin/import?item=item1&step=paste');
    await pasteBatch(user, valid);
    await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
    await user.click(screen.getByRole('button', { name: 'Tiếp: Xem trước' }));
    await user.click(await screen.findByRole('button', { name: 'Tiếp: Lưu' }));
    await user.click(screen.getByRole('radio', { name: /Thay cả quiz/ }));
    await user.click(screen.getByRole('button', { name: 'Lưu 2 câu' }));

    const dialog = await screen.findByRole('dialog');
    // Quiz có câu 1 ở p1 (không có trong dữ liệu mới) và phần p2 trống.
    expect(within(dialog).getByText(/1 câu sẽ bị xoá vĩnh viễn \(kể cả 1 phần/)).toBeVisible();
    const confirm = within(dialog).getByRole('button', { name: 'Nhập và thay' });
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByLabelText(/Gõ “trac-nghiem”/), 'trac-nghiem');
    await user.click(confirm);
    expect(m.importQuiz).toHaveBeenCalledWith(
      expect.objectContaining({ itemId: 'item1', mode: 'replace_all' }),
    );
  });

  it('lưu vào quiz mới: tạo mục trong không gian rồi nhập vào mục đó', async () => {
    const user = userEvent.setup();
    renderAt('/admin/import?space=sp1&step=paste');
    await pasteBatch(user, valid);
    await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
    await user.click(screen.getByRole('button', { name: 'Tiếp: Xem trước' }));
    await user.click(await screen.findByRole('button', { name: 'Tiếp: Lưu' }));
    // Điền sẵn theo "title" của tài liệu đã dán.
    expect(screen.getByLabelText(/Tiêu đề/)).toHaveValue('Đề mới');
    expect(screen.getByLabelText(/Đường dẫn/)).toHaveValue('de-moi');
    await user.clear(screen.getByLabelText(/Tiêu đề/));
    await user.type(screen.getByLabelText(/Tiêu đề/), 'Ôn tập chương 1');
    expect(screen.getByLabelText(/Đường dẫn/)).toHaveValue('on-tap-chuong-1');
    await user.click(screen.getByRole('button', { name: 'Lưu 2 câu' }));

    expect(m.createItem).toHaveBeenCalledWith({
      title: 'Ôn tập chương 1',
      slug: 'on-tap-chuong-1',
      group_label: null,
    });
    expect(m.importQuiz).toHaveBeenCalledWith(
      expect.objectContaining({ itemId: 'newitem', mode: 'append' }),
    );
    await user.click(await screen.findByRole('link', { name: /Mở trang soạn quiz/ }));
    expect(await screen.findByText('Trang soạn quiz')).toBeVisible();
    expect(screen.getByTestId('where')).toHaveTextContent('/admin/spaces/sp1/quiz/newitem');
  });

  describe('ảnh asset: của quiz (batch E): chọn tệp ở bước Kiểm tra, tải lên khi lưu', () => {
    const withImage = svqf([
      { n: 2, stem: 'Xem hình ![](asset:hinh-1.png)', options: ['Một', 'Hai'], answer: 'A' },
      {
        n: 3,
        stem: 'Câu có ảnh dùng chung',
        options: ['A', 'B'],
        answer: 'B',
        explanation: 'Như ![](asset:chung.png)',
      },
    ]);
    const png = () =>
      new File([new Uint8Array([137, 80, 78, 71, 1, 2, 3])], 'h.png', {
        type: 'image/png',
      });
    const shared = {
      id: 'a1',
      space_id: 'sp1',
      item_id: null,
      name: 'chung.png',
      storage_path: 'sp1/_shared/chung.png',
      mime: 'image/png',
      size_bytes: 10,
      width: null,
      height: null,
      sha256: null,
      created_by: null,
      created_at: '',
      updated_at: '',
    };

    async function pickMissing(user: ReturnType<typeof userEvent.setup>) {
      const section = screen.getByRole('heading', { name: 'Ảnh trong quiz' }).closest('section')!;
      expect(within(section).getByText('hinh-1.png')).toBeVisible();
      expect(within(section).queryByText('chung.png')).toBeNull();
      await user.click(within(section).getByRole('button', { name: /Chọn ảnh.*hinh-1\.png/ }));
      await user.upload(screen.getByTestId('missing-asset-file'), png());
      expect(await within(section).findByText('Tải lên khi lưu')).toBeVisible();
      return section;
    }

    it('quiz có sẵn: ảnh thiếu báo W_MISSING_ASSET, tệp chọn được tải lên (ảnh riêng của quiz) trước import_quiz', async () => {
      m.assets = [shared];
      const user = userEvent.setup();
      renderAt('/admin/import?item=item1&step=paste');
      await pasteBatch(user, withImage);
      await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
      expect(screen.getByText('1 câu ổn · 1 câu có cảnh báo · 0 chỗ lỗi')).toBeVisible();
      await pickMissing(user);
      // Đã chọn tệp: tên được coi là có, hết cảnh báo thiếu ảnh. Chưa tải gì lên.
      expect(screen.getByText('2 câu ổn · 0 câu có cảnh báo · 0 chỗ lỗi')).toBeVisible();
      expect(m.upload).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: 'Tiếp: Xem trước' }));
      await user.click(await screen.findByRole('button', { name: 'Tiếp: Lưu' }));
      expect(
        screen.getByText('1 ảnh đã chọn sẽ được tải lên trước khi nhập câu hỏi.'),
      ).toBeVisible();
      await user.click(screen.getByRole('button', { name: 'Lưu 2 câu' }));

      await waitFor(() => expect(m.importQuiz).toHaveBeenCalledTimes(1));
      expect(m.upload).toHaveBeenCalledTimes(1);
      expect(m.upload.mock.calls[0]![0]).toMatchObject({ itemId: 'item1', name: 'hinh-1.png' });
      expect(m.upload.mock.invocationCallOrder[0]!).toBeLessThan(
        m.importQuiz.mock.invocationCallOrder[0]!,
      );
    });

    it('quiz mới: tạo mục → tải ảnh vào mục mới → import_quiz; tải lỗi thì chưa nhập, thử lại không tạo mục lần nữa', async () => {
      const user = userEvent.setup();
      renderAt('/admin/import?space=sp1&step=paste');
      await pasteBatch(user, withImage);
      await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
      // Quiz mới chỉ dùng được ảnh dùng chung: chung.png chưa có nên cũng thiếu.
      const section = screen.getByRole('heading', { name: 'Ảnh trong quiz' }).closest('section')!;
      expect(within(section).getByText('chung.png')).toBeVisible();
      await user.click(within(section).getByRole('button', { name: /Chọn ảnh.*hinh-1\.png/ }));
      await user.upload(screen.getByTestId('missing-asset-file'), png());
      expect(await within(section).findByText('Tải lên khi lưu')).toBeVisible();

      await user.click(screen.getByRole('button', { name: 'Tiếp: Xem trước' }));
      await user.click(await screen.findByRole('button', { name: 'Tiếp: Lưu' }));
      m.upload.mockRejectedValueOnce(new Error('mạng'));
      await user.click(screen.getByRole('button', { name: 'Lưu 2 câu' }));
      expect(
        await screen.findByText(/Không tải được ảnh “hinh-1.png”.*bấm Lưu để thử lại/, {
          selector: '[role="alert"]',
        }),
      ).toBeVisible();
      expect(m.createItem).toHaveBeenCalledTimes(1);
      expect(m.importQuiz).not.toHaveBeenCalled();

      await user.click(screen.getByRole('button', { name: 'Lưu 2 câu' }));
      await waitFor(() => expect(m.importQuiz).toHaveBeenCalledTimes(1));
      expect(m.createItem).toHaveBeenCalledTimes(1);
      expect(m.upload).toHaveBeenCalledTimes(2);
      expect(m.upload.mock.calls[1]![0]).toMatchObject({ itemId: 'newitem', name: 'hinh-1.png' });
      expect(m.importQuiz).toHaveBeenCalledWith(expect.objectContaining({ itemId: 'newitem' }));
    });

    it('quiz đích chỉ thi thử: lời giải gọi ảnh dùng chung thì cảnh báo W_SHARED_EXPLANATION_ASSET trên dòng câu', async () => {
      m.assets = [shared];
      quiz.settings = { ...quiz.settings, modes: ['exam'] };
      try {
        const user = userEvent.setup();
        renderAt('/admin/import?item=item1&step=paste');
        await pasteBatch(user, withImage);
        await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
        // Câu 2 thiếu ảnh, câu 3 gọi ảnh dùng chung trong lời giải: cả hai có cảnh báo (một mã của
        // định dạng, có trong prompt sửa lỗi), không còn đoạn cảnh báo riêng của mục ảnh.
        expect(screen.getByText('0 câu ổn · 2 câu có cảnh báo · 0 chỗ lỗi')).toBeVisible();
        expect(screen.getAllByText(/Lời giải dùng ảnh dùng chung “chung\.png”/).length).toBe(1);
      } finally {
        quiz.settings = { ...quiz.settings, modes: ['practice', 'exam'] };
      }
    });

    it('quiz cho luyện tập: ảnh dùng chung trong lời giải không bị cảnh báo', async () => {
      m.assets = [shared];
      const user = userEvent.setup();
      renderAt('/admin/import?item=item1&step=paste');
      await pasteBatch(user, withImage);
      await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
      expect(screen.queryByText(/Lời giải dùng ảnh dùng chung/)).toBeNull();
    });

    async function toSaveWithPick(user: ReturnType<typeof userEvent.setup>) {
      renderAt('/admin/import?item=item1&step=paste');
      await pasteBatch(user, withImage);
      await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
      await pickMissing(user);
      await user.click(screen.getByRole('button', { name: 'Tiếp: Xem trước' }));
      await user.click(await screen.findByRole('button', { name: 'Tiếp: Lưu' }));
    }

    it('tên ảnh đã được đăng ký cho chính quiz (mất phản hồi lần trước): coi như đã tải, nhập tiếp', async () => {
      m.assets = [shared];
      const user = userEvent.setup();
      await toSaveWithPick(user);
      m.upload.mockImplementationOnce(() => {
        // register_asset từ chối vì dòng đã có (của chính quiz này).
        m.assets = [
          shared,
          {
            ...shared,
            id: 'a2',
            item_id: 'item1',
            name: 'hinh-1.png',
            storage_path: 'sp1/item1/hinh-1.png',
          },
        ];
        return Promise.reject(new ApiError('asset_name_taken'));
      });
      await user.click(screen.getByRole('button', { name: 'Lưu 2 câu' }));
      await waitFor(() => expect(m.importQuiz).toHaveBeenCalledTimes(1));
      expect(m.upload).toHaveBeenCalledTimes(1);
    });

    it('tên ảnh là ảnh riêng của mục khác: không nhập, báo đổi tên thay vì "thử lại"', async () => {
      m.assets = [shared];
      const user = userEvent.setup();
      await toSaveWithPick(user);
      m.upload.mockImplementationOnce(() => {
        m.assets = [
          shared,
          {
            ...shared,
            id: 'a3',
            item_id: 'other',
            name: 'hinh-1.png',
            storage_path: 'sp1/other/hinh-1.png',
          },
        ];
        return Promise.reject(new ApiError('asset_name_taken'));
      });
      await user.click(screen.getByRole('button', { name: 'Lưu 2 câu' }));
      expect(
        await screen.findByText(
          /“hinh-1\.png” đã là ảnh riêng của mục khác.*đổi tên ảnh trong JSON/,
          {
            selector: '[role="alert"]',
          },
        ),
      ).toBeVisible();
      expect(m.importQuiz).not.toHaveBeenCalled();
    });
  });
});
