import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { UnlockResult } from '../../api/access';
import { ApiError } from '../../api/errors';
import type { AccessSpace } from '../../api/spaces';
import { ToastProvider } from '../../components/ui';
import { t } from '../../i18n/t';
import { LockScreen } from './LockScreen';
import type { GateAccess } from './types';

const h = vi.hoisted(() => ({
  mutateAsync: vi.fn<(vars: unknown) => Promise<UnlockResult>>(),
  auth: { session: null as unknown, isAccount: false, isDisabled: false },
  captcha: false,
}));

vi.mock('../../api/access', () => ({
  useUnlockSpace: () => ({ mutateAsync: h.mutateAsync, isPending: false }),
}));

vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => h.auth,
}));

vi.mock('../../components/Turnstile', () => ({
  get isCaptchaEnabled() {
    return h.captcha;
  },
  // Giả lập widget: bấm nút là có token.
  Turnstile: ({ onToken }: { onToken: (t: string | null) => void }) => (
    <button type="button" onClick={() => onToken('tok')}>
      captcha
    </button>
  ),
}));

const baseSpace: AccessSpace = {
  id: 'space-1',
  slug: 'abc',
  title: 'Triết học Mác',
  description_md: 'Ôn **giữa kỳ**',
  cover_path: null,
  accent: 'indigo',
  icon: null,
  visibility: 'password',
  members_skip_password: false,
  listed: true,
  status: 'published',
  published_at: null,
};

function access(reason: GateAccess['reason'], space: Partial<AccessSpace> = {}): GateAccess {
  return { reason, can_view: false, space: { ...baseSpace, ...space } };
}

function renderLock(a: GateAccess, path = '/s/abc') {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <ToastProvider>
        <LockScreen access={a} />
      </ToastProvider>
    </MemoryRouter>,
  );
}

async function submitPassword(pw: string) {
  const user = userEvent.setup();
  if (pw) await user.type(screen.getByLabelText('Mật khẩu'), pw);
  await user.click(screen.getByRole('button', { name: 'Mở khoá' }));
  return user;
}

beforeEach(() => {
  h.mutateAsync.mockReset();
  h.auth = { session: null, isAccount: false, isDisabled: false };
  h.captcha = false;
});

describe('LockScreen · mật khẩu', () => {
  it('hiện tiêu đề và mô tả Markdown', async () => {
    renderLock(access('need_password'));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Triết học Mác');
    // Markdown tải lười (MarkdownView): đợi bản render thật thay chữ thô.
    expect((await screen.findByText('giữa kỳ', undefined, { timeout: 5000 })).tagName).toBe(
      'STRONG',
    );
  });

  it('bỏ trống thì báo lỗi ở ô, không gọi mở khoá', async () => {
    renderLock(access('need_password'));
    await submitPassword('');
    expect(screen.getByText('Nhập mật khẩu để mở khoá.')).toBeInTheDocument();
    expect(h.mutateAsync).not.toHaveBeenCalled();
  });

  it('sai mật khẩu: báo lỗi ở ô, kèm số lần còn lại khi ≤ 3', async () => {
    h.mutateAsync.mockResolvedValue({ ok: false, reason: 'wrong_password', remaining: 2 });
    renderLock(access('need_password'));
    await submitPassword('sai');
    expect(h.mutateAsync).toHaveBeenCalledWith({
      spaceId: 'space-1',
      password: 'sai',
      captchaToken: undefined,
    });
    expect(await screen.findByText('Mật khẩu không đúng. Còn 2 lần thử.')).toBeInTheDocument();
    expect(screen.getByLabelText('Mật khẩu')).toHaveAttribute('aria-invalid', 'true');
  });

  it('sai lần cuối: báo hết lượt, đưa con trỏ về ô mật khẩu', async () => {
    h.mutateAsync.mockResolvedValue({ ok: false, reason: 'wrong_password', remaining: 0 });
    renderLock(access('need_password'));
    await submitPassword('sai');
    expect(await screen.findByText(t('lock.wrongLast'))).toBeInTheDocument();
    expect(screen.getByLabelText('Mật khẩu')).toHaveFocus();
  });

  it('bị chặn mà thiếu retry_at: vẫn khoá nút và báo đợi 15 phút', async () => {
    h.mutateAsync.mockResolvedValue({ ok: false, reason: 'rate_limited' });
    renderLock(access('need_password'));
    await submitPassword('sai');
    expect(await screen.findByRole('alert')).toHaveTextContent('Thử lại sau 15 phút');
    expect(screen.getByRole('button', { name: 'Mở khoá' })).toBeDisabled();
  });

  it('tài khoản bị khoá thì không mời đăng nhập ở form mật khẩu', () => {
    h.auth = { session: {}, isAccount: false, isDisabled: true };
    renderLock(access('need_password', { members_skip_password: true }));
    expect(screen.getByText('Tài khoản của bạn đang bị khoá')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Đăng nhập' })).not.toBeInTheDocument();
  });

  it('sai mật khẩu còn nhiều lượt thì không nói số lượt', async () => {
    h.mutateAsync.mockResolvedValue({ ok: false, reason: 'wrong_password', remaining: 7 });
    renderLock(access('need_password'));
    await submitPassword('sai');
    expect(await screen.findByText('Mật khẩu không đúng.')).toBeInTheDocument();
  });

  it('bị chặn dồn: báo thử lại sau 15 phút và khoá nút', async () => {
    const retry = new Date(Date.now() + 15 * 60_000).toISOString();
    h.mutateAsync.mockResolvedValue({ ok: false, reason: 'rate_limited', retry_at: retry });
    renderLock(access('need_password'));
    await submitPassword('sai');
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Thử lại sau 15 phút');
    expect(screen.getByRole('button', { name: 'Mở khoá' })).toBeDisabled();
  });

  it('đúng mật khẩu: báo thành công bằng toast', async () => {
    h.mutateAsync.mockResolvedValue({ ok: true, reason: 'ok' });
    renderLock(access('need_password'));
    await submitPassword('dung');
    expect(await screen.findByText('Đã mở khoá. Chúc bạn học tốt!')).toBeInTheDocument();
  });

  it('lỗi mạng: toast thông điệp đã dịch', async () => {
    h.mutateAsync.mockRejectedValue(new ApiError('network'));
    renderLock(access('need_password'));
    await submitPassword('x');
    expect(await screen.findByText(t('error.network'))).toBeInTheDocument();
  });

  it('bật bỏ qua cho thành viên: khách thấy link đăng nhập quay lại đây', () => {
    renderLock(access('need_password', { members_skip_password: true }));
    expect(screen.getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute(
      'href',
      '/login?next=%2Fs%2Fabc',
    );
  });

  it('đã là tài khoản thì không hiện link đăng nhập', () => {
    h.auth = { session: {}, isAccount: true, isDisabled: false };
    renderLock(access('need_password', { members_skip_password: true }));
    expect(screen.queryByRole('link', { name: 'Đăng nhập' })).not.toBeInTheDocument();
  });

  it('CAPTCHA: chưa có phiên thì phải có token mới gửi, và gửi kèm token', async () => {
    h.captcha = true;
    h.mutateAsync.mockResolvedValue({ ok: false, reason: 'wrong_password', remaining: 9 });
    renderLock(access('need_password'));
    const user = await submitPassword('pw');
    expect(h.mutateAsync).not.toHaveBeenCalled();
    expect(await screen.findByText(/robot/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'captcha' }));
    await user.click(screen.getByRole('button', { name: 'Mở khoá' }));
    expect(h.mutateAsync).toHaveBeenCalledWith({
      spaceId: 'space-1',
      password: 'pw',
      captchaToken: 'tok',
    });
  });

  it('CAPTCHA: đã có phiên thì không cần widget', async () => {
    h.captcha = true;
    h.auth = { session: {}, isAccount: false, isDisabled: false };
    h.mutateAsync.mockResolvedValue({ ok: true, reason: 'ok' });
    renderLock(access('need_password'));
    expect(screen.queryByRole('button', { name: 'captcha' })).not.toBeInTheDocument();
    await submitPassword('pw');
    expect(h.mutateAsync).toHaveBeenCalledWith({
      spaceId: 'space-1',
      password: 'pw',
      captchaToken: undefined,
    });
  });
});

describe('LockScreen · thành viên', () => {
  it('cần đăng nhập: nút đăng nhập có next về trang đang xem', () => {
    renderLock(access('need_login', { visibility: 'members' }), '/s/abc/bai-1');
    expect(screen.getByText('Tài liệu này dành cho thành viên')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Đăng nhập' })).toHaveAttribute(
      'href',
      '/login?next=%2Fs%2Fabc%2Fbai-1',
    );
  });

  it('tài khoản bị khoá: giải thích thay vì mời đăng nhập', () => {
    h.auth = { session: {}, isAccount: false, isDisabled: true };
    renderLock(access('need_login', { visibility: 'members' }));
    expect(screen.getByText('Tài khoản của bạn đang bị khoá')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Đăng nhập' })).not.toBeInTheDocument();
  });

  it('chưa được mời', () => {
    h.auth = { session: {}, isAccount: true, isDisabled: false };
    renderLock(access('not_invited', { visibility: 'restricted' }));
    expect(screen.getByText('Bạn chưa được mời vào không gian này')).toBeInTheDocument();
  });
});
