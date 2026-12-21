import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../api/errors';
import type { Item } from '../../../api/items';
import { ToastProvider } from '../../../components/ui';
import LessonEditorPage from './LessonEditorPage';

const item = {
  id: 'item1',
  space_id: 'sp1',
  type: 'lesson',
  slug: 'bai-1',
  title: 'Bài 1',
  status: 'draft',
} as unknown as Item;

interface RightsState {
  data?: { canEdit: boolean; canManage: boolean };
  isPending: boolean;
  isError: boolean;
  error: unknown;
  fetchStatus: 'idle' | 'fetching';
}

const h = vi.hoisted(() => ({
  rights: null as unknown as RightsState,
  refetch: vi.fn<() => Promise<unknown>>(),
  rightsFor: vi.fn<(id: string) => void>(),
}));

const ok = (data: unknown) => ({
  data,
  isPending: false,
  isError: false,
  error: null,
  isFetching: false,
  fetchStatus: 'idle',
  refetch: vi.fn<() => void>(),
});

vi.mock('../../../api/items', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/items')>();
  return {
    ...actual,
    useItem: () => ok(item),
  };
});

vi.mock('../../../api/lessons', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/lessons')>();
  return {
    ...actual,
    useLesson: () => ok({ item_id: 'item1', body_md: '', updated_at: '2026-01-01T00:00:00Z' }),
  };
});

vi.mock('../../../api/spaces', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/spaces')>();
  return {
    ...actual,
    useSpaceRights: (id: string) => {
      h.rightsFor(id);
      return { ...h.rights, isFetching: false, refetch: h.refetch };
    },
  };
});

// Trình soạn và lịch sử nhập không phải đối tượng của test này.
vi.mock('./LessonEditor', () => ({ LessonEditor: () => <p>lesson-editor</p> }));
vi.mock('../quiz/ImportHistoryPanel', () => ({ ImportHistoryPanel: () => <p>import-history</p> }));

function renderPage() {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/admin/spaces/sp1/lesson/item1']}>
        <Routes>
          <Route path="/admin/spaces/:spaceId/lesson/:itemId" element={<LessonEditorPage />} />
        </Routes>
      </MemoryRouter>
    </ToastProvider>,
  );
}

const rights = (canEdit: boolean): RightsState => ({
  data: { canEdit, canManage: canEdit },
  isPending: false,
  isError: false,
  error: null,
  fetchStatus: 'idle',
});

describe('LessonEditorPage: quyền sửa không gian (biên tập viên, 011)', () => {
  beforeEach(() => {
    h.refetch.mockReset();
    h.rightsFor.mockReset();
  });

  it('sửa được: hiện trình soạn', () => {
    h.rights = rights(true);
    renderPage();
    expect(screen.getByText('lesson-editor')).toBeInTheDocument();
    expect(screen.getByText('import-history')).toBeInTheDocument();
    // Hỏi quyền đúng không gian trên URL, không phải không gian nào khác.
    expect(h.rightsFor).toHaveBeenCalledWith('sp1');
    expect(h.rightsFor.mock.calls.every(([id]) => id === 'sp1')).toBe(true);
  });

  it('không sửa được (đọc được mục công khai của người khác): như không tồn tại', () => {
    h.rights = rights(false);
    renderPage();
    expect(screen.getByText('Không tìm thấy bài học')).toBeInTheDocument();
    expect(screen.queryByText('lesson-editor')).toBeNull();
    expect(screen.queryByText('import-history')).toBeNull();
  });

  it('đang hỏi quyền: hiện khung xương, chưa hiện trình soạn', () => {
    h.rights = {
      isPending: true,
      isError: false,
      error: null,
      fetchStatus: 'fetching',
    };
    renderPage();
    expect(screen.queryByText('lesson-editor')).toBeNull();
    expect(screen.queryByText('Không tìm thấy bài học')).toBeNull();
    // Đang tải thật (khung xương), không phải trang trống.
    expect(screen.getByRole('status')).toHaveAttribute('aria-busy', 'true');
  });

  it('lỗi not_found khi hỏi quyền: như không tồn tại', () => {
    h.rights = {
      isPending: false,
      isError: true,
      error: new ApiError('not_found'),
      fetchStatus: 'idle',
    };
    renderPage();
    expect(screen.getByText('Không tìm thấy bài học')).toBeInTheDocument();
  });

  it('lỗi mạng khi hỏi quyền: báo lỗi, bấm thử lại thì hỏi lại', async () => {
    const user = userEvent.setup();
    h.rights = {
      isPending: false,
      isError: true,
      error: new ApiError('network'),
      fetchStatus: 'idle',
    };
    renderPage();
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('lesson-editor')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(h.refetch).toHaveBeenCalled();
  });

  it('đọc lại nền lỗi khi đã biết quyền: giữ trình soạn', () => {
    h.rights = { ...rights(true), isError: true, error: new ApiError('network') };
    renderPage();
    expect(screen.getByText('lesson-editor')).toBeInTheDocument();
  });
});
