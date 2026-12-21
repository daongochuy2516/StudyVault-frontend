import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { getTemplate, type PromptOverride } from '../../../ai';
import type { SavePromptOverrideInput } from '../../../api/prompts';
import { ToastProvider } from '../../../components/ui';
import PromptsPage, { checkMessages, promptStatus } from './PromptsPage';

const m = vi.hoisted(() => ({
  overrides: [] as PromptOverride[],
  save: vi.fn<(v: SavePromptOverrideInput) => Promise<PromptOverride>>(),
  remove: vi.fn<(id: string) => Promise<void>>(),
}));

vi.mock('../../../api/prompts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/prompts')>();
  const { fakeMutation: fake } = await import('../quiz/testing');
  return {
    ...actual,
    usePromptOverrides: () => ({
      data: m.overrides,
      isPending: false,
      isError: false,
      refetch: vi.fn<() => void>(),
    }),
    useSavePromptOverride: () => fake(m.save),
    useDeletePromptOverride: () => fake(m.remove),
  };
});

function renderAt(url: string) {
  const router = createMemoryRouter(
    [
      { path: '/admin/prompts', element: <PromptsPage /> },
      { path: '/admin', element: <p>Tổng quan</p> },
    ],
    { initialEntries: [url] },
  );
  render(
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>,
  );
  return router;
}

const extract = getTemplate('quiz-extract')!;

beforeEach(() => {
  vi.clearAllMocks();
  m.overrides = [];
  m.save.mockImplementation((v) =>
    Promise.resolve({ templateId: v.templateId, body: v.body, basedOnVersion: v.basedOnVersion }),
  );
  m.remove.mockResolvedValue(undefined);
});

describe('promptStatus / checkMessages', () => {
  it('trạng thái theo bản ghi đè', () => {
    expect(promptStatus(extract, undefined)).toBe('default');
    const ok = { templateId: extract.id, body: '{{SPEC_SVQF}}', basedOnVersion: extract.version };
    expect(promptStatus(extract, ok)).toBe('overridden');
    expect(promptStatus(extract, { ...ok, basedOnVersion: extract.version - 1 })).toBe('outdated');
    expect(promptStatus(extract, { ...ok, body: 'thiếu đặc tả' })).toBe('invalid');
  });

  it('thông báo lỗi chỗ trống', () => {
    expect(
      checkMessages({
        unknown: ['la'],
        missingRequired: 'SPEC_SVQF',
        empty: false,
        tooLong: false,
        ok: false,
      }),
    ).toEqual([
      'Chỗ trống không hợp lệ: {{la}}.',
      'Thiếu chỗ trống bắt buộc {{SPEC_SVQF}} (đặc tả định dạng).',
    ]);
  });
});

describe('PromptsPage', () => {
  it('liệt kê mẫu theo nhóm; mặc định chọn mẫu đầu, hiện thân mẫu trong code', () => {
    renderAt('/admin/prompts');
    const nav = screen.getByRole('navigation', { name: 'Các mẫu' });
    expect(within(nav).getByText('Mẫu câu hỏi (SVQF)')).toBeVisible();
    expect(within(nav).getByText('Mẫu bài học (SVLF)')).toBeVisible();
    expect(within(nav).getAllByRole('button')).toHaveLength(5);
    expect(within(nav).getAllByText('Mặc định')).toHaveLength(5);
    expect(screen.getByLabelText<HTMLTextAreaElement>('Nội dung mẫu').value).toBe(extract.body);
    expect(screen.getByRole('button', { name: 'Lưu bản sửa' })).toBeDisabled();
  });

  it('kiểm chỗ trống khi gõ: chỗ trống lạ / thiếu đặc tả chặn lưu', async () => {
    const user = userEvent.setup();
    renderAt('/admin/prompts?t=quiz-extract');
    const box = screen.getByLabelText('Nội dung mẫu');
    await user.clear(box);
    await user.type(box, 'Mới {{{{la}}');
    expect(screen.getByText('Chỗ trống không hợp lệ: {{la}}.')).toBeVisible();
    expect(screen.getByText(/Thiếu chỗ trống bắt buộc \{\{SPEC_SVQF\}\}/)).toBeVisible();
    expect(screen.getByRole('button', { name: 'Lưu bản sửa' })).toBeDisabled();
    expect(screen.getByText('Có thay đổi chưa lưu')).toBeVisible();
  });

  it('chèn chỗ trống, lưu gửi version của code', async () => {
    const user = userEvent.setup();
    renderAt('/admin/prompts?t=quiz-extract');
    const box = screen.getByLabelText('Nội dung mẫu');
    await user.clear(box);
    await user.type(box, 'Bản của tôi ');
    await user.click(screen.getByRole('button', { name: 'Chèn {{SPEC_SVQF}} vào vị trí con trỏ' }));
    expect(screen.getByLabelText<HTMLTextAreaElement>('Nội dung mẫu').value).toBe(
      'Bản của tôi {{SPEC_SVQF}}',
    );
    await user.click(screen.getByRole('button', { name: 'Lưu bản sửa' }));
    expect(m.save).toHaveBeenCalledWith({
      templateId: 'quiz-extract',
      body: 'Bản của tôi {{SPEC_SVQF}}',
      basedOnVersion: extract.version,
    });
    expect(await screen.findByText('Đã lưu mẫu.')).toBeVisible();
  });

  it('xem trước điền tuỳ chọn mặc định; so khác với bản trong code', async () => {
    m.overrides = [
      {
        templateId: 'quiz-generate',
        body: 'Soạn {{count}} câu.\n{{SPEC_SVQF}}',
        basedOnVersion: 4,
        updatedAt: '2026-12-01T08:00:00Z',
      },
    ];
    const user = userEvent.setup();
    const router = renderAt('/admin/prompts?t=quiz-generate');
    expect(screen.getByText(/Sửa lần cuối/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'Xem trước' }));
    expect(router.state.location.search).toContain('view=preview');
    const gen = getTemplate('quiz-generate')!;
    const count = gen.options.find((o) => o.key === 'count')!.default;
    expect(screen.getByText(new RegExp(`Soạn ${String(count)} câu\\.`))).toBeVisible();
    await user.click(screen.getByRole('button', { name: 'So với bản gốc' }));
    expect(screen.getByText(/^\+\d+ dòng · −\d+ dòng$/)).toBeVisible();
  });

  it('bản sửa cũ hơn code: cảnh báo, lưu lại được để ghi version mới; đặt lại mặc định', async () => {
    m.overrides = [{ templateId: 'quiz-extract', body: 'Cũ {{SPEC_SVQF}}', basedOnVersion: 1 }];
    const user = userEvent.setup();
    renderAt('/admin/prompts?t=quiz-extract');
    expect(
      screen.getByText(new RegExp(`đã lên v${extract.version}, bản sửa dựa trên v1`)),
    ).toBeVisible();
    expect(screen.getByRole('button', { name: 'Lưu bản sửa' })).toBeEnabled();
    await user.click(screen.getByRole('button', { name: 'Đặt lại mặc định' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Đặt lại' }));
    expect(m.remove).toHaveBeenCalledWith('quiz-extract');
  });

  it('bản sửa sai đang lưu: báo wizard đang dùng mặc định', () => {
    m.overrides = [{ templateId: 'quiz-extract', body: 'Thiếu đặc tả', basedOnVersion: 9 }];
    renderAt('/admin/prompts?t=quiz-extract');
    expect(screen.getByText(/wizard đang dùng bản mặc định/)).toBeVisible();
    expect(screen.getAllByText('Bản sửa lỗi').length).toBeGreaterThan(0);
  });

  it('mẫu không có', () => {
    renderAt('/admin/prompts?t=khong-co');
    expect(screen.getByText('Không có mẫu này.')).toBeVisible();
  });

  it('rời trang khi còn bản nháp: hỏi xác nhận', async () => {
    const user = userEvent.setup();
    const router = renderAt('/admin/prompts?t=quiz-extract');
    await user.type(screen.getByLabelText('Nội dung mẫu'), ' thêm');
    await act(() => router.navigate('/admin'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Bỏ thay đổi chưa lưu?')).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Bỏ thay đổi' }));
    expect(await screen.findByText('Tổng quan')).toBeVisible();
  });
});
