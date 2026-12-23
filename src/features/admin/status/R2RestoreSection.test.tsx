import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../api/errors';
import { R2RestoreSection } from './R2RestoreSection';

const NEW = 'studyvault/backups/studyvault-20261223-051301.tar.enc';
const OLD = 'studyvault/backups/studyvault-20261222-154401.tar.enc';

const h = vi.hoisted(() => ({
  invoke: vi.fn<(name: string, body: Record<string, unknown>) => Promise<unknown>>(),
  replies: {} as Record<string, unknown>,
}));
vi.mock('../../../api/functions', () => ({ invokeFunction: h.invoke }));

const STATUS = { configured: true, trusted: true, email: 'b***@test.local', requests: [] };

function show() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <R2RestoreSection
        migrations={[{ id: '028_open_bank', applied_at: '2026-12-23T01:00:00Z' }]}
      />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  h.replies = {
    status: STATUS,
    list: {
      backups: [
        { key: NEW, size: 1351712 },
        { key: OLD, size: 1351712 },
      ],
    },
    'send-code': { id: 7, expires_at: '2026-12-23T10:10:00Z' },
    confirm: { ok: true },
  };
  h.invoke.mockReset();
  h.invoke.mockImplementation(async (_name, body) => {
    const r = h.replies[body.action as string];
    if (r instanceof Error) throw r;
    return r;
  });
});

async function toCode() {
  show();
  await userEvent.click(await screen.findByRole('button', { name: 'Chọn bản khôi phục' }));
  const dialog = await screen.findByRole('dialog');
  const send = within(dialog).getByRole('button', { name: 'Gửi mã tới b***@test.local' });
  expect(send).toBeDisabled();
  const radios = await within(dialog).findAllByRole('radio');
  // Chỉ bản chụp trước migration mới nhất mới có lời nhắc.
  expect(within(dialog).getAllByText(/phải chạy lại migration/)).toHaveLength(1);
  await userEvent.click(radios[0]!);
  await userEvent.click(send);
  return dialog;
}

describe('R2RestoreSection', () => {
  it('không tin cậy / đang tắt: chỉ có lời giải thích, không có nút', async () => {
    h.replies.status = { configured: true, trusted: false, requests: [] };
    show();
    expect(await screen.findByText(/không được phép khôi phục/)).toBeInTheDocument();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('chọn bản → gửi mã → nhập mã → theo dõi tới khi xong', async () => {
    const dialog = await toCode();
    expect(h.invoke).toHaveBeenCalledWith('restore', { action: 'send-code', key: NEW });
    const input = await within(dialog).findByLabelText(/Mã xác nhận/);
    const go = within(dialog).getByRole('button', { name: 'Khôi phục hệ thống' });
    await userEvent.type(input, '12a345');
    expect(go).toBeDisabled();
    await userEvent.type(input, '6');
    h.replies.status = {
      ...STATUS,
      requests: [
        {
          id: 1,
          object_key: NEW,
          status: 'done',
          requested_at: '2026-12-23T10:02:00Z',
          finished_at: '2026-12-23T10:02:00Z',
          safety_backup: 'db-20261223-100100.dump',
          error: null,
        },
      ],
    };
    await userEvent.click(go);
    expect(h.invoke).toHaveBeenCalledWith('restore', { action: 'confirm', id: 7, code: '123456' });
    expect(await within(dialog).findByText(/Máy chủ bắt đầu/)).toBeInTheDocument();
    expect(
      await within(dialog).findByText(/Đã khôi phục xong/, {}, { timeout: 7000 }),
    ).toBeInTheDocument();
  }, 15_000);

  it('mã sai: báo số lần còn lại, xoá ô nhập', async () => {
    h.replies.confirm = new ApiError('code_wrong', 409, { detail: '4' });
    const dialog = await toCode();
    const input = await within(dialog).findByLabelText(/Mã xác nhận/);
    await userEvent.type(input, '000000');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Khôi phục hệ thống' }));
    expect(await within(dialog).findByText('Mã không đúng. Còn 4 lần thử.')).toBeInTheDocument();
    expect(input).toHaveValue('');
  });

  it('gửi mã quá nhanh: báo số giây', async () => {
    h.replies['send-code'] = new ApiError('rate_limited', 429, { detail: '42' });
    const dialog = await toCode();
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Đợi 42 giây');
  });
});
