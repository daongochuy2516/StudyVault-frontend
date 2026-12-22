import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../api/errors';
import type { Item } from '../../../api/items';
import { ToastProvider } from '../../../components/ui';
import QuizEditorPage from './QuizEditorPage';
import { makeQuiz } from './testing';

const item = {
  id: 'item1',
  space_id: 'sp1',
  type: 'quiz',
  slug: 'trac-nghiem',
  title: 'Trắc nghiệm',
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
    useSpaceItems: () => ok([item]),
    useItemMutations: () => ({
      update: {
        mutate: vi.fn<() => void>(),
        mutateAsync: vi.fn<() => Promise<void>>(),
        isPending: false,
      },
    }),
  };
});

vi.mock('../../../api/quizzes', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/quizzes')>();
  return { ...actual, useQuiz: () => ok(makeQuiz()) };
});

vi.mock('../../../api/spaces', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/spaces')>();
  return {
    ...actual,
    useAdminSpace: () => ok({ id: 'sp1', slug: 'triet' }),
    useSpaceRights: (id: string) => {
      h.rightsFor(id);
      return { ...h.rights, isFetching: false, refetch: h.refetch };
    },
  };
});

// Ảnh của không gian (batch E): trang soạn ký URL cho ảnh quiz dùng được.
vi.mock('../../../api/assets', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/assets')>();
  return {
    ...actual,
    useSpaceAssets: () => ok([]),
    useAssetUrls: () => ({ resolve: () => undefined, pending: false }),
  };
});

// Nội dung các tab không phải đối tượng của test này.
vi.mock('./QuestionsTab', () => ({ QuestionsTab: () => <p>questions-tab</p> }));
vi.mock('./SettingsTab', () => ({ SettingsTab: () => null }));
vi.mock('./IoTab', () => ({ IoTab: () => null }));
vi.mock('./StatsTab', () => ({ StatsTab: () => null }));

function renderPage() {
  return render(
    <ToastProvider>
      <MemoryRouter initialEntries={['/admin/spaces/sp1/quiz/item1']}>
        <Routes>
          <Route path="/admin/spaces/:spaceId/quiz/:itemId" element={<QuizEditorPage />} />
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

describe('QuizEditorPage: quyền sửa không gian (biên tập viên, 011)', () => {
  beforeEach(() => {
    h.refetch.mockReset();
    h.rightsFor.mockReset();
  });

  it('sửa được: hiện trình soạn', () => {
    h.rights = rights(true);
    renderPage();
    expect(screen.getByRole('tablist')).toBeInTheDocument();
    expect(screen.getByText('questions-tab')).toBeInTheDocument();
    // Hỏi quyền đúng không gian trên URL, không phải không gian nào khác.
    expect(h.rightsFor).toHaveBeenCalledWith('sp1');
    expect(h.rightsFor.mock.calls.every(([id]) => id === 'sp1')).toBe(true);
  });

  it('không sửa được (đọc được mục công khai của người khác): như không tồn tại', () => {
    h.rights = rights(false);
    renderPage();
    expect(screen.getByText('Không tìm thấy quiz')).toBeInTheDocument();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByText('questions-tab')).toBeNull();
  });

  it('đang hỏi quyền: hiện khung xương, chưa hiện trình soạn', () => {
    h.rights = {
      isPending: true,
      isError: false,
      error: null,
      fetchStatus: 'fetching',
    };
    renderPage();
    expect(screen.queryByRole('tablist')).toBeNull();
    expect(screen.queryByText('Không tìm thấy quiz')).toBeNull();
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
    expect(screen.getByText('Không tìm thấy quiz')).toBeInTheDocument();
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
    expect(screen.queryByRole('tablist')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(h.refetch).toHaveBeenCalled();
  });

  it('đọc lại nền lỗi khi đã biết quyền: giữ trình soạn', () => {
    h.rights = { ...rights(true), isError: true, error: new ApiError('network') };
    renderPage();
    expect(screen.getByRole('tablist')).toBeInTheDocument();
  });
});
