import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import type { Invite } from '../../../api/invites';
import { ToastProvider } from '../../../components/ui';
import AdminInvitesPage from './AdminInvitesPage';

const future = new Date(Date.now() + 7 * 86_400_000).toISOString();

const INVITES: Invite[] = [
  {
    code: 'AAAABBBBCCCC',
    note: 'Lớp K66',
    role: 'member',
    max_uses: 5,
    used_count: 1,
    expires_at: future,
    revoked_at: null,
    created_at: '2026-12-01T00:00:00Z',
    created_by: 'me',
    space_id: 'sp1',
    invite_redemptions: [
      {
        user_id: 'u2',
        redeemed_at: '2026-12-02T00:00:00Z',
        profiles: { display_name: 'Nguyễn An', email: 'an@x.vn' },
      },
    ],
  },
  {
    code: 'DDDDEEEEFFFF',
    note: null,
    role: 'editor',
    max_uses: 1,
    used_count: 0,
    expires_at: null,
    revoked_at: '2026-12-03T00:00:00Z',
    created_at: '2026-11-01T00:00:00Z',
    created_by: 'me',
    space_id: null,
    invite_redemptions: [],
  },
];

vi.mock('../../../api/invites', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../api/invites')>();
  return {
    inviteStatus: real.inviteStatus,
    inviteLink: (code: string) => `https://sv.test/signup?code=${code}`,
    useInvites: () => ({ data: INVITES, isPending: false, isError: false }),
    useInviteMutations: () => ({
      create: { mutate: vi.fn<() => void>(), reset: vi.fn<() => void>(), isPending: false },
      revoke: { mutateAsync: vi.fn<() => Promise<void>>(), isPending: false },
    }),
  };
});

vi.mock('../../../api/spaces', () => ({
  useAdminSpaces: () => ({ data: [{ id: 'sp1', title: 'Lớp K66', slug: 'lop-k66' }] }),
}));

vi.mock('../../../api/settings', () => ({
  useSiteSettings: () => ({ data: { signup_enabled: false } }),
}));

function renderPage(url = '/admin/invites') {
  return render(
    <MemoryRouter initialEntries={[url]}>
      <ToastProvider>
        <AdminInvitesPage />
      </ToastProvider>
    </MemoryRouter>,
  );
}

describe('AdminInvitesPage', () => {
  it('mặc định chỉ hiện mã còn dùng được; tab Tất cả hiện cả mã đã thu hồi', async () => {
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByText('AAAA-BBBB-CCCC')).toBeInTheDocument();
    expect(screen.queryByText('DDDD-EEEE-FFFF')).not.toBeInTheDocument();
    expect(screen.getByText('Đã dùng 1/5')).toBeInTheDocument();
    expect(screen.getByText('Nguyễn An')).toBeInTheDocument();
    // Mã gắn không gian (D-36) hiện tên không gian.
    expect(screen.getByText('Vào: Lớp K66')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Tất cả' }));
    expect(screen.getByRole('button', { name: 'Tất cả' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('DDDD-EEEE-FFFF')).toBeInTheDocument();
    expect(screen.getByText('Đã thu hồi')).toBeInTheDocument();
    expect(screen.getByText('Không hạn')).toBeInTheDocument();
  });

  it('cảnh báo khi đăng ký đang tắt', () => {
    renderPage('/admin/invites?status=all');
    expect(screen.getByText(/mọi mã mời tạm ngừng tác dụng/)).toBeInTheDocument();
  });

  it('copy link mời rồi báo Đã copy', async () => {
    const user = userEvent.setup();
    const writeText = vi.fn<(text: string) => Promise<void>>().mockResolvedValue(undefined);
    renderPage();
    // userEvent.setup() gắn clipboard giả của nó; ghi đè sau đó để kiểm chuỗi được copy.
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await user.click(screen.getByRole('button', { name: 'Copy link mời' }));
    expect(writeText).toHaveBeenCalledWith('https://sv.test/signup?code=AAAABBBBCCCC');
    expect(await screen.findByText('Đã copy')).toBeInTheDocument();
  });
});
