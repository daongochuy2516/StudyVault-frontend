import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ImportLessonRunVars, UndoImportVars, UndoResult } from '../../../api/imports';
import { getTemplate } from '../../../ai/templates';
import { ToastProvider } from '../../../components/ui';
import ImportWizardPage from './ImportWizardPage';

// Luồng nhập bài học (SVLF) của wizard (P4-21). Luồng quiz có test riêng ở ImportWizardPage.test.tsx.

const m = vi.hoisted(() => ({
  importLesson: vi.fn<(v: ImportLessonRunVars) => Promise<unknown>>(),
  undo: vi.fn<(v: UndoImportVars) => Promise<UndoResult>>(),
  createLesson: vi.fn<(v: { title: string; slug: string }) => Promise<string>>(),
  upload: vi.fn<(v: unknown) => Promise<unknown>>(),
  lessonBody: '',
  assets: [] as { name: string; item_id: string | null }[],
}));

const lessonItem = {
  id: 'lesson1',
  space_id: 'sp1',
  type: 'lesson',
  slug: 'bieu-dien',
  title: 'Biểu diễn dữ liệu',
  status: 'draft',
};

vi.mock('../../../api/items', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/items')>();
  return {
    ...actual,
    useItem: (id: string) => ({
      data: id === 'lesson1' ? lessonItem : undefined,
      isPending: false,
    }),
    useSpaceItems: () => ({ data: [lessonItem], isPending: false, isError: false }),
  };
});

vi.mock('../../../api/spaces', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/spaces')>();
  return {
    ...actual,
    useAdminSpaces: () => ({
      data: [{ id: 'sp1', slug: 'tin-hoc', title: 'Tin học' }],
      isPending: false,
    }),
  };
});

vi.mock('../../../api/assets', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/assets')>();
  const { fakeMutation: fake } = await import('../quiz/testing');
  return {
    ...actual,
    useSpaceAssets: () => ({ data: m.assets, isPending: false }),
    useAssetMutations: () => ({ upload: fake(m.upload) }),
    useAssetUrls: () => ({ resolve: () => null, pending: false }),
  };
});

vi.mock('../../../api/lessons', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/lessons')>();
  const { fakeMutation: fake } = await import('../quiz/testing');
  return {
    ...actual,
    useCreateLessonItem: () => fake(m.createLesson),
    useLesson: (id: string | undefined) => ({
      data: id === 'lesson1' ? { item_id: 'lesson1', body_md: m.lessonBody } : undefined,
      isPending: false,
    }),
  };
});

// Wizard lưu bài qua useImportLessonRun (trả run_id, P6-07) và đọc bản mẫu admin sửa (P6-08).
vi.mock('../../../api/imports', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/imports')>();
  const { fakeMutation: fake } = await import('../quiz/testing');
  return {
    ...actual,
    useImportLessonRun: () => fake(m.importLesson),
    useUndoImportRun: () => fake(m.undo),
  };
});

vi.mock('../../../api/prompts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/prompts')>();
  return {
    ...actual,
    usePromptOverrides: () => ({ data: [], isPending: false, fetchStatus: 'idle' }),
  };
});

vi.mock('../../../api/quizItems', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/quizItems')>();
  const { fakeMutation: fake } = await import('../quiz/testing');
  return { ...actual, useCreateQuizItem: () => fake(() => Promise.resolve('x')) };
});

vi.mock('../../../api/quizzes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/quizzes')>();
  const { fakeMutation: fake } = await import('../quiz/testing');
  const noop = fake(() => Promise.resolve());
  return {
    ...actual,
    useQuiz: () => ({ data: undefined, isPending: false }),
    useImportQuiz: () => noop,
    useQuizMutations: () => ({ saveQuestion: noop, deleteQuestions: noop }),
  };
});

const F4 = '````';
const FM = [
  '---',
  'format: studyvault.lesson',
  'version: 1',
  'title: Biểu diễn dữ liệu',
  'tags: [tin-hoc]',
  '---',
].join('\n');

const batch = (body: string, status: string, frontMatter = FM) =>
  `Đây là lô:\n${F4}markdown\n${frontMatter}\n\n${body}\n${F4}\n\n${status}`;

const batch1 = batch(
  '## Hệ nhị phân\n\nMỗi bit là 0 hoặc 1.\n\n![Sơ đồ](asset:so-do.webp)',
  'Còn tiếp — trả lời "tiếp" để lấy lô sau',
);
const batch2 = batch('## Hệ thập lục phân\n\nCơ số 16.', 'HẾT');
const BODY =
  '## Hệ nhị phân\n\nMỗi bit là 0 hoặc 1.\n\n![Sơ đồ](asset:so-do.webp)\n\n## Hệ thập lục phân\n\nCơ số 16.';

function Where() {
  const loc = useLocation();
  return <output data-testid="where">{`${loc.pathname}${loc.search}`}</output>;
}

function renderAt(url: string) {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path="/admin/import" element={<ImportWizardPage />} />
          <Route path="/admin/spaces/:spaceId/lesson/:itemId" element={<p>Trang soạn bài học</p>} />
        </Routes>
        <Where />
      </MemoryRouter>
    </ToastProvider>,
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
  m.lessonBody = '';
  m.assets = [];
  m.importLesson.mockResolvedValue({ item_id: 'lesson1', updated_at: 'x', run_id: 'run9' });
  m.undo.mockResolvedValue({ restored: 1, deleted: 0, reinserted: 0 });
  m.createLesson.mockResolvedValue('newlesson');
  m.upload.mockResolvedValue({});
});

describe('ImportWizardPage · bài học (SVLF)', () => {
  it('mẫu bài học nằm nhóm riêng; dán 2 lô → kiểm tra → tải ảnh thiếu → xem trước → lưu', async () => {
    const user = userEvent.setup();
    renderAt('/admin/import?item=lesson1');

    const lessonGroup = screen.getByRole('list', { name: 'Bài học (bài đọc Markdown)' });
    expect(screen.getByRole('list', { name: 'Quiz (câu hỏi trắc nghiệm)' })).toBeVisible();
    await user.click(
      within(lessonGroup).getByRole('button', { name: /Chuyển tài liệu thành bài học/ }),
    );
    await user.click(screen.getByRole('button', { name: 'Tiếp: Tuỳ chọn' }));
    await user.click(screen.getByRole('button', { name: 'Tiếp: Copy prompt' }));
    expect(screen.getByLabelText<HTMLTextAreaElement>('Prompt (chỉ đọc)').value).toContain(
      'studyvault.lesson',
    );
    await user.click(screen.getByRole('button', { name: 'Tiếp: Dán kết quả' }));

    await pasteBatch(user, batch1);
    await pasteBatch(user, batch2);
    expect(screen.getByRole('heading', { name: 'Các lô đã dán (2)' })).toBeVisible();

    await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
    expect(screen.getByText('Đọc được bài học, không có lỗi.')).toBeVisible();
    const assets = screen.getByRole('list', { name: 'Ảnh trong bài' });
    expect(within(assets).getByText('so-do.webp')).toBeVisible();

    // Tải ảnh thiếu ngay tại chỗ, đúng tên bài gọi; ảnh dùng chung của không gian (itemId null).
    await user.click(within(assets).getByRole('button', { name: /Tải ảnh lên/ }));
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    await user.upload(
      input,
      new File([new Uint8Array([1, 2, 3])], 'chup.png', { type: 'image/png' }),
    );
    expect(m.upload).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'so-do.webp', itemId: null }),
    );

    await user.click(screen.getByRole('button', { name: 'Tiếp: Xem trước' }));
    expect(
      await screen.findByRole('heading', { level: 2, name: /Hệ thập lục phân/ }, { timeout: 5000 }),
    ).toBeVisible();

    await user.click(await screen.findByRole('button', { name: 'Tiếp: Lưu' }, { timeout: 5000 }));
    expect(screen.getByText('Sẽ lưu bài “Biểu diễn dữ liệu” (2 mục trong mục lục).')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Lưu bài học' }));

    const template = getTemplate('lesson-convert')!;
    expect(m.createLesson).not.toHaveBeenCalled();
    expect(m.importLesson).toHaveBeenCalledTimes(1);
    const { itemId, input: saved, source } = m.importLesson.mock.calls[0]![0];
    expect(itemId).toBe('lesson1');
    expect(saved).toMatchObject({
      title: 'Biểu diễn dữ liệu',
      tags: ['tin-hoc'],
      body_md: BODY,
    });
    expect(source).toEqual({
      via: 'ai-paste',
      template: 'lesson-convert',
      templateVersion: template.version,
    });
    expect(saved.toc?.map((e) => e.text)).toEqual(['Hệ nhị phân', 'Hệ thập lục phân']);
    // "Đã lưu · Hoàn tác" (P6-07); hoàn tác gọi undo_import_run với run_id vừa trả.
    expect(await screen.findByText('Đã lưu bài học "Biểu diễn dữ liệu".')).toBeVisible();
    // Lưu xong không quay lại form Lưu được (review W5 #4).
    expect(screen.queryByRole('navigation', { name: 'Các bước nhập' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Quay lại' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Hoàn tác' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Hoàn tác' }));
    expect(m.undo).toHaveBeenCalledWith({
      runId: 'run9',
      itemId: 'lesson1',
      kind: 'lesson',
      force: false,
    });
    expect(await screen.findByText('Đã hoàn tác lần lưu này.')).toBeVisible();
    await user.click(screen.getByRole('link', { name: /Mở trang soạn bài học/ }));
    expect(await screen.findByText('Trang soạn bài học')).toBeVisible();
    expect(screen.getByTestId('where')).toHaveTextContent('/admin/spaces/sp1/lesson/lesson1');
  }, 20_000);

  it('ảnh trùng tên là ảnh riêng của bài khác → không tính là có, không cho tải trùng tên', async () => {
    m.assets = [{ name: 'so-do.webp', item_id: 'bai-khac' }];
    const user = userEvent.setup();
    renderAt('/admin/import?item=lesson1&step=paste');
    await pasteBatch(user, batch1);
    await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
    const assets = screen.getByRole('list', { name: 'Ảnh trong bài' });
    expect(within(assets).getByText(/ảnh riêng của bài khác/)).toBeVisible();
    expect(within(assets).queryByRole('button', { name: /Tải ảnh lên/ })).toBeNull();
  });

  it('ảnh của chính bài đích hoặc dùng chung → đủ ảnh', async () => {
    m.assets = [{ name: 'so-do.webp', item_id: 'lesson1' }];
    const user = userEvent.setup();
    renderAt('/admin/import?item=lesson1&step=paste');
    await pasteBatch(user, batch1);
    await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
    expect(screen.getByText('Đủ cả 1 ảnh bài học gọi tới.')).toBeVisible();
  });

  it('lỗi SVLF chặn bước Lưu', async () => {
    const user = userEvent.setup();
    renderAt('/admin/import?item=lesson1&step=paste');
    await pasteBatch(
      user,
      batch('## Mục\n\nNội dung.', 'HẾT', FM.replace('title: Biểu diễn dữ liệu\n', '')),
    );
    await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
    expect(screen.getByText('Còn 1 lỗi phải sửa trước khi lưu.')).toBeVisible();
    expect(screen.getByText('Thiếu Tiêu đề.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Tiếp: Xem trước' })).toBeDisabled();
  });

  it('lô sau khác front matter lô 1 → cảnh báo, vẫn lưu theo lô 1', async () => {
    const user = userEvent.setup();
    renderAt('/admin/import?item=lesson1&step=paste');
    await pasteBatch(user, batch1);
    await pasteBatch(
      user,
      batch('## Hệ thập lục phân\n\nCơ số 16.', 'HẾT', FM.replace('Biểu diễn dữ liệu', 'Tên khác')),
    );
    await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
    expect(screen.getByText(/front matter/i)).toBeVisible();
    expect(screen.getByText('Biểu diễn dữ liệu')).toBeVisible();
  });

  it('bài đích đã có nội dung → phải gõ đường dẫn để xác nhận thay', async () => {
    m.lessonBody = '## Nội dung cũ';
    const user = userEvent.setup();
    renderAt('/admin/import?item=lesson1&step=paste');
    await pasteBatch(user, batch2);
    await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
    await user.click(screen.getByRole('button', { name: 'Tiếp: Xem trước' }));
    await user.click(await screen.findByRole('button', { name: 'Tiếp: Lưu' }, { timeout: 5000 }));
    await user.click(screen.getByRole('button', { name: 'Lưu bài học' }));

    const dialog = screen.getByRole('dialog', { name: 'Thay nội dung bài học?' });
    const confirm = within(dialog).getByRole('button', { name: 'Thay nội dung' });
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByRole('textbox'), 'bieu-dien');
    await user.click(confirm);
    expect(m.importLesson).toHaveBeenCalledWith(expect.objectContaining({ itemId: 'lesson1' }));
  }, 20_000);

  it('chưa chọn mẫu: nhận ra SVLF từ chữ đã dán; lưu vào bài mới trong không gian', async () => {
    const user = userEvent.setup();
    renderAt('/admin/import?space=sp1&step=paste');
    await pasteBatch(user, batch2);
    await user.click(screen.getByRole('button', { name: 'Tiếp: Kiểm tra' }));
    expect(screen.getByText('Đọc được bài học, không có lỗi.')).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Tiếp: Xem trước' }));
    await user.click(await screen.findByRole('button', { name: 'Tiếp: Lưu' }, { timeout: 5000 }));

    expect(screen.getByLabelText(/Tiêu đề/)).toHaveValue('Biểu diễn dữ liệu');
    expect(screen.getByLabelText(/Đường dẫn/)).toHaveValue('bieu-dien-du-lieu');
    await user.click(screen.getByRole('button', { name: 'Lưu bài học' }));

    expect(m.createLesson).toHaveBeenCalledWith({
      title: 'Biểu diễn dữ liệu',
      slug: 'bieu-dien-du-lieu',
      group_label: null,
    });
    expect(m.importLesson).toHaveBeenCalledWith({
      itemId: 'newlesson',
      input: expect.objectContaining({ title: 'Biểu diễn dữ liệu' }) as unknown,
      source: { via: 'ai-paste' },
    });
    await user.click(await screen.findByRole('link', { name: /Mở trang soạn bài học/ }));
    expect(await screen.findByText('Trang soạn bài học')).toBeVisible();
    expect(screen.getByTestId('where')).toHaveTextContent('/admin/spaces/sp1/lesson/newlesson');
  }, 20_000);
});
