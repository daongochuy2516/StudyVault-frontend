import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fetchCapabilities, inviteUser, sendWelcomeLink } from './adminUsers';

const fn = vi.hoisted(() => ({
  invokeFunction: vi.fn<(name: string, body: Record<string, unknown>) => Promise<unknown>>(),
}));
vi.mock('./functions', () => fn);

const LINK = 'https://stvapi.test/auth/v1/verify?token=t&type=recovery&redirect_to=x';

beforeEach(() => {
  fn.invokeFunction.mockReset();
});

describe('admin-users: mời qua email (D-48)', () => {
  it('capabilities: chỉ nhận { smtp: boolean }', async () => {
    fn.invokeFunction.mockResolvedValueOnce({ smtp: false });
    await expect(fetchCapabilities()).resolves.toEqual({ smtp: false });
    expect(fn.invokeFunction).toHaveBeenCalledWith('admin-users', { action: 'capabilities' });
    fn.invokeFunction.mockResolvedValueOnce({ smtp: 'yes' });
    await expect(fetchCapabilities()).rejects.toMatchObject({ code: 'invalid_input' });
  });

  it('invite: gửi đủ trường, nhận kết quả email hoặc liên kết (kèm email_error khi lùi)', async () => {
    const input = {
      email: 'moi@vidu.vn',
      display_name: 'Lan',
      role: 'member' as const,
      space_id: null,
      delivery: 'email' as const,
    };
    fn.invokeFunction.mockResolvedValueOnce({ id: 'u1', delivery: 'email' });
    await expect(inviteUser(input)).resolves.toEqual({ id: 'u1', delivery: 'email' });
    expect(fn.invokeFunction).toHaveBeenCalledWith('admin-users', { action: 'invite', ...input });

    fn.invokeFunction.mockResolvedValueOnce({
      id: 'u1',
      delivery: 'link',
      link: LINK,
      email_error: 'rate_limited',
    });
    await expect(inviteUser(input)).resolves.toMatchObject({
      link: LINK,
      email_error: 'rate_limited',
    });
  });

  it('invite / send-link: dữ liệu sai dạng (liên kết không phải URL, thiếu link) → invalid_input', async () => {
    fn.invokeFunction.mockResolvedValueOnce({ id: 'u1', delivery: 'link', link: 'javascript' });
    await expect(
      inviteUser({
        email: 'a@b.vn',
        display_name: 'A',
        role: 'member',
        space_id: null,
        delivery: 'link',
      }),
    ).rejects.toMatchObject({ code: 'invalid_input' });
    fn.invokeFunction.mockResolvedValueOnce({ delivery: 'link' });
    await expect(sendWelcomeLink({ email: 'a@b.vn', delivery: 'link' })).rejects.toMatchObject({
      code: 'invalid_input',
    });
  });

  it('send-link: trả liên kết mới', async () => {
    fn.invokeFunction.mockResolvedValueOnce({ delivery: 'link', link: LINK });
    await expect(sendWelcomeLink({ email: 'a@b.vn', delivery: 'link' })).resolves.toEqual({
      delivery: 'link',
      link: LINK,
    });
    expect(fn.invokeFunction).toHaveBeenCalledWith('admin-users', {
      action: 'send-link',
      email: 'a@b.vn',
      delivery: 'link',
    });
  });
});
