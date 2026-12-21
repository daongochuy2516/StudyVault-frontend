import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { DeleteProgressResult } from '../../api/progress';
import { ToastProvider } from '../../components/ui';
import { AccountDataDialog } from './AccountDataDialog';
import { emptyProgress } from './engine';
import type { ProgressStore } from './progress/types';
import type { GuestProgressStore } from './storage';

const h = vi.hoisted(() => ({
  remove: vi.fn<(itemId: string | null) => Promise<DeleteProgressResult>>(),
}));
vi.mock('../../api/progress', () => ({
  useDeleteMyProgress: () => ({ mutateAsync: h.remove }),
}));

function store(): ProgressStore {
  return {
    kind: 'account',
    ready: true,
    error: null,
    wrongIds: ['q1', 'q2'],
    flaggedIds: [],
    supportsFlags: true,
    syncState: 'idle',
    reload: vi.fn<() => void>(),
    recordGraded: vi.fn<ProgressStore['recordGraded']>(),
    recordFinished: vi.fn<ProgressStore['recordFinished']>(),
    recordExamGraded: vi.fn<ProgressStore['recordExamGraded']>(),
    setFlag: vi.fn<ProgressStore['setFlag']>(),
    resetWrong: vi.fn<() => Promise<void>>().mockResolvedValue(undefined),
  };
}

function guest(): GuestProgressStore {
  return {
    progress: emptyProgress(),
    update: vi.fn<GuestProgressStore['update']>(),
    reload: vi.fn<() => void>(),
  };
}

function renderDialog(progress = store()) {
  render(
    <MemoryRouter>
      <ToastProvider>
        <AccountDataDialog
          open
          onClose={vi.fn<() => void>()}
          itemId="item-1"
          wrongCount={2}
          progress={progress}
          store={guest()}
          onPrefsReset={vi.fn<() => void>()}
        />
      </ToastProvider>
    </MemoryRouter>,
  );
  return progress;
}

describe('AccountDataDialog', () => {
  beforeEach(() => {
    h.remove.mockReset();
    h.remove.mockResolvedValue({ attempts: 1, question_stats: 2, lesson_progress: 0 });
  });

  it('nói rõ lưu trên tài khoản, admin xem được; có link sang /me và /help#du-lieu', () => {
    renderDialog();
    const dialog = screen.getByRole('dialog', { name: 'Dữ liệu của tôi' });
    expect(dialog).toHaveTextContent('Lưu trên tài khoản của bạn, đồng bộ mọi thiết bị.');
    expect(within(dialog).getByText('Quiz này: 2 câu từng làm sai.')).toBeVisible();
    expect(within(dialog).getByRole('link', { name: 'Xem toàn bộ tiến độ' })).toHaveAttribute(
      'href',
      '/me',
    );
    expect(within(dialog).getByRole('link', { name: 'Tìm hiểu thêm' })).toHaveAttribute(
      'href',
      '/help#du-lieu',
    );
  });

  it('xoá danh sách câu sai qua kho tiến độ', async () => {
    const user = userEvent.setup();
    const progress = renderDialog();
    await user.click(screen.getByRole('button', { name: 'Xoá danh sách câu sai' }));
    const confirm = screen.getByRole('dialog', { name: 'Xoá danh sách câu sai?' });
    await user.click(within(confirm).getByRole('button', { name: 'Xoá danh sách câu sai' }));
    await waitFor(() => expect(progress.resetWrong).toHaveBeenCalled());
    expect(await screen.findByText('Đã xoá danh sách câu sai.')).toBeVisible();
  });

  it('xoá tiến độ quiz này sau khi xác nhận', async () => {
    const user = userEvent.setup();
    renderDialog();
    await user.click(screen.getByRole('button', { name: 'Xoá tiến độ quiz này' }));
    const confirm = screen.getByRole('dialog', { name: 'Xoá tiến độ của quiz này?' });
    await user.click(within(confirm).getByRole('button', { name: 'Xoá tiến độ quiz này' }));
    await waitFor(() => expect(h.remove).toHaveBeenCalledWith('item-1'));
    expect(await screen.findByText('Đã xoá tiến độ của quiz này.')).toBeVisible();
  });
});
