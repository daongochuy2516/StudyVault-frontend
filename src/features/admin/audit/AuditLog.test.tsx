import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AuditFilters, AuditRow } from '../../../api/audit';
import AuditPage from './AuditPage';
import { AuditTab } from './AuditTab';
import type { Space } from '../../../api/spaces';

const SPACE = '11111111-2222-4333-8444-555555555555';
const TRASHED = '22222222-3333-4444-8555-666666666666';
const ACTOR = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee';

const h = vi.hoisted(() => ({
  rows: [] as unknown[],
  hasNext: false,
  calls: [] as { filters: unknown; enabled: boolean | undefined }[],
  spaceCalls: [] as (boolean | undefined)[],
  fetchNext: vi.fn<() => void>(),
}));

vi.mock('../../../api/audit', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../../api/audit')>();
  return {
    ...real,
    useAuditLogs: (filters: AuditFilters, enabled?: boolean) => {
      h.calls.push({ filters, enabled });
      return {
        data: { pages: [{ rows: h.rows, next: null }] },
        isPending: false,
        isError: false,
        isFetching: false,
        hasNextPage: h.hasNext,
        isFetchingNextPage: false,
        fetchNextPage: h.fetchNext,
        refetch: vi.fn<() => void>(),
      };
    },
    useAuditSpaces: (enabled?: boolean) => {
      h.spaceCalls.push(enabled);
      return {
        data:
          enabled === false
            ? undefined
            : [
                { id: SPACE, title: 'Không gian A', deleted_at: null },
                { id: TRASHED, title: 'Không gian T', deleted_at: '2026-12-20T00:00:00Z' },
              ],
      };
    },
  };
});

function row(over: Partial<AuditRow>): AuditRow {
  return {
    id: '1',
    created_at: new Date().toISOString(),
    actor_id: ACTOR,
    actor_name: 'Huy',
    actor_role: 'admin',
    action: 'update',
    entity: 'items',
    entity_id: 'i1',
    entity_label: 'Quiz A',
    space_id: SPACE,
    item_id: 'i1',
    diff: { old: { title: 'Quiz cũ' }, new: { title: 'Quiz A' } },
    ...over,
  };
}

function Where() {
  const loc = useLocation();
  return <output data-testid="loc">{loc.pathname + loc.search}</output>;
}

function renderAt(url: string, ui = <AuditPage />) {
  return render(
    <MemoryRouter initialEntries={[url]}>
      {ui}
      <Where />
    </MemoryRouter>,
  );
}

const lastFilters = () => h.calls[h.calls.length - 1]?.filters as AuditFilters;
const loc = () => screen.getByTestId('loc').textContent;

beforeEach(() => {
  h.rows = [];
  h.hasNext = false;
  h.calls = [];
  h.spaceCalls = [];
  h.fetchNext.mockReset();
});

describe('AuditPage', () => {
  it('hiện dòng: hành động, loại, tên, người làm, không gian; mở chi tiết thấy trước / sau', async () => {
    h.rows = [row({})];
    renderAt('/admin/audit');
    const list = screen.getByRole('list', { name: 'Các dòng nhật ký' });
    const item = within(list).getByRole('listitem');
    expect(within(item).getByText('Sửa')).toBeTruthy();
    expect(within(item).getByText('Mục')).toBeTruthy();
    expect(within(item).getByText('Quiz A')).toBeTruthy();
    expect(within(item).getByRole('button', { name: 'Huy (admin)' })).toBeTruthy();
    expect(within(item).getByRole('button', { name: 'Trong Không gian A' })).toBeTruthy();

    const toggle = within(item).getByRole('button', { name: /Xem chi tiết/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    await userEvent.click(toggle);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    const panel = within(item).getByRole('region', { name: 'Chi tiết thay đổi' });
    expect(within(panel).getByRole('columnheader', { name: 'Trước' })).toBeTruthy();
    expect(within(panel).getByRole('rowheader', { name: 'title' })).toBeTruthy();
    expect(within(panel).getByText('Quiz cũ')).toBeTruthy();
  });

  it('chữ lớn chỉ hiện độ dài, mật khẩu chỉ là sự kiện, hàng loạt hiện số câu', async () => {
    h.rows = [
      row({
        id: '3',
        entity: 'lessons',
        diff: {
          old: { body_md: { len: 10, md5: 'aaaaaaaa11' } },
          new: { body_md: { len: 1200, md5: 'bbbbbbbb22' } },
        },
      }),
      row({ id: '2', action: 'password_change', entity: 'space_secrets', diff: {} }),
      row({
        id: '1',
        action: 'bulk_insert',
        entity: 'questions',
        diff: { n: 1000, sample_numbers: [1, 2, 3] },
      }),
    ];
    renderAt('/admin/audit');
    for (const b of screen.getAllByRole('button', { name: /Xem chi tiết/ }))
      await userEvent.click(b);
    expect(screen.getByText(/1\.200 ký tự/)).toBeTruthy();
    expect(screen.getByText('bbbbbbbb')).toBeTruthy();
    expect(screen.getByText(/Nhật ký không bao giờ lưu mật khẩu/)).toBeTruthy();
    expect(screen.getByText('1.000 dòng trong một lần ghi')).toBeTruthy();
    expect(screen.getByText('Câu số: 1, 2, 3 …')).toBeTruthy();
  });

  it('đổi mật khẩu tài khoản không bị ghi nhầm là mật khẩu không gian (D-71)', async () => {
    h.rows = [row({ id: '1', action: 'password_change', entity: 'profiles', diff: {} })];
    renderAt('/admin/audit');
    await userEvent.click(screen.getByRole('button', { name: /Xem chi tiết/ }));
    expect(screen.getByText(/đặt lại mật khẩu của tài khoản này/)).toBeTruthy();
    expect(screen.queryByText(/Mật khẩu của không gian/)).toBeNull();
  });

  it('bộ lọc đọc từ URL; bấm người làm / không gian thì lọc, có chip bỏ lọc', async () => {
    h.rows = [row({})];
    renderAt('/admin/audit?entity=items&from=2026-12-01');
    expect(lastFilters()).toMatchObject({ entity: 'items', from: '2026-12-01', space: null });

    await userEvent.click(screen.getByRole('button', { name: 'Huy (admin)' }));
    expect(loc()).toBe(`/admin/audit?entity=items&from=2026-12-01&actor=${ACTOR}`);
    expect(lastFilters().actor).toBe(ACTOR);
    expect(screen.getByText('Người làm: Huy')).toBeTruthy();

    await userEvent.click(screen.getByRole('button', { name: 'Trong Không gian A' }));
    expect(lastFilters().space).toBe(SPACE);

    await userEvent.click(screen.getByRole('button', { name: 'Bỏ lọc theo người làm' }));
    expect(lastFilters().actor).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'Xoá bộ lọc' }));
    expect(loc()).toBe('/admin/audit');
  });

  it('không gian trong thùng rác vẫn có tên (kèm nhãn thùng rác) và chọn lọc được', async () => {
    h.rows = [row({ space_id: TRASHED })];
    renderAt(`/admin/audit?space=${TRASHED}`);
    expect(h.spaceCalls.every((e) => e !== false)).toBe(true);
    expect(lastFilters().space).toBe(TRASHED);
    expect(
      screen.getByRole('button', { name: 'Trong Không gian T (trong thùng rác)' }),
    ).toBeTruthy();
    expect(screen.queryByText('Không gian đã xoá')).toBeNull();
    expect(screen.getAllByText('Không gian T (trong thùng rác)').length).toBeGreaterThan(0);
  });

  it('không gian đã xoá hẳn: nhãn "Không gian đã xoá"', () => {
    const gone = '33333333-4444-4555-8666-777777777777';
    h.rows = [row({ space_id: gone })];
    renderAt('/admin/audit');
    expect(screen.getByRole('button', { name: 'Trong Không gian đã xoá' })).toBeTruthy();
  });

  it('khoảng ngày ngược: báo lỗi, không tải', () => {
    renderAt('/admin/audit?from=2026-12-21&to=2026-12-01');
    expect(screen.getByText('Ngày bắt đầu đang sau ngày kết thúc.')).toBeTruthy();
    expect(h.calls[h.calls.length - 1]?.enabled).toBe(false);
  });

  it('trống khi chưa có dòng nào', () => {
    renderAt('/admin/audit');
    expect(screen.getByText('Chưa có dòng nhật ký nào')).toBeTruthy();
  });

  it('trống khi có bộ lọc: nút xoá bộ lọc', async () => {
    renderAt('/admin/audit?action=trash');
    expect(screen.getByText('Không có dòng nào khớp bộ lọc')).toBeTruthy();
    await userEvent.click(screen.getAllByRole('button', { name: 'Xoá bộ lọc' })[0]!);
    expect(loc()).toBe('/admin/audit');
  });

  it('còn trang sau: nút Tải thêm; hết thì báo', async () => {
    h.rows = [row({})];
    h.hasNext = true;
    const { unmount } = renderAt('/admin/audit');
    await userEvent.click(screen.getByRole('button', { name: 'Tải thêm' }));
    expect(h.fetchNext).toHaveBeenCalled();
    unmount();
    h.hasNext = false;
    renderAt('/admin/audit');
    expect(screen.getByText('Đã hiện hết nhật ký.')).toBeTruthy();
  });

  it('người làm hệ thống / tài khoản đã xoá không bấm lọc được', () => {
    h.rows = [
      row({ id: '2', actor_id: null, actor_name: null, actor_role: 'system' }),
      row({ id: '1', actor_name: null }),
    ];
    renderAt('/admin/audit');
    expect(screen.getByText('Hệ thống')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tài khoản không rõ tên (admin)' })).toBeTruthy();
  });
});

describe('AuditTab', () => {
  const space = { id: SPACE, title: 'Không gian A' } as Space;

  it('lọc cố định theo không gian, không có ô chọn không gian, giữ ?tab khi lọc', async () => {
    h.rows = [row({})];
    renderAt('/admin/spaces/x?tab=audit', <AuditTab space={space} />);
    expect(lastFilters().space).toBe(SPACE);
    expect(screen.queryByText('Không gian', { selector: 'label' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Trong Không gian A' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Huy (admin)' }));
    expect(loc()).toBe(`/admin/spaces/x?tab=audit&actor=${ACTOR}`);
    expect(lastFilters()).toMatchObject({ space: SPACE, actor: ACTOR });
  });

  it('không tải danh sách không gian (không dùng tới trong tab)', () => {
    renderAt('/admin/spaces/x?tab=audit', <AuditTab space={space} />);
    expect(h.spaceCalls.length).toBeGreaterThan(0);
    expect(h.spaceCalls.every((e) => e === false)).toBe(true);
  });
});
