import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../../components/ui';
import type { QuizSettings } from '../../quiz/types';
import { SettingsTab } from './SettingsTab';

const m = vi.hoisted(() => ({
  saveSettings: vi.fn<(s: unknown) => Promise<unknown>>(),
}));

vi.mock('../../../api/quizzes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/quizzes')>();
  const { fakeMutation: fake } = await import('./testing');
  return { ...actual, useQuizMutations: () => ({ saveSettings: fake(m.saveSettings) }) };
});

const base: QuizSettings = {
  modes: ['practice', 'exam'],
  defaultTimeMin: 30,
  defaultCount: null,
  showExplanationInExam: false,
};

function renderTab(settings: QuizSettings = base) {
  return render(
    <ToastProvider>
      <SettingsTab itemId="item1" settings={settings} />
    </ToastProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  m.saveSettings.mockImplementation((s) => Promise.resolve(s));
});

describe('SettingsTab', () => {
  it('lưu thời gian và số câu đã sửa', async () => {
    const user = userEvent.setup();
    renderTab();
    const save = screen.getByRole('button', { name: 'Lưu thay đổi' });
    expect(save).toBeDisabled();
    const time = screen.getByLabelText(/Thời gian mặc định/);
    await user.clear(time);
    await user.type(time, '45');
    await user.type(screen.getByLabelText(/Số câu mặc định/), '40');
    await user.click(save);
    expect(m.saveSettings).toHaveBeenCalledWith({
      modes: ['practice', 'exam'],
      defaultTimeMin: 45,
      defaultCount: 40,
      showExplanationInExam: false,
    });
  });

  it('"030" bằng 30 phút: không tính là thay đổi', async () => {
    const user = userEvent.setup();
    renderTab();
    const time = screen.getByLabelText(/Thời gian mặc định/);
    await user.clear(time);
    await user.type(time, '030');
    expect(screen.getByRole('button', { name: 'Lưu thay đổi' })).toBeDisabled();
  });

  it('phải bật ít nhất một chế độ', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.click(screen.getByRole('checkbox', { name: /Luyện tập/ }));
    await user.click(screen.getByRole('checkbox', { name: /Thi thử/ }));
    expect(screen.getByText('Bật ít nhất một chế độ.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Lưu thay đổi' })).toBeDisabled();
  });

  it('giá trị ngoài khoảng bị chặn', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.type(screen.getByLabelText(/Số câu mặc định/), '5000');
    expect(screen.getByText('Nhập số từ 1 đến 2000, hoặc bỏ trống.')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Lưu thay đổi' })).toBeDisabled();
  });

  it('công tắc giải thích khi xem lại bài thi thử: nói rõ tác dụng và lưu được', async () => {
    const user = userEvent.setup();
    renderTab();
    const toggle = screen.getByRole('switch', { name: 'Hiện giải thích khi xem lại bài thi thử' });
    expect(toggle).toHaveAccessibleDescription(/chỉ thấy đúng \/ sai và đáp án đúng/);
    expect(toggle).toHaveAccessibleDescription(/Luyện tập và Kho đáp án luôn hiện giải thích/);
    await user.click(toggle);
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    expect(m.saveSettings).toHaveBeenCalledWith({
      modes: ['practice', 'exam'],
      defaultTimeMin: 30,
      defaultCount: null,
      showExplanationInExam: true,
    });
  });
});
