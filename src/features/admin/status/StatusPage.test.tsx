import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../api/errors';
import type { AdminStatus, BackupRequest } from '../../../api/ops';
import { ToastProvider } from '../../../components/ui';
import type { SpaceViewStats } from '../../../api/views';
import type { Space } from '../../../api/spaces';
import { ViewsTab } from '../spaces/ViewsTab';
import { requestBackupError } from './R2BackupSection';
import StatusPage from './StatusPage';

const h = vi.hoisted(() => ({
  status: null as unknown,
  health: {} as Record<string, unknown>,
  stats: null as unknown,
  statsCalls: [] as number[],
  backups: [] as BackupRequest[],
  requestBackup: vi.fn<() => void>(),
}));

// Danh sách đi kèm bản build: CI frontend không có ../backend, nên cố định ở đây.
vi.mock('virtual:sv-migrations', () => ({
  migrations: ['001_init', '020_embeds', '021_ops_stats'],
  build: { commit: 'abc1234', builtAt: '2026-12-21T10:00:00Z' },
}));

vi.mock('../../../api/ops', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../api/ops')>();
  return {
    ...real,
    useAdminStatus: () => ({
      data: h.status,
      isPending: false,
      isError: false,
      isFetching: false,
      dataUpdatedAt: Date.parse('2026-12-21T12:00:00Z'),
      refetch: vi.fn<() => void>(),
    }),
    useBackups: () => ({
      data: h.backups,
      isPending: false,
      isError: false,
      isFetching: false,
      refetch: vi.fn<() => void>(),
    }),
    useRequestBackup: () => ({ mutate: h.requestBackup, isPending: false }),
    useRestoreStatus: () => ({
      data: { configured: false, trusted: false, requests: [] },
      isError: false,
    }),
    useFunctionHealth: (name: string) => ({
      data: h.health[name],
      isPending: false,
      isError: false,
    }),
  };
});

vi.mock('../../../api/views', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../api/views')>();
  return {
    ...real,
    useSpaceViewStats: (_id: string, days: number) => {
      h.statsCalls.push(days);
      return {
        data: h.stats,
        isPending: false,
        isError: false,
        isFetching: false,
        refetch: vi.fn<() => void>(),
      };
    },
  };
});

function status(over: Partial<AdminStatus> = {}): AdminStatus {
  return {
    server_time: '2026-12-21T12:00:00Z',
    pg_version: '17.4',
    db_size: 52_428_800,
    tables: [{ schema: 'public', name: 'questions', bytes: 10_485_760, rows_estimate: 1149 }],
    counts: { spaces: 4, questions: 1149 },
    migrations: [
      { id: '001_init', applied_at: '2026-12-20T00:00:00Z' },
      { id: '020_embeds', applied_at: '2026-12-21T00:00:00Z' },
    ],
    cron: [
      {
        name: 'studyvault-purge-trash',
        schedule: '20 4 * * *',
        active: true,
        last_status: 'failed',
        last_start: '2026-12-21T04:20:00Z',
        last_end: '2026-12-21T04:20:01Z',
        last_message: 'ERROR: x',
        failed_7d: 1,
      },
    ],
    ops: {
      backup: {
        value: { disk_used_pct: 91, disk_free_bytes: 1024, containers_bad: ['supabase-auth'] },
        updated_at: '2026-12-19T03:15:00Z',
      },
    },
    storage: { item_files_bytes: 0, assets_bytes: 2048 },
    gc_queue: { len: 3, stuck: 1, oldest: '2026-12-20T00:00:00Z' },
    views: { ip_seen_at: null, no_ip_at: '2026-12-21T11:00:00Z', today: 7 },
    ...over,
  };
}

function wrap(ui: React.ReactNode, path = '/admin/status') {
  const qc = new QueryClient();
  return render(
    <QueryClientProvider client={qc}>
      <ToastProvider>
        <MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>
      </ToastProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  h.status = status();
  h.health = {
    files: { ok: true, latencyMs: 120, roundTripMs: 300 },
    'admin-users': { ok: false, error: 'auth', smtp: false, roundTripMs: 80 },
  };
  h.statsCalls = [];
  h.backups = [];
  h.requestBackup.mockReset();
});

describe('StatusPage', () => {
  it('hiện cảnh báo: sao lưu cũ, ổ đĩa gần đầy, container lỗi, job lỗi, hàng đợi kẹt, không có IP', () => {
    wrap(<StatusPage />);
    expect(screen.getByRole('heading', { name: 'Trạng thái hệ thống' })).toBeInTheDocument();
    const backup = screen.getByRole('region', { name: 'Sao lưu và VPS' });
    expect(within(backup).getByText(/cũ hơn 26 giờ/)).toBeInTheDocument();
    expect(within(backup).getByText(/sắp đầy \(91%\)/)).toBeInTheDocument();
    expect(within(backup).getByText(/supabase-auth/)).toBeInTheDocument();
    const cron = screen.getByRole('region', { name: 'Lịch chạy định kỳ' });
    expect(within(cron).getByText('studyvault-purge-trash')).toBeInTheDocument();
    expect(within(cron).getAllByText('Lỗi').length).toBeGreaterThan(0);
    expect(screen.getByText(/xoá thử nhiều lần vẫn lỗi/)).toBeInTheDocument();
    expect(screen.getByText(/Không nhận được IP người xem/)).toBeInTheDocument();
    const services = screen.getByRole('region', { name: 'Dịch vụ' });
    expect(within(services).getByText(/120 ms/)).toBeInTheDocument();
    expect(within(services).getByText('Lỗi: auth')).toBeInTheDocument();
    expect(within(services).getByText(/chưa cấu hình SMTP/)).toBeInTheDocument();
  });

  it('migration: so với danh sách đi kèm bản build (virtual:sv-migrations)', () => {
    wrap(<StatusPage />);
    const region = screen.getByRole('region', { name: 'Migration' });
    expect(within(region).getByText('Server chưa chạy: 021_ops_stats')).toBeInTheDocument();
    expect(screen.getByText(/abc1234/)).toBeInTheDocument();
  });

  it('chưa có báo cáo sao lưu: báo lỗi', () => {
    h.status = status({ ops: {} });
    wrap(<StatusPage />);
    expect(screen.getByText(/Chưa có báo cáo sao lưu nào/)).toBeInTheDocument();
  });

  it('sao lưu lên R2: bấm gửi yêu cầu; danh sách hiện trạng thái, tệp, lỗi', async () => {
    const base = {
      requested_by_name: 'Huy',
      started_at: null,
      finished_at: null,
      object_key: null,
      size_bytes: null,
      error: null,
    };
    h.backups = [
      {
        ...base,
        id: 2,
        requested_at: '2026-12-21T11:00:00Z',
        status: 'done',
        finished_at: '2026-12-21T11:01:00Z',
        object_key: 'studyvault/backups/studyvault-20261221-110030.tar.enc',
        size_bytes: 1_400_000,
      },
      {
        ...base,
        id: 1,
        requested_at: '2026-12-21T10:00:00Z',
        status: 'failed',
        error: 'R2 trả HTTP 403',
      },
    ];
    wrap(<StatusPage />);
    const backup = screen.getByRole('region', { name: 'Sao lưu và VPS' });
    const list = within(backup).getByRole('list', { name: 'Các lần gần nhất' });
    expect(within(list).getByText('studyvault-20261221-110030.tar.enc')).toBeInTheDocument();
    expect(within(list).getByText('Xong')).toBeInTheDocument();
    expect(within(list).getByText('R2 trả HTTP 403')).toBeInTheDocument();
    await userEvent.click(within(backup).getByRole('button', { name: 'Sao lưu lên R2' }));
    expect(h.requestBackup).toHaveBeenCalledTimes(1);
  });

  it('sao lưu lên R2: đang có yêu cầu mở thì nút bị khoá', () => {
    h.backups = [
      {
        id: 3,
        requested_at: '2026-12-21T12:00:00Z',
        requested_by_name: null,
        status: 'pending',
        started_at: null,
        finished_at: null,
        object_key: null,
        size_bytes: null,
        error: null,
      },
    ];
    wrap(<StatusPage />);
    expect(screen.getByRole('button', { name: 'Sao lưu lên R2' })).toBeDisabled();
    expect(screen.getByText('Đang chờ máy chủ')).toBeInTheDocument();
  });

  it('sao lưu lên R2: rate_limited báo số giây phải đợi', () => {
    expect(requestBackupError(new ApiError('rate_limited', 400, { detail: '120' }))).toBe(
      'Vừa sao lưu. Đợi 120 giây nữa rồi bấm lại.',
    );
  });
});

const SPACE = { id: 'sp1', slug: 'triet-hoc', title: 'Triết' } as Space;

function stats(over: Partial<SpaceViewStats> = {}): SpaceViewStats {
  return {
    from: '2026-11-22',
    to: '2026-12-21',
    days: Array.from({ length: 30 }, (_, i) => ({
      day: `2026-12-${String((i % 28) + 1).padStart(2, '0')}`,
      views: i === 29 ? 5 : 0,
      visitors: i === 29 ? 4 : 0,
    })),
    items: [
      {
        item_id: 'i1',
        slug: 'quiz-1',
        title: 'Quiz 1',
        type: 'quiz',
        deleted: false,
        views: 5,
        last_day: '2026-12-21',
      },
      {
        item_id: 'i2',
        slug: null,
        title: null,
        type: null,
        deleted: true,
        views: 1,
        last_day: '2026-12-20',
      },
    ],
    totals: { views: 5, visitors: 4 },
    ...over,
  };
}

function Loc() {
  const l = useLocation();
  return <output data-testid="loc">{l.search}</output>;
}

describe('ViewsTab', () => {
  it('tổng, biểu đồ, bảng theo mục (mục đã xoá không có link); khoảng ngày trên URL', async () => {
    h.stats = stats();
    wrap(
      <>
        <ViewsTab space={SPACE} />
        <Loc />
      </>,
      '/admin/spaces/sp1?tab=views',
    );
    expect(screen.getByRole('link', { name: 'Quiz 1' })).toHaveAttribute(
      'href',
      '/s/triet-hoc/quiz-1',
    );
    expect(screen.getByText('Mục đã xoá')).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')).toHaveLength(30);
    expect(h.statsCalls.at(-1)).toBe(30);
    await userEvent.click(screen.getByRole('radio', { name: '90 ngày' }));
    expect(screen.getByTestId('loc')).toHaveTextContent('?tab=views&range=90');
    expect(h.statsCalls.at(-1)).toBe(90);
  });

  it('khoảng ngày theo mẫu radiogroup: một điểm dừng Tab, mũi tên chuyển và chọn', async () => {
    h.stats = stats();
    wrap(
      <>
        <ViewsTab space={SPACE} />
        <Loc />
      </>,
      '/admin/spaces/sp1?tab=views',
    );
    const r30 = screen.getByRole('radio', { name: '30 ngày' });
    const r90 = screen.getByRole('radio', { name: '90 ngày' });
    expect(r30).toHaveAttribute('tabindex', '0');
    expect(r90).toHaveAttribute('tabindex', '-1');
    r30.focus();
    await userEvent.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: '90 ngày' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: '90 ngày' })).toHaveFocus();
    expect(screen.getByTestId('loc')).toHaveTextContent('?tab=views&range=90');
    await userEvent.keyboard('{ArrowLeft}');
    expect(screen.getByRole('radio', { name: '30 ngày' })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('radio', { name: '30 ngày' })).toHaveFocus();
    expect(screen.getByTestId('loc')).toHaveTextContent(/^\?tab=views$/);
  });

  it('chưa có lượt xem: trạng thái rỗng', () => {
    h.stats = stats({ totals: { views: 0, visitors: 0 }, items: [] });
    wrap(<ViewsTab space={SPACE} />, '/admin/spaces/sp1?tab=views');
    expect(screen.getByText('Chưa có lượt xem nào trong khoảng này.')).toBeInTheDocument();
  });
});
