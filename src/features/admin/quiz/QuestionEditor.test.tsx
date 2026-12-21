import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Asset } from '../../../api/assets';
import type { QuestionInput } from '../../../api/quizzes';
import { ToastProvider } from '../../../components/ui';
import { EditorAssetsProvider, explanationOnlyNames, type EditorAssetContext } from './InsertImage';
import { QuestionEditor } from './QuestionEditor';
import { makeQuestion, makeQuiz } from './testing';

const m = vi.hoisted(() => ({
  saveQuestion: vi.fn<(q: unknown) => Promise<string>>(),
  deleteQuestions: vi.fn<(ids: string[]) => Promise<number>>(),
  upload: vi.fn<(v: { itemId?: string | null; file: Blob; name?: string }) => Promise<unknown>>(),
}));

// Chèn ảnh (batch E): tải lên qua useAssetMutations; chuẩn bị ảnh (canvas) và sha256 giả.
vi.mock('../../../api/assets', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/assets')>();
  const { fakeMutation: fake } = await import('./testing');
  return { ...actual, useAssetMutations: () => ({ upload: fake(m.upload) }) };
});
vi.mock('../../../api/content', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/content')>();
  return { ...actual, sha256Hex: () => Promise.resolve('sha-moi') };
});
vi.mock('../lesson/imageUpload', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../lesson/imageUpload')>();
  return {
    ...actual,
    prepareAsset: (file: Blob) =>
      Promise.resolve({ blob: file, name: 'hinh-moi.webp', mime: 'image/webp', converted: true }),
  };
});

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

  describe('chèn ảnh (batch E)', () => {
    const asset = (name: string, itemId: string | null): Asset => ({
      id: `id-${name}`,
      space_id: 'sp1',
      item_id: itemId,
      name,
      storage_path: `sp1/${itemId ?? '_shared'}/${name}`,
      mime: 'image/png',
      size_bytes: 10,
      width: null,
      height: null,
      sha256: `sha-${name}`,
      created_by: null,
      created_at: '',
      updated_at: '',
    });
    const context = (extra: Partial<EditorAssetContext> = {}): EditorAssetContext => ({
      spaceId: 'sp1',
      itemId: 'item1',
      assets: [asset('chung.png', null), asset('rieng.png', 'item1')],
      takenNames: ['chung.png', 'rieng.png', 'cua-bai-khac.png'],
      secret: false,
      ...extra,
    });

    function renderWithAssets(ctx: EditorAssetContext, question = makeQuestion('q1')) {
      return render(
        <ToastProvider>
          <EditorAssetsProvider value={ctx}>
            <QuestionEditor
              itemId="item1"
              sections={quiz.sections}
              question={question}
              defaultSectionId="s1"
              tagSuggestions={[]}
              variant="panel"
              onClose={onClose}
            />
          </EditorAssetsProvider>
        </ToastProvider>,
      );
    }

    it('không có EditorAssetsProvider (wizard): không có nút chèn ảnh', () => {
      renderEditor(makeQuestion('q1'));
      expect(screen.queryByRole('button', { name: /Chèn ảnh/ })).toBeNull();
    });

    it('tải ảnh lên tại con trỏ của đề: ảnh riêng của quiz, rồi lưu với `asset:`', async () => {
      m.upload.mockImplementation((v) => Promise.resolve({ ...asset(v.name!, 'item1') }));
      const user = userEvent.setup();
      renderWithAssets(context(), makeQuestion('q1', { stem_md: 'Xem hình: ' }));
      const stem = screen.getByLabelText(/Đề bài/) as HTMLTextAreaElement;
      stem.focus();
      stem.setSelectionRange(stem.value.length, stem.value.length);
      await user.click(screen.getByRole('button', { name: /Chèn ảnh.*Đề bài/ }));
      const dialog = screen.getByRole('dialog', { name: 'Chèn ảnh' });
      await user.upload(
        within(dialog).getByTestId('insert-image-file'),
        new File([new Uint8Array([1, 2, 3])], 'Hình 1.png', { type: 'image/png' }),
      );
      await waitFor(() => expect(stem).toHaveValue('Xem hình: ![](asset:hinh-moi.webp)'));
      expect(m.upload).toHaveBeenCalledWith(
        expect.objectContaining({ itemId: 'item1', name: 'hinh-moi.webp', sha256: 'sha-moi' }),
      );
      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Chèn ảnh' })).toBeNull());
      await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
      expect(m.saveQuestion).toHaveBeenCalledWith(
        expect.objectContaining({ stem_md: 'Xem hình: ![](asset:hinh-moi.webp)' }),
      );
    });

    it('chọn ảnh có sẵn cho phương án (nút biểu tượng), không tải gì lên', async () => {
      const user = userEvent.setup();
      renderWithAssets(context());
      await user.click(screen.getByRole('button', { name: 'Chèn ảnh vào Phương án B' }));
      const dialog = screen.getByRole('dialog', { name: 'Chèn ảnh' });
      expect(within(dialog).getByRole('button', { name: 'Chèn “chung.png”' })).toBeVisible();
      await user.click(within(dialog).getByRole('button', { name: 'Chèn “rieng.png”' }));
      expect(screen.getByLabelText('Phương án B')).toHaveValue('Hai![](asset:rieng.png)');
      expect(m.upload).not.toHaveBeenCalled();
    });

    it('quiz kín: lời giải không chọn được ảnh dùng chung, có lời nhắc', async () => {
      const user = userEvent.setup();
      renderWithAssets(context({ secret: true }));
      await user.click(screen.getByRole('button', { name: /Chèn ảnh.*Giải thích/ }));
      const dialog = screen.getByRole('dialog', { name: 'Chèn ảnh' });
      expect(within(dialog).getByText(/Quiz chỉ thi thử/)).toBeVisible();
      expect(within(dialog).queryByRole('button', { name: 'Chèn “chung.png”' })).toBeNull();
      expect(within(dialog).getByRole('button', { name: 'Chèn “rieng.png”' })).toBeVisible();
    });

    it('quiz kín: đề không chọn được ảnh riêng chỉ lời giải dùng (024 mở ảnh theo tên)', async () => {
      const user = userEvent.setup();
      renderWithAssets(
        context({
          secret: true,
          assets: [
            asset('chung.png', null),
            asset('rieng.png', 'item1'),
            asset('giai.png', 'item1'),
          ],
          explanationOnly: new Set(['giai.png']),
        }),
      );
      await user.click(screen.getByRole('button', { name: /Chèn ảnh.*Đề bài/ }));
      const dialog = screen.getByRole('dialog', { name: 'Chèn ảnh' });
      expect(within(dialog).queryByRole('button', { name: 'Chèn “giai.png”' })).toBeNull();
      expect(within(dialog).getByRole('button', { name: 'Chèn “rieng.png”' })).toBeVisible();
      expect(within(dialog).getByRole('button', { name: 'Chèn “chung.png”' })).toBeVisible();
    });

    it('quiz kín: lời giải đã gọi ảnh dùng chung thì cảnh báo ngay dưới ô lời giải', () => {
      renderWithAssets(
        context({ secret: true }),
        makeQuestion('q1', { explanation_md: 'Xem ![](asset:chung.png)' }),
      );
      expect(
        screen.getByText(/lời giải gọi ảnh dùng chung của không gian: chung\.png/),
      ).toBeVisible();
    });

    it('ảnh dùng chung có cả ở đề, hoặc quiz cho luyện tập: không cảnh báo', () => {
      const { unmount } = renderWithAssets(
        context({ secret: true }),
        makeQuestion('q1', {
          stem_md: 'Hình ![](asset:chung.png)',
          explanation_md: 'Xem ![](asset:chung.png)',
        }),
      );
      expect(screen.queryByText(/lời giải gọi ảnh dùng chung/)).toBeNull();
      unmount();
      renderWithAssets(
        context(),
        makeQuestion('q1', { explanation_md: 'Xem ![](asset:chung.png)' }),
      );
      expect(screen.queryByText(/lời giải gọi ảnh dùng chung/)).toBeNull();
    });
  });
});

describe('explanationOnlyNames', () => {
  it('tên chỉ lời giải gọi, không đề / phương án nào của quiz có', () => {
    const qs = [
      makeQuestion('a', { stem_md: '![](asset:de.png)', explanation_md: '![](asset:giai.png)' }),
      makeQuestion('b', {
        stem_md: 'x',
        explanation_md: '![](asset:de.png) ![](asset:giai-2.png)',
      }),
    ];
    expect([...explanationOnlyNames(qs)].sort()).toEqual(['giai-2.png', 'giai.png']);
  });
});
