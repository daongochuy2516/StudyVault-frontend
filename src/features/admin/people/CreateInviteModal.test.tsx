import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { CreateInviteInput } from '../../../api/invites';
import { ToastProvider } from '../../../components/ui';
import { CreateInviteModal } from './CreateInviteModal';

const h = vi.hoisted(() => ({
  mutate: null as unknown as (input: CreateInviteInput, opts: unknown) => void,
}));

vi.mock('../../../api/invites', () => ({
  inviteLink: (code: string) => `https://sv.test/signup?code=${code}`,
  useInviteMutations: () => ({
    create: { mutate: h.mutate, reset: vi.fn<() => void>(), isPending: false },
  }),
}));

vi.mock('../../../api/spaces', () => ({
  useAdminSpaces: () => ({
    data: [
      { id: 'sp1', title: 'Lớp K66', slug: 'lop-k66' },
      { id: 'sp2', title: 'Triết học', slug: 'triet' },
    ],
    isPending: false,
  }),
}));

beforeEach(() => {
  h.mutate = vi.fn<(input: CreateInviteInput, opts: unknown) => void>();
});

function renderModal() {
  return render(
    <ToastProvider>
      <CreateInviteModal open onClose={() => undefined} />
    </ToastProvider>,
  );
}

describe('CreateInviteModal – gắn không gian (D-36)', () => {
  it('mặc định không gắn không gian', async () => {
    const user = userEvent.setup();
    renderModal();
    expect(screen.getByRole('combobox', { name: 'Vào không gian khi đăng ký' })).toHaveTextContent(
      'Không gắn không gian',
    );
    await user.click(screen.getByRole('button', { name: 'Tạo mã' }));
    expect(h.mutate).toHaveBeenCalledWith(
      expect.objectContaining({ spaceId: null, role: 'member' }),
      expect.anything(),
    );
  });

  it('chọn không gian thì gửi spaceId', async () => {
    const user = userEvent.setup();
    renderModal();
    const combo = screen.getByRole('combobox', { name: 'Vào không gian khi đăng ký' });
    await user.click(combo);
    await user.click(screen.getByRole('option', { name: /Triết học/ }));
    expect(combo).toHaveTextContent('Triết học');
    await user.click(screen.getByRole('button', { name: 'Tạo mã' }));
    expect(h.mutate).toHaveBeenCalledWith(
      expect.objectContaining({ spaceId: 'sp2' }),
      expect.anything(),
    );
  });
});
