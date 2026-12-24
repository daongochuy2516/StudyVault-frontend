import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminUser } from '../../../api/adminUsers';
import { ApiError } from '../../../api/errors';
import { ToastProvider } from '../../../components/ui';
import AdminUsersPage from './AdminUsersPage';

const USERS: AdminUser[] = [
  {
    id: 'me',
    email: 'admin@x.vn',
    display_name: 'Quản Trị',
    role: 'admin',
    disabled: false,
    created_at: '2026-01-01T00:00:00Z',
    last_seen_at: '2026-12-20T00:00:00Z',
    last_sign_in_at: null,
    invite_code: null,
  },
  {
    id: 'u2',
    email: 'an@x.vn',
    display_name: 'Nguyễn Đức An',
    role: 'member',
    disabled: false,
    created_at: '2026-02-01T00:00:00Z',
    last_seen_at: null,
    last_sign_in_at: null,
    invite_code: 'ABCDEFGHIJKL',
    email_confirmed: false,
  },
  {
    id: 'u3',
    email: 'binh@x.vn',
    display_name: 'Trần Bình',
    role: 'editor',
    disabled: true,
    created_at: '2026-03-01T00:00:00Z',
    last_seen_at: null,
    last_sign_in_at: null,
    invite_code: null,
  },
];

function mutation() {
  return {
    mutate: vi.fn<(...args: unknown[]) => void>(),
    mutateAsync: vi.fn<(...args: unknown[]) => Promise<unknown>>(),
    reset: vi.fn<() => void>(),
    isPending: false,
  };
}

const mocks = vi.hoisted(() => ({
  update: null as unknown as ReturnType<typeof mutation>,
  remove: null as unknown as ReturnType<typeof mutation>,
  confirmEmail: null as unknown as ReturnType<typeof mutation>,
  refreshProfile: vi.fn<() => Promise<void>>(),
  signOut: vi.fn<() => Promise<void>>(),
}));

vi.mock('../../../api/auth', () => ({ signOut: mocks.signOut }));

vi.mock('../../../api/adminUsers', () => ({
  useAdminUsers: () => ({ data: USERS, isPending: false, isError: false }),
  useAdminUserMutations: () => ({
    create: mutation(),
    update: mocks.update,
    resetPassword: mutation(),
    remove: mocks.remove,
    confirmEmail: mocks.confirmEmail,
  }),
}));

vi.mock('./InviteByEmailModal', () => ({
  InviteByEmailModal: ({ open }: { open: boolean }) => (open ? <p>hộp mời qua email</p> : null),
}));

vi.mock('../../../auth/AuthContext', () => ({
  useAuth: () => ({ user: { id: 'me' }, refreshProfile: mocks.refreshProfile }),
}));

/** Hiện query string hiện tại và cho đổi URL từ ngoài trang (giống Back / link). */
function UrlProbe() {
  const location = useLocation();
  const navigate = useNavigate();
  return (
    <>
      <output data-testid="search">{location.search}</output>
      <button type="button" onClick={() => void navigate('/admin/users?q=binh')}>
        đi tới binh
      </button>
    </>
  );
}

function renderPage(url = '/admin/users') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ToastProvider>
        <UrlProbe />
        <Routes>
          <Route path="/admin/users" element={<AdminUsersPage />} />
          <Route path="/" element={<p>trang chủ</p>} />
        </Routes>
      </ToastProvider>
    </MemoryRouter>,
  );
}

function rowOf(name: string) {
  const row = screen.getByText(name).closest('tr');
  if (!row) throw new Error(`không thấy dòng ${name}`);
  return within(row);
}

beforeEach(() => {
  mocks.update = mutation();
  mocks.remove = mutation();
  mocks.confirmEmail = mutation();
  mocks.refreshProfile.mockReset();
  mocks.signOut.mockReset().mockResolvedValue(undefined);
});

describe('AdminUsersPage', () => {
  it('chưa xác nhận email: có nhãn và nút, xác nhận qua hộp thoại (D-70)', async () => {
    const user = userEvent.setup();
    mocks.confirmEmail.mutateAsync.mockResolvedValue({ ok: true });
    renderPage();
    // email_confirmed thiếu (Edge Function cũ) = coi như đã xác nhận: chỉ một dòng có nhãn và nút.
    expect(screen.getAllByText('Chưa xác nhận email')).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Xác nhận email' })).toHaveLength(1);
    await user.click(rowOf('Nguyễn Đức An').getByRole('button', { name: 'Xác nhận email' }));
    const dialog = within(await screen.findByRole('dialog'));
    expect(dialog.getByText(/an@x\.vn đúng là của người này/)).toBeInTheDocument();
    expect(mocks.confirmEmail.mutateAsync).not.toHaveBeenCalled();
    await user.click(dialog.getByRole('button', { name: 'Xác nhận email' }));
    expect(mocks.confirmEmail.mutateAsync).toHaveBeenCalledWith('u2');
    expect(await screen.findByText('Đã xác nhận email cho Nguyễn Đức An')).toBeInTheDocument();
  });

  it('liệt kê người dùng, đánh dấu chính mình, khoá, mã mời theo nhóm', () => {
    renderPage();
    expect(screen.getAllByRole('row')).toHaveLength(4);
    expect(rowOf('Quản Trị').getByText('Bạn')).toBeInTheDocument();
    expect(rowOf('Trần Bình').getByText('Đã khoá')).toBeInTheDocument();
    expect(rowOf('Nguyễn Đức An').getByText('ABCD-EFGH-IJKL')).toBeInTheDocument();
    expect(rowOf('Nguyễn Đức An').getByText('Chưa vào lần nào')).toBeInTheDocument();
  });

  it('?q= lọc không dấu và giữ ô tìm khớp URL', () => {
    renderPage('/admin/users?q=nguyen');
    expect(screen.getByRole('searchbox')).toHaveValue('nguyen');
    expect(screen.getByText('Nguyễn Đức An')).toBeInTheDocument();
    expect(screen.queryByText('Trần Bình')).not.toBeInTheDocument();
    expect(screen.getByText('1 / 3 người')).toBeInTheDocument();
  });

  it('gõ vào ô tìm giữ đúng từng chữ và ghi lên URL', async () => {
    const user = userEvent.setup();
    renderPage();
    const box = screen.getByRole('searchbox');

    await user.type(box, 'nguyen van');
    expect(box).toHaveValue('nguyen van');
    expect(screen.getByTestId('search')).toHaveTextContent('?q=nguyen+van');
    expect(screen.getByText('Không ai khớp với “nguyen van”')).toBeInTheDocument();

    await user.clear(box);
    await user.type(box, 'nguyen');
    expect(box).toHaveValue('nguyen');
    expect(screen.getByText('Nguyễn Đức An')).toBeInTheDocument();
    expect(screen.getByTestId('search')).toHaveTextContent('?q=nguyen');
  });

  it('URL đổi từ ngoài (Back, link) hoặc nút xoá tìm kiếm thì ô tìm theo', async () => {
    const user = userEvent.setup();
    renderPage('/admin/users?q=nguyen');
    const box = screen.getByRole('searchbox');

    await user.click(screen.getByRole('button', { name: 'đi tới binh' }));
    expect(box).toHaveValue('binh');
    expect(screen.getByText('Trần Bình')).toBeInTheDocument();
    expect(screen.queryByText('Nguyễn Đức An')).not.toBeInTheDocument();

    await user.clear(box);
    await user.type(box, 'zzz');
    await user.click(screen.getByRole('button', { name: 'Xoá tìm kiếm' }));
    expect(screen.getByRole('searchbox')).toHaveValue('');
    expect(screen.getByTestId('search')).toHaveTextContent(/^$/);
    expect(screen.getAllByRole('row')).toHaveLength(4);
  });

  it('xoá: phải gõ đúng email mới bật nút, rồi gọi API với id', async () => {
    const user = userEvent.setup();
    mocks.remove.mutateAsync.mockResolvedValue({ ok: true });
    renderPage();

    await user.click(rowOf('Nguyễn Đức An').getByRole('button', { name: 'Xoá tài khoản' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/lịch sử làm bài/)).toBeInTheDocument();
    const confirm = within(dialog).getByRole('button', { name: 'Xoá vĩnh viễn' });
    expect(confirm).toBeDisabled();

    await user.type(within(dialog).getByRole('textbox'), 'an@x.v');
    expect(confirm).toBeDisabled();
    await user.type(within(dialog).getByRole('textbox'), 'n');
    expect(confirm).toBeEnabled();

    await user.click(confirm);
    expect(mocks.remove.mutateAsync).toHaveBeenCalledWith('u2');
    expect(await screen.findByText('Đã xoá tài khoản Nguyễn Đức An')).toBeInTheDocument();
  });

  it('khoá chính mình: cảnh báo; lỗi last_admin hiện bằng toast và giữ hộp thoại', async () => {
    const user = userEvent.setup();
    mocks.update.mutateAsync.mockRejectedValue(new ApiError('last_admin', 409));
    renderPage();

    await user.click(rowOf('Quản Trị').getByRole('button', { name: 'Khoá tài khoản' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Đây là tài khoản của bạn/)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Khoá' }));
    expect(mocks.update.mutateAsync).toHaveBeenCalledWith({ id: 'me', disabled: true });
    expect(
      await screen.findByText('Không thể hạ, khoá hoặc xoá admin cuối cùng.'),
    ).toBeInTheDocument();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(mocks.refreshProfile).not.toHaveBeenCalled();
  });

  it('mở khoá người đã khoá gửi disabled: false', async () => {
    const user = userEvent.setup();
    mocks.update.mutateAsync.mockResolvedValue({ ok: true });
    renderPage();

    await user.click(rowOf('Trần Bình').getByRole('button', { name: 'Mở khoá' }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Mở khoá' }));
    expect(mocks.update.mutateAsync).toHaveBeenCalledWith({ id: 'u3', disabled: false });
    expect(await screen.findByText('Đã mở khoá Trần Bình')).toBeInTheDocument();
  });

  it('xoá chính mình: cảnh báo, gõ email, rồi đăng xuất và về trang chủ', async () => {
    const user = userEvent.setup();
    mocks.remove.mutateAsync.mockResolvedValue({ ok: true });
    renderPage();

    await user.click(rowOf('Quản Trị').getByRole('button', { name: 'Xoá tài khoản' }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Đây là tài khoản của bạn/)).toBeInTheDocument();
    await user.type(within(dialog).getByRole('textbox'), 'admin@x.vn');
    await user.click(within(dialog).getByRole('button', { name: 'Xoá vĩnh viễn' }));

    expect(mocks.remove.mutateAsync).toHaveBeenCalledWith('me');
    expect(await screen.findByText('trang chủ')).toBeInTheDocument();
    expect(mocks.signOut).toHaveBeenCalledTimes(1);
  });
});

describe('AdminUsersPage – nút "Mời qua email" theo cờ (D-48)', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('cờ tắt: không có nút, nút "Thêm người dùng" không bị bọc thêm (DOM như trước P6-06)', () => {
    renderPage();
    expect(screen.queryByRole('button', { name: 'Mời qua email' })).not.toBeInTheDocument();
    const add = screen.getByRole('button', { name: 'Thêm người dùng' });
    expect(add.parentElement?.className ?? '').not.toContain('sm:flex-row');
  });

  it('cờ bật: có nút, bấm mở hộp mời (tải lười)', async () => {
    vi.stubEnv('VITE_EMAIL_AUTH_ENABLED', 'true');
    const user = userEvent.setup();
    renderPage();
    expect(screen.queryByText('hộp mời qua email')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Mời qua email' }));
    expect(await screen.findByText('hộp mời qua email')).toBeInTheDocument();
  });
});
