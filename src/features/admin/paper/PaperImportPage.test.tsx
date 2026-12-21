import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ImportQuizRunResult, ImportQuizRunVars } from '../../../api/imports';
import type { PaperSettingsPatch, UploadQuizPaperInput } from '../../../api/quizPaper';
import { ToastProvider } from '../../../components/ui';
import { makeQuestion, makeQuiz } from '../quiz/testing';
import { paperDraftKey } from './paperDraft';
import PaperImportPage from './PaperImportPage';

const m = vi.hoisted(() => ({
  calls: [] as string[],
  createItem: vi.fn<(v: { title: string; slug: string }) => Promise<string>>(),
  saveSettings: vi.fn<(v: { itemId: string; patch: PaperSettingsPatch }) => Promise<void>>(),
  upload: vi.fn<(v: UploadQuizPaperInput) => Promise<unknown>>(),
  importQuiz: vi.fn<(v: ImportQuizRunVars) => Promise<ImportQuizRunResult>>(),
  countPages: vi.fn<(file: Blob) => Promise<number | null>>(),
  removePages: vi.fn<(file: File, pages: readonly number[]) => Promise<File>>(),
  quizState: 'ready' as 'ready' | 'loading' | 'error',
  guestsOpen: false,
  assets: [] as { id: string; name: string; item_id: string | null }[],
}));

const item = {
  id: 'item1',
  space_id: 'sp1',
  type: 'quiz',
  slug: 'de-cu',
  title: 'Đề cũ',
  quizzes: { question_count: 1 },
};
const quiz = makeQuiz([makeQuestion('old1', { number: 1, stem_md: 'Câu đã có' })]);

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
      data: [{ id: 'sp1', slug: 'toan', title: 'Toán 12' }],
      isPending: false,
    }),
  };
});

vi.mock('../../../api/quizzes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/quizzes')>();
  const { fakeMutation: fake } = await import('../quiz/testing');
  const noop = fake(() => Promise.resolve());
  return {
    ...actual,
    useQuiz: (id: string | undefined) => {
      const ready = id === 'item1' && m.quizState === 'ready';
      return {
        data: ready
          ? { ...quiz, settings: { ...quiz.settings, examAccountsOnly: !m.guestsOpen } }
          : undefined,
        isPending: !ready && m.quizState !== 'error',
        isError: id === 'item1' && m.quizState === 'error',
      };
    },
    useQuizMutations: () => ({ saveQuestion: noop, deleteQuestions: noop }),
  };
});

vi.mock('../../../api/assets', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/assets')>();
  return { ...actual, useSpaceAssets: () => ({ data: m.assets, isPending: false }) };
});

vi.mock('../../../api/quizItems', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/quizItems')>();
  const { fakeMutation: fake } = await import('../quiz/testing');
  return { ...actual, useCreateQuizItem: () => fake(m.createItem) };
});

vi.mock('../../../api/quizPaper', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/quizPaper')>();
  const { fakeMutation: fake } = await import('../quiz/testing');
  return {
    ...actual,
    usePaperSaveMutations: () => ({ saveSettings: fake(m.saveSettings), upload: fake(m.upload) }),
  };
});

vi.mock('../../../api/imports', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/imports')>();
  const { fakeMutation: fake } = await import('../quiz/testing');
  const undo = fake(() => Promise.resolve({ restored: 0, deleted: 0, reinserted: 0 }));
  return { ...actual, useImportQuizRun: () => fake(m.importQuiz), useUndoImportRun: () => undo };
});

vi.mock('../../../api/prompts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/prompts')>();
  return {
    ...actual,
    usePromptOverrides: () => ({ data: [], isPending: false, fetchStatus: 'idle' }),
  };
});

// pdf.js / pdf-lib thật có test riêng (paperPdf.test.ts); ở đây chỉ cần số trang và file đã cắt.
vi.mock('./paperPdf', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./paperPdf')>();
  return { ...actual, countPdfPages: m.countPages, removePdfPages: m.removePages };
});

vi.mock('../../../components/pdf', () => ({
  PdfViewerLazy: (p: { src: string; pageRequest?: { page: number } | null }) => (
    <div data-testid="pdf-viewer" data-src={p.src} data-page={p.pageRequest?.page ?? ''} />
  ),
}));

const FENCE = '```';
const key = {
  format: 'studyvault.answerkey',
  version: 1,
  title: 'Đề thi thử',
  pages: 4,
  answerPages: [2],
  sections: [
    {
      key: 'p1',
      title: 'Phần I',
      options: 4,
      count: 3,
      questions: [
        { n: 1, answer: 'B', page: 1 },
        { n: 2, answer: 'D', page: 3 },
        { n: 3, answer: 'A', page: 4 },
      ],
    },
  ],
};
const reply = (doc: unknown) => `Bảng đáp án:\n${FENCE}json\n${JSON.stringify(doc)}\n${FENCE}`;

function Where() {
  const loc = useLocation();
  return <output data-testid="where">{`${loc.pathname}${loc.search}`}</output>;
}

function renderAt(url: string) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <MemoryRouter initialEntries={[url]}>
          <Routes>
            <Route path="/admin/import/paper" element={<PaperImportPage />} />
          </Routes>
          <Where />
        </MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

const pdfFile = () => new File(['%PDF-1.7'], 'de-thi.pdf', { type: 'application/pdf' });

async function pickPdf(user: ReturnType<typeof userEvent.setup>) {
  await user.upload(screen.getByTestId('paper-pdf-input'), pdfFile());
  expect(await screen.findByText('de-thi.pdf · 8 B · 4 trang')).toBeVisible();
}

async function next(user: ReturnType<typeof userEvent.setup>, label: string) {
  await user.click(screen.getByRole('button', { name: `Tiếp: ${label}` }));
}

let urls = 0;
beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  m.calls = [];
  m.quizState = 'ready';
  m.guestsOpen = false;
  m.assets = [];
  m.countPages.mockResolvedValue(4);
  m.removePages.mockImplementation((file) =>
    Promise.resolve(new File(['%PDF-cut'], file.name, { type: 'application/pdf' })),
  );
  m.createItem.mockImplementation(async (v) => {
    m.calls.push(`create:${v.title}:${v.slug}`);
    return 'new1';
  });
  m.saveSettings.mockImplementation(async (v) => {
    m.calls.push(
      `settings:${v.itemId}:${v.patch.modes.join(',')}:${String(v.patch.examAccountsOnly)}`,
    );
  });
  m.upload.mockImplementation(async (v) => {
    m.calls.push(`upload:${v.itemId}:${v.pageCount}`);
    return {};
  });
  m.importQuiz.mockImplementation(async (v) => {
    m.calls.push(`import:${v.itemId}:${v.mode}`);
    return { inserted: 3, updated: 0, deleted: 0, sections_created: 1, run_id: 'run1' };
  });
  urls = 0;
  // jsdom không có blob URL: thay tạm để trình xem nhận src.
  URL.createObjectURL = vi.fn<(obj: Blob | MediaSource) => string>(() => `blob:pdf-${++urls}`);
  URL.revokeObjectURL = vi.fn<(url: string) => void>();
});

afterEach(() => {
  Reflect.deleteProperty(URL, 'createObjectURL');
  Reflect.deleteProperty(URL, 'revokeObjectURL');
});

describe('PaperImportPage', () => {
  it('quiz mới: đích → PDF → prompt → dán → kiểm (bỏ trang đáp án) → xem trước → lưu đúng thứ tự', async () => {
    const user = userEvent.setup();
    renderAt('/admin/import/paper?space=sp1');

    expect(screen.getByRole('heading', { name: 'Bước 1. Chọn quiz' })).toBeVisible();
    // Chưa đặt tên quiz mới: chưa sang được bước PDF.
    expect(screen.getByRole('button', { name: 'Tiếp: File đề PDF' })).toBeDisabled();
    await user.type(screen.getByLabelText(/Tiêu đề/), 'Đề thi thử');
    await next(user, 'File đề PDF');

    expect(screen.getByRole('button', { name: 'Tiếp: Prompt' })).toBeDisabled();
    await pickPdf(user);
    expect(screen.getByTestId('pdf-viewer')).toHaveAttribute('data-src', 'blob:pdf-1');
    await next(user, 'Prompt');

    const prompt = screen.getByLabelText<HTMLTextAreaElement>('Prompt (chỉ đọc)');
    expect(prompt.value).toContain('studyvault.answerkey');
    expect(screen.getByText(/đính kèm đúng file đề đã chọn \(de-thi\.pdf\)/)).toBeVisible();
    await next(user, 'Dán đáp án');

    fireEvent.change(screen.getByLabelText('Bảng đáp án (SVAF) trợ lý AI trả về'), {
      target: { value: reply(key) },
    });
    // Chữ còn trong ô dán được tự thêm thành lô khi đi tiếp.
    await next(user, 'Kiểm tra');
    expect(screen.getByTestId('where')).toHaveTextContent('step=check');
    expect(screen.getByText('3 câu ổn · 0 câu có cảnh báo · 0 chỗ lỗi')).toBeVisible();
    expect(screen.getByText('File PDF có 4 trang; bảng đáp án ghi 4 trang.')).toBeVisible();
    const pages = screen.getByRole('heading', {
      name: 'Trang đáp án trong file PDF',
    }).parentElement!;
    expect(within(pages).getByText(/Bảng đáp án báo trang 2 \(theo file gốc\)/)).toBeVisible();

    // Xem trước được, nhưng Lưu bị chặn tới khi bỏ trang đáp án hoặc xác nhận giữ.
    await next(user, 'Xem trước');
    const toSave = screen.getByRole('button', { name: 'Tiếp: Lưu' });
    expect(toSave).toBeDisabled();
    expect(toSave).toHaveAccessibleDescription(
      'File PDF còn trang đáp án. Bỏ các trang đó ở bước Kiểm tra, hoặc xác nhận giữ nguyên.',
    );
    await user.click(screen.getByRole('button', { name: 'Quay lại' }));

    expect(screen.getByLabelText(/Trang cần bỏ/)).toHaveValue('2');
    await user.click(screen.getByRole('button', { name: 'Bỏ các trang này' }));
    expect(m.removePages).toHaveBeenCalledWith(expect.any(File), [2]);
    expect(await screen.findByText('Đã bỏ trang đáp án 2 khỏi file sẽ tải lên.')).toBeVisible();
    expect(screen.getByText('File sẽ tải lên còn 3 trang (đã bỏ trang 2).')).toBeVisible();

    await next(user, 'Xem trước');
    // Số trang đã đánh lại theo file đã cắt; bấm "tr. N" thì trình xem nhảy trang.
    expect(screen.getByTestId('pdf-viewer')).toHaveAttribute('data-src', 'blob:pdf-2');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:pdf-1');
    await user.click(screen.getByRole('button', { name: 'Câu 3: tới trang 3' }));
    expect(screen.getByTestId('pdf-viewer')).toHaveAttribute('data-page', '3');

    await next(user, 'Lưu');
    expect(screen.getByText('3 câu · file de-thi.pdf (3 trang).')).toBeVisible();
    expect(
      screen.getByRole('switch', { name: 'Cho khách (chưa đăng nhập) thi' }),
    ).not.toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Lưu đề (3 câu)' }));

    await waitFor(() =>
      expect(m.calls).toEqual([
        'create:Đề thi thử:de-thi-thu',
        'settings:new1:exam:null',
        'upload:new1:3',
        'import:new1:replace_all',
      ]),
    );
    const uploaded = m.upload.mock.calls[0]![0];
    expect(uploaded.file).not.toBe(m.countPages.mock.calls[0]![0]);
    expect(uploaded.originalName).toBe('de-thi.pdf');
    const vars = m.importQuiz.mock.calls[0]![0];
    expect(vars.source).toMatchObject({ via: 'ai-paste', template: 'pdf-exam-key' });
    expect(vars.payload.sections[0]?.questions.map((q) => [q.stem_md, q.source_ref])).toEqual([
      ['Câu 1', 'tr. 1'],
      ['Câu 2', 'tr. 2'],
      ['Câu 3', 'tr. 3'],
    ]);
    expect(await screen.findByText(/Thêm 3, sửa 0, xoá 0 câu/)).toBeVisible();
    // Không có "Hoàn tác": hoàn tác chỉ khôi phục câu, không khôi phục file đề / chế độ chỉ thi.
    expect(screen.queryByRole('button', { name: 'Hoàn tác' })).toBeNull();
    expect(screen.getByText(/Lần lưu đề PDF không hoàn tác ở đây được/)).toBeVisible();
    expect(localStorage.getItem(paperDraftKey({ kind: 'space', id: 'sp1' }))).toBeNull();
  });

  it('xác nhận giữ trang đáp án cũng mở bước Lưu; quiz có sẵn phải gõ đường dẫn để thay', async () => {
    const user = userEvent.setup();
    renderAt('/admin/import/paper?item=item1');
    expect(
      screen.getByText(
        'Quiz này đang có 1 câu. Lưu đề PDF sẽ thay toàn bộ câu bằng bảng đáp án mới.',
      ),
    ).toBeVisible();
    await next(user, 'File đề PDF');
    await pickPdf(user);
    await next(user, 'Prompt');
    await next(user, 'Dán đáp án');
    fireEvent.change(screen.getByLabelText('Bảng đáp án (SVAF) trợ lý AI trả về'), {
      target: { value: reply(key) },
    });
    await next(user, 'Kiểm tra');
    await user.click(screen.getByRole('checkbox', { name: /Giữ nguyên các trang này/ }));
    await next(user, 'Xem trước');
    await next(user, 'Lưu');
    expect(
      screen.getByText('Quiz này đang có 1 câu: lưu sẽ xoá hết và thay bằng bảng đáp án mới.'),
    ).toBeVisible();
    expect(screen.getByText(/Quiz này đang cho luyện tập/)).toBeVisible();
    await user.click(screen.getByRole('switch', { name: 'Cho khách (chưa đăng nhập) thi' }));
    await user.click(screen.getByRole('button', { name: 'Lưu đề (3 câu)' }));

    const dialog = await screen.findByRole('dialog');
    const confirm = within(dialog).getByRole('button', { name: 'Nhập và thay' });
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByRole('textbox'), 'de-cu');
    await user.click(confirm);
    await waitFor(() =>
      expect(m.calls).toEqual([
        'settings:item1:exam:false',
        'upload:item1:4',
        'import:item1:replace_all',
      ]),
    );
    expect(m.removePages).not.toHaveBeenCalled();
    // Không cắt trang: số trang giữ như file gốc.
    expect(
      m.importQuiz.mock.calls[0]![0].payload.sections[0]?.questions.map((q) => q.source_ref),
    ).toEqual(['tr. 1', 'tr. 3', 'tr. 4']);
  });

  it('tải lại trang (mất file PDF): ?step=check lùi về bước PDF, các lô đã dán vẫn còn', async () => {
    const user = userEvent.setup();
    localStorage.setItem(
      paperDraftKey({ kind: 'item', id: 'item1' }),
      JSON.stringify({
        version: 1,
        templateId: 'pdf-exam-key',
        options: {},
        batches: [{ id: 'b1', text: reply(key), seq: 1 }],
        overrides: [],
        target: { kind: 'existing', spaceId: 'sp1', itemId: 'item1', title: '', slug: '' },
        mode: 'append',
        seq: 1,
      }),
    );
    renderAt('/admin/import/paper?item=item1&step=check');
    expect(screen.getByRole('heading', { name: 'Bước 2. File đề PDF' })).toBeVisible();
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('step=pdf'));
    await pickPdf(user);
    await user.click(screen.getByRole('button', { name: /Kiểm tra/ }));
    expect(screen.getByText('3 câu ổn · 0 câu có cảnh báo · 0 chỗ lỗi')).toBeVisible();
  });

  it('dán nhầm bộ câu hỏi SVQF: gợi ý trình Nhập bằng AI', async () => {
    const user = userEvent.setup();
    renderAt('/admin/import/paper?item=item1');
    await next(user, 'File đề PDF');
    await pickPdf(user);
    await next(user, 'Prompt');
    await next(user, 'Dán đáp án');
    fireEvent.change(screen.getByLabelText('Bảng đáp án (SVAF) trợ lý AI trả về'), {
      target: {
        value: reply({
          format: 'studyvault.quiz',
          version: 1,
          sections: [{ title: 'P', questions: [{ stem: 'x', options: ['a', 'b'], answer: 'A' }] }],
        }),
      },
    });
    await user.click(screen.getByRole('button', { name: 'Thêm lô' }));
    expect(await screen.findByRole('link', { name: 'Mở trình Nhập bằng AI' })).toHaveAttribute(
      'href',
      '/admin/import',
    );
    expect(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' })).toBeEnabled();
  });

  /** Đi tới bước Lưu của quiz có sẵn item1 (xác nhận giữ trang đáp án). */
  async function toSaveStep(user: ReturnType<typeof userEvent.setup>, doc: unknown = key) {
    renderAt('/admin/import/paper?item=item1');
    await next(user, 'File đề PDF');
    await pickPdf(user);
    await next(user, 'Prompt');
    await next(user, 'Dán đáp án');
    fireEvent.change(screen.getByLabelText('Bảng đáp án (SVAF) trợ lý AI trả về'), {
      target: { value: reply(doc) },
    });
    await next(user, 'Kiểm tra');
    await user.click(screen.getByRole('checkbox', { name: /Giữ nguyên các trang này/ }));
    await next(user, 'Xem trước');
    await next(user, 'Lưu');
  }

  it('quiz đích chưa đọc xong / đọc lỗi: chưa cho Lưu (không thay câu mà không hỏi lại)', async () => {
    const user = userEvent.setup();
    m.quizState = 'loading';
    await toSaveStep(user);
    const save = screen.getByRole('button', { name: 'Lưu đề (3 câu)' });
    expect(save).toBeDisabled();
    expect(screen.getByText('Đang đọc quiz đích…')).toBeVisible();
    await user.click(save);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(m.calls).toEqual([]);
  });

  it('quiz đích đọc lỗi: báo lỗi, nút Lưu khoá', async () => {
    const user = userEvent.setup();
    m.quizState = 'error';
    await toSaveStep(user);
    expect(screen.getByRole('button', { name: 'Lưu đề (3 câu)' })).toBeDisabled();
    expect(screen.getByText(/Không đọc được quiz đích/)).toBeVisible();
    expect(m.calls).toEqual([]);
  });

  it('quiz đã mở cho khách: công tắc khách bật sẵn, lưu giữ examAccountsOnly=false', async () => {
    const user = userEvent.setup();
    m.guestsOpen = true;
    await toSaveStep(user);
    expect(screen.getByRole('switch', { name: 'Cho khách (chưa đăng nhập) thi' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Lưu đề (3 câu)' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'de-cu');
    await user.click(within(dialog).getByRole('button', { name: 'Nhập và thay' }));
    await waitFor(() => expect(m.calls[0]).toBe('settings:item1:exam:false'));
  });

  it('lỗi ở bước nhập bảng đáp án của quiz có sẵn: báo quiz đã chỉ thi và file đề đã thay', async () => {
    const user = userEvent.setup();
    m.importQuiz.mockRejectedValue(new Error('mạng lỗi'));
    await toSaveStep(user);
    await user.click(screen.getByRole('button', { name: 'Lưu đề (3 câu)' }));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'de-cu');
    await user.click(within(dialog).getByRole('button', { name: 'Nhập và thay' }));
    expect(
      await screen.findByText(/Quiz đã chuyển sang chỉ thi và file đề đã được thay/),
    ).toBeVisible();
    expect(m.calls).toEqual(['settings:item1:exam:null', 'upload:item1:4']);
  });

  it('đề PDF là quiz kín: lời giải gọi ảnh dùng chung → cảnh báo W_SHARED_EXPLANATION_ASSET', async () => {
    const user = userEvent.setup();
    m.assets = [
      { id: 'a1', name: 'chung.png', item_id: null },
      { id: 'a2', name: 'rieng-khac.png', item_id: 'other' },
    ];
    renderAt('/admin/import/paper?item=item1');
    await next(user, 'File đề PDF');
    await pickPdf(user);
    await next(user, 'Prompt');
    await next(user, 'Dán đáp án');
    const doc = structuredClone(key);
    const qs = doc.sections[0]!.questions as Record<string, unknown>[];
    qs[0]!.explanation = 'Xem hình ![](asset:chung.png)';
    qs[1]!.explanation = 'Xem hình ![](asset:rieng-khac.png)';
    fireEvent.change(screen.getByLabelText('Bảng đáp án (SVAF) trợ lý AI trả về'), {
      target: { value: reply(doc) },
    });
    await next(user, 'Kiểm tra');
    // Câu 1: ảnh dùng chung trong lời giải; câu 2: ảnh riêng của mục khác (không dùng được).
    expect(screen.getByText('1 câu ổn · 2 câu có cảnh báo · 0 chỗ lỗi')).toBeVisible();
  });
});
