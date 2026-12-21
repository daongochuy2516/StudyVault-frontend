import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ImportRun, UndoImportVars, UndoResult } from '../../../api/imports';
import { ApiError } from '../../../api/errors';
import { ToastProvider } from '../../../components/ui';
import { ImportHistoryPanel } from './ImportHistoryPanel';

const m = vi.hoisted(() => ({
  runs: [] as ImportRun[],
  pending: false,
  undo: vi.fn<(v: UndoImportVars) => Promise<UndoResult>>(),
  runsArgs: [] as unknown[][],
}));

vi.mock('../../../api/imports', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/imports')>();
  const { fakeMutation: fake } = await import('./testing');
  return {
    ...actual,
    useImportRuns: (...args: unknown[]) => {
      m.runsArgs.push(args);
      return {
        data: m.pending ? undefined : m.runs,
        isPending: m.pending,
        isError: false,
        refetch: vi.fn<() => void>(),
      };
    },
    useUndoImportRun: () => fake(m.undo),
  };
});

function makeRun(id: string, patch: Partial<ImportRun> = {}): ImportRun {
  return {
    id,
    kind: 'quiz',
    mode: 'append',
    actor_id: 'u1',
    actor_name: 'Quản trị',
    source: { via: 'ai-paste', template: 'quiz-extract', templateVersion: 3 },
    stats: { inserted: 2, updated: 1, deleted: 0, sections_created: 0 },
    inserted_count: 2,
    sections_created_count: 0,
    deleted_count: 0,
    snapshot_bytes: 900,
    undoable: true,
    created_at: '2026-12-01T08:00:00Z',
    undone_at: null,
    undone_by: null,
    undone_by_name: null,
    latest: false,
    stale: false,
    ...patch,
  };
}

function renderPanel(kind: 'quiz' | 'lesson' = 'quiz', onUndone?: () => void) {
  return render(
    <ToastProvider>
      <ImportHistoryPanel itemId="item1" kind={kind} onUndone={onUndone} />
    </ToastProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  m.pending = false;
  m.runs = [];
  m.undo.mockResolvedValue({ restored: 1, deleted: 2, reinserted: 0 });
});

describe('ImportHistoryPanel', () => {
  it('theo dõi quiz / bài học trong cache (kind) để lần nhập mới hiện ngay (review W5 #3)', () => {
    m.runsArgs = [];
    renderPanel('lesson');
    expect(m.runsArgs[0]).toEqual(['item1', { kind: 'lesson' }]);
  });

  it('chưa có lần nhập nào', () => {
    renderPanel();
    expect(screen.getByRole('heading', { name: 'Lịch sử nhập' })).toBeVisible();
    expect(screen.getByText('Chưa có lần nhập nào.')).toBeVisible();
  });

  it('đang tải', () => {
    m.pending = true;
    renderPanel();
    expect(screen.getByRole('status')).toHaveTextContent(/Đang tải/);
  });

  it('chỉ lần mới nhất chưa hoàn tác có nút Hoàn tác; hiện mẫu, mẫu đã sửa, đã hoàn tác', () => {
    m.runs = [
      makeRun('r2', {
        latest: true,
        mode: 'replace_all',
        source: { via: 'ai-paste', template: 'quiz-extract', templateVersion: 3, override: true },
      }),
      makeRun('r1', {
        undone_at: '2026-12-01T09:00:00Z',
        undone_by_name: 'Biên tập',
        source: { via: 'file' },
      }),
    ];
    renderPanel();
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0]!).getByText('Thay toàn bộ')).toBeVisible();
    expect(within(items[0]!).getByText('Mới nhất')).toBeVisible();
    expect(within(items[0]!).getByText('Mẫu đã sửa')).toBeVisible();
    expect(within(items[0]!).getByText(/Mẫu .* v3/)).toBeVisible();
    expect(within(items[0]!).getByRole('button', { name: /Hoàn tác lần nhập lúc/ })).toBeVisible();
    expect(within(items[1]!).getByText('Đã hoàn tác')).toBeVisible();
    expect(within(items[1]!).getByText(/Hoàn tác bởi Biên tập/)).toBeVisible();
    expect(within(items[1]!).getByText(/Từ file/)).toBeVisible();
    expect(within(items[1]!).queryByRole('button')).toBeNull();
  });

  it('lần mới nhất quá lớn để hoàn tác / đã dọn ảnh chụp', () => {
    m.runs = [makeRun('r1', { latest: true, undoable: false, snapshot_bytes: 9 * 1024 * 1024 })];
    const view = renderPanel();
    expect(screen.getByText(/Quá lớn để hoàn tác/)).toBeVisible();
    expect(screen.queryByRole('button', { name: /Hoàn tác/ })).toBeNull();
    view.unmount();
    m.runs = [makeRun('r1', { latest: true, undoable: false, snapshot_bytes: 500 })];
    renderPanel();
    expect(screen.getByText('Không còn bản chụp để hoàn tác')).toBeVisible();
  });

  it('hoàn tác: xác nhận → gọi undo (force=false) → gọi onUndone', async () => {
    const onUndone = vi.fn<() => void>();
    m.runs = [makeRun('r1', { latest: true })];
    const user = userEvent.setup();
    renderPanel('quiz', onUndone);
    await user.click(screen.getByRole('button', { name: /Hoàn tác lần nhập lúc/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Câu lần nhập đã thêm \(2\) bị xoá/)).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Hoàn tác' }));
    expect(m.undo).toHaveBeenCalledWith({
      runId: 'r1',
      itemId: 'item1',
      kind: 'quiz',
      force: false,
    });
    await waitFor(() => expect(onUndone).toHaveBeenCalledTimes(1));
    expect(await screen.findByText(/Đã hoàn tác: xoá 2 câu/)).toBeVisible();
  });

  it('đã sửa sau lần nhập: cảnh báo ngay, xác nhận gửi force=true', async () => {
    m.runs = [makeRun('r1', { latest: true, stale: true })];
    const user = userEvent.setup();
    renderPanel();
    expect(screen.getByText('Đã sửa sau lần nhập')).toBeVisible();
    await user.click(screen.getByRole('button', { name: /Hoàn tác lần nhập lúc/ }));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(/Hoàn tác sẽ ghi đè/)).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: 'Vẫn hoàn tác' }));
    expect(m.undo).toHaveBeenCalledWith(expect.objectContaining({ force: true }));
  });

  it('server báo stale giữa chừng: giữ hộp thoại, hỏi lại với "Vẫn hoàn tác"', async () => {
    m.runs = [makeRun('r1', { latest: true, kind: 'lesson', mode: 'lesson' })];
    m.undo.mockRejectedValueOnce(new ApiError('stale'));
    const user = userEvent.setup();
    renderPanel('lesson');
    await user.click(screen.getByRole('button', { name: /Hoàn tác lần nhập lúc/ }));
    const dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: 'Hoàn tác' }));
    const again = await within(dialog).findByRole('button', { name: 'Vẫn hoàn tác' });
    await user.click(again);
    expect(m.undo).toHaveBeenLastCalledWith({
      runId: 'r1',
      itemId: 'item1',
      kind: 'lesson',
      force: true,
    });
    expect(await screen.findByText('Đã hoàn tác: bài học về bản trước lần nhập.')).toBeVisible();
  });
});
