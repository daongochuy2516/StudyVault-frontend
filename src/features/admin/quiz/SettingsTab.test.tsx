import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastProvider } from '../../../components/ui';
import type { QuizSettings } from '../../quiz/types';
import { SettingsTab, accountsOnlyPatch } from './SettingsTab';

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

const save = () => screen.getByRole('button', { name: 'Lưu thay đổi' });
const radio = (name: RegExp) => screen.getByRole('radio', { name });
const accountsSwitch = () => screen.queryByRole('switch', { name: 'Chỉ tài khoản được thi' });
const revealSwitch = () =>
  screen.getByRole('switch', { name: 'Sau khi nộp bài thi: cho xem đáp án và giải thích' });

beforeEach(() => {
  vi.clearAllMocks();
  m.saveSettings.mockImplementation((s) => Promise.resolve(s));
});

describe('SettingsTab', () => {
  it('lưu thời gian và số câu đã sửa', async () => {
    const user = userEvent.setup();
    renderTab();
    expect(save()).toBeDisabled();
    const time = screen.getByLabelText(/Thời gian mặc định/);
    await user.clear(time);
    await user.type(time, '45');
    await user.type(screen.getByLabelText(/Số câu mặc định/), '40');
    await user.click(save());
    expect(m.saveSettings).toHaveBeenCalledWith({
      modes: ['practice', 'exam'],
      defaultTimeMin: 45,
      defaultCount: 40,
      showExplanationInExam: false,
      // Trùng mặc định của "cả hai": gửi null (bỏ khoá), không ghim false.
      examAccountsOnly: null,
      openBank: false,
      timeLocked: false,
    });
  });

  it('"030" bằng 30 phút: không tính là thay đổi', async () => {
    const user = userEvent.setup();
    renderTab();
    const time = screen.getByLabelText(/Thời gian mặc định/);
    await user.clear(time);
    await user.type(time, '030');
    expect(save()).toBeDisabled();
  });

  it('giá trị ngoài khoảng bị chặn', async () => {
    const user = userEvent.setup();
    renderTab();
    await user.type(screen.getByLabelText(/Số câu mặc định/), '5000');
    expect(screen.getByText('Nhập số từ 1 đến 2000, hoặc bỏ trống.')).toBeVisible();
    expect(save()).toBeDisabled();
  });

  describe('chế độ của quiz (radio ↔ modes)', () => {
    it('modes → radio được chọn', () => {
      const { unmount } = renderTab();
      expect(radio(/^Cả hai/)).toHaveAttribute('aria-checked', 'true');
      unmount();
      renderTab({ ...base, modes: ['exam'] });
      expect(radio(/^Chỉ thi thử/)).toHaveAttribute('aria-checked', 'true');
      expect(radio(/^Cả hai/)).toHaveAttribute('aria-checked', 'false');
    });

    it('chỉ luyện tập: modes [practice], công tắc lời giải khoá, không có "Chỉ tài khoản"', async () => {
      const user = userEvent.setup();
      renderTab();
      await user.click(radio(/^Chỉ luyện tập/));
      expect(revealSwitch()).toBeDisabled();
      expect(revealSwitch()).toHaveAccessibleDescription(/không có thi thử/);
      expect(accountsSwitch()).toBeNull();
      await user.click(save());
      // Quiz không có thi: xoá examAccountsOnly cũ (null).
      expect(m.saveSettings).toHaveBeenCalledWith({
        modes: ['practice'],
        defaultTimeMin: 30,
        defaultCount: null,
        showExplanationInExam: false,
        examAccountsOnly: null,
        openBank: false,
        timeLocked: false,
      });
    });

    it('chỉ thi thử: modes [exam], mặc định chỉ tài khoản được thi (chủ dự án 2026-12-21)', async () => {
      const user = userEvent.setup();
      renderTab();
      expect(accountsSwitch()).toHaveAttribute('aria-checked', 'false');
      await user.click(radio(/^Chỉ thi thử/));
      expect(accountsSwitch()).toHaveAttribute('aria-checked', 'true');
      await user.click(save());
      expect(m.saveSettings).toHaveBeenCalledWith({
        modes: ['exam'],
        defaultTimeMin: 30,
        defaultCount: null,
        showExplanationInExam: false,
        // Trùng mặc định của chỉ thi (chỉ tài khoản): không ghi rõ, server suy ra.
        examAccountsOnly: null,
        openBank: false,
        timeLocked: false,
      });
    });

    it('quiz "cả hai" đã lỡ ghim false: lưu lại thì gửi null để bỏ ghim', async () => {
      // Hồi quy: ghim false làm quiz đổi sang chỉ thi bằng đường khác (đề PDF, SQL) vẫn mở cho khách.
      const user = userEvent.setup();
      renderTab({ ...base, examAccountsOnly: false });
      expect(accountsSwitch()).toHaveAttribute('aria-checked', 'false');
      await user.type(screen.getByLabelText(/Số câu mặc định/), '10');
      await user.click(save());
      expect(m.saveSettings).toHaveBeenCalledWith(
        expect.objectContaining({ modes: ['practice', 'exam'], examAccountsOnly: null }),
      );
    });

    it('quiz "cả hai" người soạn bật chỉ tài khoản: lưu true', async () => {
      const user = userEvent.setup();
      renderTab();
      await user.click(accountsSwitch()!);
      await user.click(save());
      expect(m.saveSettings).toHaveBeenCalledWith(
        expect.objectContaining({ modes: ['practice', 'exam'], examAccountsOnly: true }),
      );
    });

    it('quiz chỉ luyện tập còn khoá cũ: lưu thì xoá khoá (null)', async () => {
      const user = userEvent.setup();
      renderTab({ ...base, modes: ['practice'], examAccountsOnly: false });
      expect(accountsSwitch()).toBeNull();
      await user.type(screen.getByLabelText(/Số câu mặc định/), '10');
      await user.click(save());
      expect(m.saveSettings).toHaveBeenCalledWith(
        expect.objectContaining({ modes: ['practice'], examAccountsOnly: null }),
      );
    });

    it('người soạn mở quiz chỉ thi cho khách: lưu examAccountsOnly false', async () => {
      const user = userEvent.setup();
      renderTab({ ...base, modes: ['exam'] });
      // Settings không ghi rõ → suy theo chế độ (chỉ thi → chỉ tài khoản).
      expect(accountsSwitch()).toHaveAttribute('aria-checked', 'true');
      await user.click(accountsSwitch()!);
      await user.click(save());
      expect(m.saveSettings).toHaveBeenCalledWith(
        expect.objectContaining({ modes: ['exam'], examAccountsOnly: false }),
      );
    });

    it('đã tự bấm công tắc thì đổi chế độ không ghi đè lựa chọn', async () => {
      const user = userEvent.setup();
      renderTab();
      await user.click(accountsSwitch()!);
      expect(accountsSwitch()).toHaveAttribute('aria-checked', 'true');
      await user.click(radio(/^Chỉ thi thử/));
      await user.click(radio(/^Cả hai/));
      expect(accountsSwitch()).toHaveAttribute('aria-checked', 'true');
    });

    it('giá trị ghi rõ trên server được giữ khi quay lại chế độ ban đầu', async () => {
      const user = userEvent.setup();
      renderTab({ ...base, modes: ['exam'], examAccountsOnly: false });
      expect(accountsSwitch()).toHaveAttribute('aria-checked', 'false');
      await user.click(radio(/^Cả hai/));
      await user.click(radio(/^Chỉ thi thử/));
      expect(accountsSwitch()).toHaveAttribute('aria-checked', 'false');
      expect(save()).toBeDisabled();
    });

    it('cả hai: có ghi chú đáp án lộ qua luyện tập; chế độ khác thì không', async () => {
      const user = userEvent.setup();
      renderTab();
      expect(screen.getByRole('note')).toHaveTextContent(/qua chế độ Luyện tập/);
      await user.click(radio(/^Chỉ luyện tập/));
      expect(screen.queryByRole('note')).toBeNull();
    });

    it('quiz từng cho luyện tập đổi sang chỉ thi: báo đáp án đã gửi không thu hồi được', async () => {
      const user = userEvent.setup();
      const { unmount } = renderTab();
      await user.click(radio(/^Chỉ thi thử/));
      const note = screen.getByRole('note');
      expect(note).toHaveTextContent(/không thu hồi được/);
      expect(note).toHaveTextContent(/tạo quiz mới/);
      unmount();
      // Quiz vốn chỉ thi thì không cần báo.
      renderTab({ ...base, modes: ['exam'] });
      expect(screen.queryByRole('note')).toBeNull();
    });

    it('đổi rồi đổi lại như cũ: hết "chưa lưu"; Bỏ thay đổi trả về ban đầu', async () => {
      const user = userEvent.setup();
      renderTab();
      await user.click(radio(/^Chỉ luyện tập/));
      expect(save()).toBeEnabled();
      await user.click(radio(/^Cả hai/));
      expect(save()).toBeDisabled();
      await user.click(radio(/^Chỉ thi thử/));
      await user.click(screen.getByRole('button', { name: 'Bỏ thay đổi' }));
      expect(radio(/^Cả hai/)).toHaveAttribute('aria-checked', 'true');
    });
  });

  it('công tắc đáp án sau khi nộp: nói rõ mọi câu của lần nộp, kể cả câu bỏ trống; lưu được', async () => {
    const user = userEvent.setup();
    renderTab();
    const toggle = revealSwitch();
    expect(toggle).toBeEnabled();
    expect(toggle).toHaveAccessibleDescription(/mọi câu trong lần nộp, kể cả câu bỏ trống/);
    expect(toggle).toHaveAccessibleDescription(/chỉ thấy điểm và lựa chọn của mình/);
    await user.click(toggle);
    await user.click(save());
    expect(m.saveSettings).toHaveBeenCalledWith({
      modes: ['practice', 'exam'],
      defaultTimeMin: 30,
      defaultCount: null,
      showExplanationInExam: true,
      examAccountsOnly: null,
      openBank: false,
      timeLocked: false,
    });
  });

  it('công tắc mở toàn bộ kho đáp án: chỉ quiz cả hai chỉnh được, lưu openBank', async () => {
    const user = userEvent.setup();
    renderTab();
    const toggle = screen.getByRole('switch', { name: 'Cho người học xem toàn bộ kho đáp án' });
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    await user.click(toggle);
    await user.click(save());
    expect(m.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ openBank: true }));

    await user.click(screen.getByRole('radio', { name: /^Chỉ thi thử/ }));
    expect(toggle).toBeDisabled();
    expect(toggle).toHaveAttribute('aria-checked', 'false');
    await user.click(save());
    expect(m.saveSettings).toHaveBeenLastCalledWith(
      expect.objectContaining({ modes: ['exam'], openBank: false }),
    );

    await user.click(screen.getByRole('radio', { name: /^Chỉ luyện tập/ }));
    expect(toggle).toBeDisabled();
    expect(toggle).toHaveAttribute('aria-checked', 'true');
  });

  it('nói rõ tắt lại không thu hồi đáp án đã xem; giới hạn khách ghi chung theo mạng', () => {
    renderTab();
    expect(revealSwitch()).toHaveAccessibleDescription(/không thu hồi được/);
    expect(accountsSwitch()).toHaveAccessibleDescription(/giới hạn số lần thi theo mạng/);
    expect(accountsSwitch()).toHaveAccessibleDescription(/10 bài thi trong 24 giờ/);
    expect(accountsSwitch()).toHaveAccessibleDescription(/giữ 12 giờ/);
  });
});

describe('accountsOnlyPatch', () => {
  it('trùng mặc định của chế độ thì null (bỏ khoá); khác thì ghi rõ', () => {
    expect(accountsOnlyPatch('both', false)).toBeNull();
    expect(accountsOnlyPatch('both', true)).toBe(true);
    expect(accountsOnlyPatch('exam', true)).toBeNull();
    expect(accountsOnlyPatch('exam', false)).toBe(false);
  });

  it('chỉ luyện tập luôn null', () => {
    expect(accountsOnlyPatch('practice', true)).toBeNull();
    expect(accountsOnlyPatch('practice', false)).toBeNull();
  });
});

describe('Thời gian thi: tự chọn / cố định (D-68)', () => {
  it('chọn Cố định: lưu timeLocked cùng số phút', async () => {
    const user = userEvent.setup();
    renderTab();
    expect(radio(/^Người học tự chọn/)).toHaveAttribute('aria-checked', 'true');
    await user.click(radio(/^Cố định/));
    const minutes = screen.getByLabelText(/Số phút làm bài/);
    expect(minutes).toHaveValue('30');
    await user.clear(minutes);
    await user.type(minutes, '50');
    await user.click(save());
    expect(m.saveSettings).toHaveBeenCalledWith(
      expect.objectContaining({ timeLocked: true, defaultTimeMin: 50 }),
    );
  });

  it('Cố định phải có số phút', async () => {
    const user = userEvent.setup();
    renderTab({ ...base, defaultTimeMin: null });
    await user.click(radio(/^Cố định/));
    expect(screen.getByText('Nhập số phút từ 1 đến 600.')).toBeVisible();
    expect(save()).toBeDisabled();
    await user.type(screen.getByLabelText(/Số phút làm bài/), '60');
    expect(save()).toBeEnabled();
  });

  it('đang cố định, đổi lại Người học tự chọn: lưu timeLocked false', async () => {
    const user = userEvent.setup();
    renderTab({ ...base, timeLocked: true });
    expect(radio(/^Cố định/)).toHaveAttribute('aria-checked', 'true');
    expect(save()).toBeDisabled();
    await user.click(radio(/^Người học tự chọn/));
    await user.click(save());
    expect(m.saveSettings).toHaveBeenCalledWith(
      expect.objectContaining({ timeLocked: false, defaultTimeMin: 30 }),
    );
  });

  it('chỉ luyện tập: không có lựa chọn thời gian thi, lưu timeLocked false', async () => {
    const user = userEvent.setup();
    renderTab({ ...base, timeLocked: true });
    await user.click(radio(/^Chỉ luyện tập/));
    expect(screen.queryByRole('radio', { name: /^Cố định/ })).toBeNull();
    await user.click(save());
    expect(m.saveSettings).toHaveBeenCalledWith(expect.objectContaining({ timeLocked: false }));
  });
});
