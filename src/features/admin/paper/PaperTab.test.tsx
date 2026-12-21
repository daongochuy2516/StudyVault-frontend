import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ImportQuizRunResult, ImportQuizRunVars } from '../../../api/imports';
import type { Item } from '../../../api/items';
import type { UploadQuizPaperInput } from '../../../api/quizPaper';
import { ToastProvider } from '../../../components/ui';
import { parseAnswerKeyInput } from '../../../formats';
import type { QuizData } from '../../quiz/types';
import { makeQuestion, makeQuiz } from '../quiz/testing';
import { PaperTab, keyBlocker, maxKeyPage } from './PaperTab';

const m = vi.hoisted(() => ({
  replace: vi.fn<(v: Omit<UploadQuizPaperInput, 'itemId'>) => Promise<unknown>>(),
  remove: vi.fn<() => Promise<boolean>>(),
  allow: vi.fn<(v: boolean) => Promise<unknown>>(),
  importQuiz: vi.fn<(v: ImportQuizRunVars) => Promise<ImportQuizRunResult>>(),
  countPages: vi.fn<(file: Blob) => Promise<number | null>>(),
  assets: [] as { id: string; name: string; item_id: string | null }[],
}));

vi.mock('../../../api/assets', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/assets')>();
  return { ...actual, useSpaceAssets: () => ({ data: m.assets, isPending: false }) };
});

vi.mock('../../../api/quizPaper', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/quizPaper')>();
  const { fakeMutation: fake } = await import('../quiz/testing');
  return {
    ...actual,
    useQuizPaperMutations: () => ({
      replace: fake(m.replace),
      remove: fake(m.remove),
      setAllowDownload: fake(m.allow),
    }),
  };
});

vi.mock('../../../api/imports', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/imports')>();
  const { fakeMutation: fake } = await import('../quiz/testing');
  return { ...actual, useImportQuizRun: () => fake(m.importQuiz) };
});

vi.mock('../../../api/files', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/files')>();
  return { ...actual, useSignedFileUrl: () => ({ data: undefined, isPending: true }) };
});

vi.mock('./paperPdf', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./paperPdf')>();
  return { ...actual, countPdfPages: m.countPages };
});

const item = { id: 'item1', slug: 'de-thi', title: 'Đề thi' } as Item;

function paperQuiz(): QuizData {
  return {
    ...makeQuiz([
      makeQuestion('q1', { number: 1, stem_md: 'Câu 1', source_ref: 'tr. 1' }),
      makeQuestion('q2', { number: 2, stem_md: 'Câu 2', source_ref: 'tr. 3' }),
    ]),
    settings: {
      modes: ['exam'],
      defaultTimeMin: null,
      defaultCount: null,
      showExplanationInExam: false,
    },
    paper: {
      storage_path: 'sp1/item1/a-de.pdf',
      original_name: 'de.pdf',
      size_bytes: 2048,
      page_count: 3,
      allow_download: true,
    },
  };
}

const FENCE = '```';
const keyText = (extra: Record<string, unknown> = {}) =>
  `${FENCE}json\n${JSON.stringify({
    format: 'studyvault.answerkey',
    version: 1,
    ...extra,
    sections: [
      {
        key: 'p1',
        title: 'Phần I',
        questions: [
          { n: 1, answer: 'C', page: 1 },
          { n: 2, answer: 'A', page: 2 },
          { n: 3, answer: 'B', page: 3 },
        ],
      },
    ],
  })}\n${FENCE}`;

function renderTab(quiz = paperQuiz()) {
  return render(
    <ToastProvider>
      <MemoryRouter>
        <PaperTab item={item} quiz={quiz} spaceId="sp1" />
      </MemoryRouter>
    </ToastProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  m.replace.mockResolvedValue({});
  m.remove.mockResolvedValue(true);
  m.importQuiz.mockResolvedValue({ inserted: 3, updated: 0, deleted: 2, sections_created: 0 });
  m.countPages.mockResolvedValue(3);
  m.assets = [];
});

describe('PaperTab', () => {
  it('maxKeyPage / keyBlocker', () => {
    expect(maxKeyPage(paperQuiz())).toBe(3);
    expect(keyBlocker(null, false)).toBe('empty');
    expect(keyBlocker(parseAnswerKeyInput('{'), false)).toBe('errors');
    expect(keyBlocker(parseAnswerKeyInput(keyText()), false)).toBeNull();
    const withPages = parseAnswerKeyInput(keyText({ answerPages: [3] }));
    expect(keyBlocker(withPages, false)).toBe('answerPages');
    expect(keyBlocker(withPages, true)).toBeNull();
    // Trang đáp án ngoài file đề đã lưu (3 trang) không khoá.
    expect(keyBlocker(parseAnswerKeyInput(keyText({ answerPages: [5] })), false, 3)).toBeNull();
    // Bảng đáp án làm từ file gốc 4 trang, file đã lưu (đã cắt) 3 trang: phải qua trình nhập.
    const original = parseAnswerKeyInput(keyText({ pages: 4, answerPages: [4] }));
    expect(keyBlocker(original, true, 3)).toBe('pageCount');
    expect(keyBlocker(parseAnswerKeyInput(keyText({ pages: 3 })), false, 3)).toBeNull();
  });

  it('bảng đáp án ghi số trang khác file đã lưu: khoá, chỉ sang trình nhập đề PDF', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByLabelText('Bảng đáp án (SVAF) trợ lý AI trả về'));
    await user.paste(keyText({ pages: 4, answerPages: [2] }));
    const replace = screen.getByRole('button', { name: 'Thay bảng đáp án (3 câu)' });
    expect(replace).toBeDisabled();
    expect(replace).toHaveAccessibleDescription(
      /Bảng đáp án ghi 4 trang nhưng file đề đã lưu có 3/,
    );
    expect(screen.queryByRole('checkbox', { name: /Giữ file đề hiện tại/ })).toBeNull();
  });

  it('lời giải gọi ảnh dùng chung (quiz kín): cảnh báo W_SHARED_EXPLANATION_ASSET', async () => {
    const user = userEvent.setup();
    m.assets = [{ id: 'a1', name: 'chung.png', item_id: null }];
    renderTab();
    await user.click(screen.getByLabelText('Bảng đáp án (SVAF) trợ lý AI trả về'));
    await user.paste(
      keyText().replace('"page":1}', '"page":1,"explanation":"Hình ![](asset:chung.png)"}'),
    );
    expect(screen.getByText('Đọc được 3 câu · 0 lỗi · 1 cảnh báo.')).toBeVisible();
  });

  it('dán bảng đáp án mới → gõ đường dẫn → import_quiz replace_all', async () => {
    const user = userEvent.setup();
    renderTab();
    expect(screen.getByText('de.pdf · 2 KB · 3 trang')).toBeVisible();
    const submit = screen.getByRole('button', { name: 'Thay bảng đáp án (0 câu)' });
    expect(submit).toBeDisabled();
    await user.click(screen.getByLabelText('Bảng đáp án (SVAF) trợ lý AI trả về'));
    await user.paste(keyText({ answerPages: [3] }));
    expect(screen.getByText('Đọc được 3 câu · 0 lỗi · 1 cảnh báo.')).toBeVisible();
    const replace = screen.getByRole('button', { name: 'Thay bảng đáp án (3 câu)' });
    expect(replace).toBeDisabled();
    await user.click(screen.getByRole('checkbox', { name: /Giữ file đề hiện tại/ }));
    await user.click(replace);
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'de-thi');
    await user.click(within(dialog).getByRole('button', { name: 'Nhập và thay' }));
    await waitFor(() => expect(m.importQuiz).toHaveBeenCalledTimes(1));
    const vars = m.importQuiz.mock.calls[0]![0];
    expect(vars).toMatchObject({
      itemId: 'item1',
      mode: 'replace_all',
      source: { via: 'ai-paste', template: 'pdf-exam-key' },
    });
    expect(vars.payload.sections[0]?.questions.map((q) => q.stem_md)).toEqual([
      'Câu 1',
      'Câu 2',
      'Câu 3',
    ]);
  });

  it('thay file luôn hỏi lại (tải lên nguyên vẹn, không cắt trang đáp án)', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.upload(
      screen.getByTestId('paper-tab-input'),
      new File(['%PDF'], 'moi.pdf', { type: 'application/pdf' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Thay file đề?' });
    expect(within(dialog).getByText(/sẽ được tải lên nguyên vẹn/)).toBeVisible();
    expect(within(dialog).queryByText(/bảng đáp án đang trỏ tới/)).toBeNull();
    expect(m.replace).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Thay file PDF' }));
    await waitFor(() => expect(m.replace).toHaveBeenCalledTimes(1));
  });

  it('thay file ít trang hơn trang bảng đáp án trỏ tới: hỏi lại kèm cảnh báo', async () => {
    const user = userEvent.setup();
    m.countPages.mockResolvedValue(2);
    renderTab();
    await user.upload(
      screen.getByTestId('paper-tab-input'),
      new File(['%PDF'], 'moi.pdf', { type: 'application/pdf' }),
    );
    const dialog = await screen.findByRole('dialog', { name: 'Thay file đề?' });
    expect(within(dialog).getByText(/bảng đáp án đang trỏ tới trang 3/)).toBeVisible();
    expect(m.replace).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole('button', { name: 'Thay file PDF' }));
    await waitFor(() =>
      expect(m.replace).toHaveBeenCalledWith(
        expect.objectContaining({ spaceId: 'sp1', pageCount: 2, originalName: 'moi.pdf' }),
      ),
    );
  });

  it('gỡ đề PDF', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole('button', { name: 'Gỡ đề PDF' }));
    const dialog = await screen.findByRole('dialog', { name: 'Gỡ đề PDF?' });
    await user.click(within(dialog).getByRole('button', { name: 'Gỡ đề PDF' }));
    await waitFor(() => expect(m.remove).toHaveBeenCalledTimes(1));
  });

  it('quiz không có đề: không vẽ gì', () => {
    renderTab({ ...paperQuiz(), paper: null });
    expect(screen.queryByRole('heading', { name: 'File đề' })).toBeNull();
  });
});
