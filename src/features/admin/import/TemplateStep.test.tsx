import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../../components/ui';
import { AGENT_PREAMBLE } from '../../../ai/onboarding';
import { PromptStep } from './PromptStep';
import { TemplateStep, choiceLinks } from './TemplateStep';

vi.mock('../../../api/prompts', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/prompts')>();
  return {
    ...actual,
    usePromptOverrides: () => ({ data: [], isPending: false, fetchStatus: 'idle' }),
  };
});

describe('TemplateStep: ô lựa chọn', () => {
  it('dán ngay, PDF để đọc, đề thi PDF, trang AI của bạn', async () => {
    const onSkip = vi.fn<() => void>();
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <TemplateStep
          selected={null}
          onSelect={vi.fn<(id: string) => void>()}
          onSkipToPaste={onSkip}
        />
      </MemoryRouter>,
    );
    await user.click(screen.getByRole('button', { name: /Đã có JSON \/ Markdown/ }));
    expect(onSkip).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('link', { name: /Tải PDF lên để đọc/ })).toHaveAttribute(
      'href',
      '/admin/spaces',
    );
    expect(screen.getByRole('link', { name: /Đề thi PDF \+ đáp án/ })).toHaveAttribute(
      'href',
      '/admin/import/paper',
    );
    expect(screen.getByRole('link', { name: 'Mở Hướng dẫn AI của bạn' })).toHaveAttribute(
      'href',
      '/admin/agent',
    );
    // Lối cũ vẫn còn (e2e dùng).
    expect(screen.getByRole('button', { name: 'Dán kết quả ngay' })).toBeInTheDocument();
  });
});

describe('TemplateStep: ô lựa chọn theo phạm vi wizard', () => {
  function renderAt(url: string) {
    render(
      <MemoryRouter initialEntries={[url]}>
        <TemplateStep
          selected={null}
          onSelect={vi.fn<(id: string) => void>()}
          onSkipToPaste={vi.fn<() => void>()}
        />
      </MemoryRouter>,
    );
  }

  it('mở cho một không gian: ô PDF sang tab Mục, ô đề thi mang ?space=', () => {
    renderAt('/admin/import?space=sp-1');
    expect(screen.getByRole('link', { name: /Tải PDF lên để đọc/ })).toHaveAttribute(
      'href',
      '/admin/spaces/sp-1?tab=items',
    );
    expect(screen.getByRole('link', { name: /Đề thi PDF \+ đáp án/ })).toHaveAttribute(
      'href',
      '/admin/import/paper?space=sp-1',
    );
  });

  it('mở cho một mục có sẵn: ẩn hai ô PDF, vẫn dán được', () => {
    renderAt('/admin/import?item=it-1');
    expect(screen.queryByRole('link', { name: /Tải PDF lên để đọc/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Đề thi PDF \+ đáp án/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Đã có JSON \/ Markdown/ })).toBeInTheDocument();
  });
});

describe('choiceLinks', () => {
  it('không phạm vi / không gian / mục', () => {
    expect(choiceLinks(null)).toEqual({ pdf: '/admin/spaces', paper: '/admin/import/paper' });
    expect(choiceLinks({ kind: 'space', id: 'a' })).toEqual({
      pdf: '/admin/spaces/a?tab=items',
      paper: '/admin/import/paper?space=a',
    });
    expect(choiceLinks({ kind: 'item', id: 'b' })).toBeNull();
  });
});

describe('PromptStep', () => {
  it('prompt hiện và copy có lời dặn chung ở đầu', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <ToastProvider>
          <PromptStep prompt="THÂN MẪU" attachHint="Đính kèm đề." batchSize={80} />
        </ToastProvider>
      </MemoryRouter>,
    );
    const box = screen.getByLabelText<HTMLTextAreaElement>('Prompt (chỉ đọc)');
    expect(box.value).toBe(`${AGENT_PREAMBLE}\n\nTHÂN MẪU`);
    await user.click(screen.getByRole('button', { name: 'Copy prompt' }));
    expect(await navigator.clipboard.readText()).toBe(box.value);
    expect(screen.getByRole('link', { name: 'Mở Hướng dẫn AI của bạn' })).toHaveAttribute(
      'href',
      '/admin/agent',
    );
  });
});
