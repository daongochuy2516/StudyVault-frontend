import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AGENT_PREAMBLE, ONBOARDING_GOAL_IDS, type OnboardingGoalId } from '../../../ai/onboarding';
import type { PromptOverride } from '../../../ai';
import { ToastProvider } from '../../../components/ui';
import { t } from '../../../i18n/t';
import OnboardingPage from './OnboardingPage';
import { goalTitleKey } from './routes';

const m = vi.hoisted(() => ({
  overrides: [] as PromptOverride[],
  spaces: [] as { id: string; title: string; slug: string }[],
}));

vi.mock('../../../api/prompts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/prompts')>();
  return {
    ...actual,
    usePromptOverrides: () => ({ data: m.overrides, isPending: false, fetchStatus: 'idle' }),
  };
});

vi.mock('../../../api/spaces', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/spaces')>();
  return {
    ...actual,
    useAdminSpaces: () => ({ data: m.spaces, isPending: false }),
  };
});

function Where() {
  const loc = useLocation();
  return <p data-testid="where">{loc.pathname + loc.search}</p>;
}

function renderAt(url: string) {
  const router = createMemoryRouter(
    [
      { path: '/admin/agent', element: <OnboardingPage /> },
      { path: '*', element: <Where /> },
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

const title = (id: OnboardingGoalId) => t(goalTitleKey(id));
const promptBox = () => screen.getByLabelText<HTMLTextAreaElement>('Prompt (chỉ đọc)');

beforeEach(() => {
  m.overrides = [];
  m.spaces = [{ id: 'sp1', title: 'Triết học', slug: 'triet-hoc' }];
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('OnboardingPage', () => {
  it('chưa chọn mục tiêu: 8 thẻ, chưa có prompt', () => {
    renderAt('/admin/agent');
    for (const id of ONBOARDING_GOAL_IDS) {
      expect(screen.getByRole('button', { name: new RegExp(title(id)) })).toBeInTheDocument();
    }
    expect(screen.getByText('Chọn một việc ở trên để tạo prompt.')).toBeInTheDocument();
    expect(screen.queryByLabelText('Prompt (chỉ đọc)')).toBeNull();
  });

  it('chọn thẻ ghi ?goal= lên URL và hiện prompt có lời dặn chung', async () => {
    const user = userEvent.setup();
    const router = renderAt('/admin/agent');
    await user.click(screen.getByRole('button', { name: new RegExp(title('quiz-generate')) }));
    expect(router.state.location.search).toBe('?goal=quiz-generate');
    expect(
      screen.getByRole('button', { name: new RegExp(title('quiz-generate')), pressed: true }),
    ).toBeInTheDocument();
    expect(promptBox().value.startsWith(AGENT_PREAMBLE)).toBe(true);
  });

  it('?goal= lạ: như chưa chọn', () => {
    renderAt('/admin/agent?goal=khong-co');
    expect(screen.getByText('Chọn một việc ở trên để tạo prompt.')).toBeInTheDocument();
  });

  it.each(ONBOARDING_GOAL_IDS)('%s: Copy prompt chép đúng nội dung trong khung', async (id) => {
    const user = userEvent.setup();
    renderAt(`/admin/agent?goal=${id}`);
    await user.click(screen.getByRole('button', { name: 'Copy prompt' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Đã copy ✓' })).toBeVisible());
    expect(await navigator.clipboard.readText()).toBe(promptBox().value);
  });

  it('đổi tuỳ chọn thì prompt đổi; Về mặc định trả lại prompt cũ', async () => {
    const user = userEvent.setup();
    renderAt('/admin/agent?goal=quiz-generate');
    const before = promptBox().value;
    const count = screen.getByLabelText('Số câu');
    await user.clear(count);
    await user.type(count, '37');
    expect(promptBox().value).toContain('37');
    await user.click(screen.getByRole('button', { name: 'Về mặc định' }));
    expect(promptBox().value).toBe(before);
  });

  it('mục tiêu PDF đọc: không có ô "Loại file" / "Số câu"; có gợi ý khi AI không tạo được PDF', async () => {
    const user = userEvent.setup();
    const router = renderAt('/admin/agent?goal=pdf-reading');
    expect(screen.queryByText('Loại file')).toBeNull();
    expect(screen.queryByLabelText('Số câu của đề')).toBeNull();
    expect(promptBox().value).toContain('KHÔNG TẠO ĐƯỢC PDF');
    await user.click(
      screen.getByRole('link', { name: `Chuyển sang “${title('lesson-convert')}”` }),
    );
    expect(router.state.location.search).toBe('?goal=lesson-convert');
    expect(screen.queryByText('AI trả lời “KHÔNG TẠO ĐƯỢC PDF”?')).toBeNull();
  });

  it('mục tiêu wizard: nút bước tiếp mở wizard với mẫu đã chọn, ở bước Dán', async () => {
    const user = userEvent.setup();
    renderAt('/admin/agent?goal=lesson-solve-exam');
    await user.click(screen.getByRole('link', { name: 'Dán kết quả vào trình nhập' }));
    expect(screen.getByTestId('where')).toHaveTextContent(
      '/admin/import?template=lesson-solve-exam&step=paste',
    );
  });

  it.each(['paper-key', 'pdf-exam'] as const)('%s: mở trình nhập đề PDF', async (id) => {
    const user = userEvent.setup();
    renderAt(`/admin/agent?goal=${id}`);
    await user.click(screen.getByRole('link', { name: 'Mở trình nhập đề PDF' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/admin/import/paper');
  });

  it('pdf-reading: chọn không gian rồi mở tab Mục', async () => {
    const user = userEvent.setup();
    renderAt('/admin/agent?goal=pdf-reading');
    expect(screen.queryByRole('link', { name: 'Mở các mục của không gian' })).toBeNull();
    await user.click(screen.getByRole('combobox', { name: 'Không gian' }));
    await user.click(screen.getByRole('option', { name: /Triết học/ }));
    await user.click(screen.getByRole('link', { name: 'Mở các mục của không gian' }));
    expect(screen.getByTestId('where')).toHaveTextContent('/admin/spaces/sp1?tab=items');
  });

  it('bản admin sửa được dùng', () => {
    m.overrides = [
      {
        templateId: 'quiz-solve',
        body: 'GIẢI ĐỀ BẢN SỬA\n{{SPEC_SVQF}}',
        basedOnVersion: 1,
      },
    ];
    renderAt('/admin/agent?goal=quiz-solve');
    expect(promptBox().value).toContain('GIẢI ĐỀ BẢN SỬA');
  });

  it('tải prompt về thành file .md', async () => {
    const blobs: Blob[] = [];
    const realCreate = URL.createObjectURL;
    URL.createObjectURL = vi.fn<(b: Blob) => string>((b) => {
      blobs.push(b);
      return 'blob:x';
    });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    try {
      const user = userEvent.setup();
      renderAt('/admin/agent?goal=paper-key');
      await user.click(screen.getByRole('button', { name: 'Tải prompt (.md)' }));
      expect(blobs).toHaveLength(1);
      expect(await blobs[0]!.text()).toBe(promptBox().value);
      const a = click.mock.contexts[0] as HTMLAnchorElement;
      expect(a.download).toBe('studyvault-prompt-paper-key.md');
    } finally {
      URL.createObjectURL = realCreate;
    }
  });

  it('có nút tải file hướng dẫn chung và Skill', () => {
    renderAt('/admin/agent?goal=quiz-extract');
    const reuse = screen.getByRole('heading', { name: 'Dùng lâu dài' }).parentElement!;
    expect(within(reuse).getAllByRole('button')).toHaveLength(2);
  });
});
