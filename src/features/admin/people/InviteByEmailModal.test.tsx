import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { InviteInput, InviteResult, SendLinkResult } from '../../../api/adminUsers';
import { ApiError } from '../../../api/errors';
import { ToastProvider } from '../../../components/ui';
import { InviteByEmailModal } from './InviteByEmailModal';

interface Opts<T> {
  onSuccess?: (r: T) => void;
  onError?: (e: unknown) => void;
}

const h = vi.hoisted(() => ({
  smtp: false as boolean | undefined,
  invite: null as unknown as (input: InviteInput, opts: Opts<InviteResult>) => void,
  sendLink: null as unknown as (
    input: { email: string; delivery: 'email' | 'link' },
    opts: Opts<SendLinkResult>,
  ) => void,
}));

vi.mock('../../../api/adminUsers', () => ({
  useAdminCapabilities: () =>
    h.smtp === undefined
      ? { data: undefined, isPending: true }
      : { data: { smtp: h.smtp }, isPending: false },
  useAdminUserMutations: () => ({
    invite: { mutate: h.invite, isPending: false },
    sendLink: { mutate: h.sendLink, isPending: false },
  }),
}));

vi.mock('../../../api/spaces', () => ({
  useAdminSpaces: () => ({
    data: [{ id: '22222222-2222-4222-8222-222222222222', title: 'Lớp K66', slug: 'lop-k66' }],
    isPending: false,
  }),
}));

const LINK = 'http://127.0.0.1:54321/auth/v1/verify?token=abc&type=recovery&redirect_to=x';

beforeEach(() => {
  h.smtp = false;
  h.invite = vi.fn<typeof h.invite>();
  h.sendLink = vi.fn<typeof h.sendLink>();
});

function renderModal() {
  return render(
    <ToastProvider>
      <InviteByEmailModal open onClose={() => undefined} />
    </ToastProvider>,
  );
}

async function fill(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText(/^Email người được mời/), ' Moi@ViDu.vn ');
  await user.type(screen.getByLabelText(/^Tên hiển thị/), ' Lan Anh ');
}

describe('InviteByEmailModal (D-48)', () => {
  it('chưa có SMTP: "Gửi email" bị khoá, gửi theo cách "Lấy liên kết"; xong hiện liên kết để copy', async () => {
    const user = userEvent.setup();
    h.invite = vi.fn<typeof h.invite>((_input, opts) =>
      opts.onSuccess?.({ id: 'u1', delivery: 'link', link: LINK }),
    );
    renderModal();
    expect(screen.getByRole('radio', { name: /Gửi email/ })).toBeDisabled();
    expect(screen.getByText('Chưa dùng được: server chưa cấu hình SMTP.')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Lấy liên kết/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Gửi lời mời' }));
    expect(h.invite).toHaveBeenCalledWith(
      {
        email: 'moi@vidu.vn',
        display_name: 'Lan Anh',
        role: 'member',
        space_id: null,
        delivery: 'link',
      },
      expect.anything(),
    );
    expect(
      await screen.findByRole('heading', { name: 'Liên kết đặt mật khẩu' }),
    ).toBeInTheDocument();
    expect(screen.getByText(LINK)).toBeInTheDocument();
    expect(screen.getByText(/Đừng gửi vào nhóm chung/)).toBeInTheDocument();
  });

  it('có SMTP: mặc định gửi email, chọn không gian và vai trò biên tập viên', async () => {
    const user = userEvent.setup();
    h.smtp = true;
    h.invite = vi.fn<typeof h.invite>((_input, opts) =>
      opts.onSuccess?.({ id: 'u1', delivery: 'email' }),
    );
    renderModal();
    await fill(user);
    await user.click(screen.getByRole('combobox', { name: 'Vai trò' }));
    await user.click(screen.getByRole('option', { name: /^Biên tập/ }));
    await user.click(screen.getByRole('combobox', { name: 'Thêm vào không gian' }));
    await user.click(screen.getByRole('option', { name: /Lớp K66/ }));
    await user.click(screen.getByRole('button', { name: 'Gửi lời mời' }));
    expect(h.invite).toHaveBeenCalledWith(
      expect.objectContaining({
        role: 'editor',
        space_id: '22222222-2222-4222-8222-222222222222',
        delivery: 'email',
      }),
      expect.anything(),
    );
    expect(await screen.findByRole('heading', { name: 'Đã gửi lời mời' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Gửi lại thư' })).toBeInTheDocument();
  });

  it('gửi email hỏng sau khi đã tạo tài khoản: báo lý do và đưa liên kết thay thế', async () => {
    const user = userEvent.setup();
    h.smtp = true;
    h.invite = vi.fn<typeof h.invite>((_input, opts) =>
      opts.onSuccess?.({ id: 'u1', delivery: 'link', link: LINK, email_error: 'rate_limited' }),
    );
    renderModal();
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Gửi lời mời' }));
    expect(
      await screen.findByText(/Tài khoản đã tạo nhưng gửi thư không được/),
    ).toBeInTheDocument();
    expect(screen.getByText(LINK)).toBeInTheDocument();
  });

  it('email đã có tài khoản: báo dưới ô và cho gửi lại liên kết cho email đó', async () => {
    const user = userEvent.setup();
    h.invite = vi.fn<typeof h.invite>((_input, opts) =>
      opts.onError?.(new ApiError('email_exists', 409)),
    );
    h.sendLink = vi.fn<typeof h.sendLink>((_input, opts) =>
      opts.onSuccess?.({ delivery: 'link', link: LINK }),
    );
    renderModal();
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Gửi lời mời' }));
    expect(screen.getByText('Email này đã có tài khoản.')).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Gửi lại liên kết mời (người này chưa kích hoạt)' }),
    );
    expect(h.sendLink).toHaveBeenCalledWith(
      { email: 'moi@vidu.vn', delivery: 'link' },
      expect.anything(),
    );
    expect(await screen.findByText(LINK)).toBeInTheDocument();
  });

  it('email của tài khoản đang dùng: server từ chối send-link (not_pending), báo rõ, không có liên kết', async () => {
    const user = userEvent.setup();
    h.invite = vi.fn<typeof h.invite>((_input, opts) =>
      opts.onError?.(new ApiError('email_exists', 409)),
    );
    h.sendLink = vi.fn<typeof h.sendLink>((_input, opts) =>
      opts.onError?.(new ApiError('not_pending', 409)),
    );
    renderModal();
    await fill(user);
    await user.click(screen.getByRole('button', { name: 'Gửi lời mời' }));
    await user.click(
      screen.getByRole('button', { name: 'Gửi lại liên kết mời (người này chưa kích hoạt)' }),
    );
    expect(
      await screen.findByText(/đã được dùng nên không gửi liên kết mời được/),
    ).toBeInTheDocument();
    expect(screen.queryByText(LINK)).not.toBeInTheDocument();
  });

  it('thiếu tên / email sai dạng: không gọi server', async () => {
    const user = userEvent.setup();
    renderModal();
    await user.type(screen.getByLabelText(/^Email người được mời/), 'khong-phai-email');
    await user.click(screen.getByRole('button', { name: 'Gửi lời mời' }));
    expect(h.invite).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/^Email người được mời/)).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText(/^Tên hiển thị/)).toHaveAttribute('aria-invalid', 'true');
  });

  it('đang kiểm tra SMTP: nói rõ, tạm dùng "Lấy liên kết"', () => {
    h.smtp = undefined;
    renderModal();
    expect(screen.getByText('Đang kiểm tra server gửi email…')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Lấy liên kết/ })).toHaveAttribute(
      'aria-checked',
      'true',
    );
  });
});
