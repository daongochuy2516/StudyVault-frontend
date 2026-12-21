import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GuestImportPayload, ImportGuestResult } from '../../api/progress';
import { ToastProvider } from '../../components/ui';
import { loadProgress, PROGRESS_KEY, sessionKey } from '../quiz/engine';
import { GUEST_PROGRESS_CHANGED } from '../quiz/storage';
import { GuestMergePrompt } from './GuestMergePrompt';

const h = vi.hoisted(() => ({
  account: { userId: 'u1' } as { userId: string } | null,
  importGuest: vi.fn<(p: GuestImportPayload) => Promise<ImportGuestResult>>(),
}));

vi.mock('../../auth/AuthContext', () => ({ useAccountIdentity: () => h.account }));
vi.mock('../../api/progress', () => ({
  useImportGuestProgress: () => ({ mutateAsync: h.importGuest }),
}));

const QUIZ = '11111111-1111-4111-8111-111111111111';
const Q1 = '22222222-2222-4222-8222-222222222221';
const Q2 = '22222222-2222-4222-8222-222222222222';
const Q3 = '22222222-2222-4222-8222-222222222223';
const LOCKED = '33333333-3333-4333-8333-333333333333';
const PREFS = {
  mode: 'exam',
  count: 20,
  timeMin: 15,
  shuffleQuestions: false,
  shuffleOptions: true,
};

function seed(wrong: Record<string, string[]>) {
  localStorage.setItem(PROGRESS_KEY, JSON.stringify({ version: 1, wrong, prefs: PREFS }));
}

function renderPrompt() {
  return render(
    <ToastProvider>
      <GuestMergePrompt />
    </ToastProvider>,
  );
}

describe('GuestMergePrompt', () => {
  beforeEach(() => {
    localStorage.clear();
    h.account = { userId: 'u1' };
    h.importGuest.mockReset();
    h.importGuest.mockImplementation((p) =>
      Promise.resolve({
        wrong_added: 2,
        flagged_added: 0,
        skipped_quizzes: 0,
        skipped_ids: 0,
        imported_quiz_ids: p.quizzes.map((q) => q.quiz_id),
      }),
    );
  });

  it('không có câu sai của khách thì không hỏi', () => {
    renderPrompt();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('khách không hỏi (chưa đăng nhập)', () => {
    seed({ [QUIZ]: [Q1] });
    h.account = null;
    renderPrompt();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('đồng ý: đưa lên tài khoản, xoá câu sai của khách, giữ tuỳ chọn và phiên dở', async () => {
    const user = userEvent.setup();
    seed({ [QUIZ]: [Q1, Q2] });
    localStorage.setItem(sessionKey(QUIZ), '{"giữ":true}');
    const changed = vi.fn<() => void>();
    window.addEventListener(GUEST_PROGRESS_CHANGED, changed);
    renderPrompt();

    const dialog = await screen.findByRole('dialog', { name: 'Đưa câu sai lên tài khoản?' });
    expect(dialog).toHaveTextContent('đang lưu 2 câu sai');
    await user.click(screen.getByRole('button', { name: 'Đưa lên tài khoản' }));

    await waitFor(() => expect(h.importGuest).toHaveBeenCalledTimes(1));
    expect(h.importGuest).toHaveBeenCalledWith({ quizzes: [{ quiz_id: QUIZ, wrong: [Q1, Q2] }] });
    expect(await screen.findByText('Đã đưa 2 câu sai lên tài khoản.')).toBeVisible();
    const after = loadProgress(localStorage);
    expect(after.wrong).toEqual({});
    expect(after.prefs).toMatchObject({ mode: 'exam', count: 20 });
    expect(localStorage.getItem(sessionKey(QUIZ))).toBe('{"giữ":true}');
    expect(changed).toHaveBeenCalled();
    window.removeEventListener(GUEST_PROGRESS_CHANGED, changed);
  });

  it('quiz tài khoản chưa xem được bị server bỏ qua: giữ câu sai của quiz đó trên trình duyệt', async () => {
    const user = userEvent.setup();
    seed({ [QUIZ]: [Q1], [LOCKED]: [Q2, Q3] });
    h.importGuest.mockResolvedValueOnce({
      wrong_added: 1,
      flagged_added: 0,
      skipped_quizzes: 1,
      skipped_ids: 0,
      imported_quiz_ids: [QUIZ],
    });
    const first = renderPrompt();
    expect(await screen.findByRole('dialog')).toHaveTextContent('đang lưu 3 câu sai');
    await user.click(screen.getByRole('button', { name: 'Đưa lên tài khoản' }));

    expect(await screen.findByText('Đã đưa 1 câu sai lên tài khoản.')).toBeVisible();
    expect(screen.getByText(/Giữ lại 2 câu sai trên trình duyệt này/)).toBeVisible();
    expect(loadProgress(localStorage).wrong).toEqual({ [LOCKED]: [Q2, Q3] });
    first.unmount();

    // Lần sau không hỏi lại với đúng phần còn lại đó.
    renderPrompt();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('id không còn thuộc quiz không tính vào số câu đã đưa lên', async () => {
    const user = userEvent.setup();
    seed({ [QUIZ]: [Q1, Q2] });
    h.importGuest.mockResolvedValueOnce({
      wrong_added: 1,
      flagged_added: 0,
      skipped_quizzes: 0,
      skipped_ids: 1,
      imported_quiz_ids: [QUIZ],
    });
    renderPrompt();
    await user.click(await screen.findByRole('button', { name: 'Đưa lên tài khoản' }));
    expect(await screen.findByText('Đã đưa 1 câu sai lên tài khoản.')).toBeVisible();
    expect(loadProgress(localStorage).wrong).toEqual({});
  });

  it('lỗi thì báo, giữ dữ liệu khách và hộp thoại để thử lại', async () => {
    const user = userEvent.setup();
    seed({ [QUIZ]: [Q1] });
    h.importGuest.mockRejectedValueOnce(new Error('mạng'));
    renderPrompt();
    await user.click(await screen.findByRole('button', { name: 'Đưa lên tài khoản' }));
    expect(await screen.findByText('Chưa đưa lên được. Thử lại sau.')).toBeVisible();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(loadProgress(localStorage).wrong).toEqual({ [QUIZ]: [Q1] });
  });

  it('"Để sau": không hỏi lại với cùng dữ liệu; dữ liệu đổi thì hỏi lại', async () => {
    const user = userEvent.setup();
    seed({ [QUIZ]: [Q1] });
    const first = renderPrompt();
    await user.click(await screen.findByRole('button', { name: 'Để sau' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(h.importGuest).not.toHaveBeenCalled();
    first.unmount();

    const second = renderPrompt();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    second.unmount();

    seed({ [QUIZ]: [Q1, Q2] });
    renderPrompt();
    expect(await screen.findByRole('dialog')).toHaveTextContent('đang lưu 2 câu sai');
  });
});
