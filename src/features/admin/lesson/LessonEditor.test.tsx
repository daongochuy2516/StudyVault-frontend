import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../../../api/errors';
import type { Item } from '../../../api/items';
import type { Lesson, SaveLessonInput, SaveLessonResult } from '../../../api/lessons';
import { ToastProvider } from '../../../components/ui';
import { computeToc, readingMinutes } from '../../../formats/svlf';
import { LessonEditor } from './LessonEditor';
import { draftStorageKey, type StoredLessonDraft } from './lessonDraft';

type SaveVars = SaveLessonInput & { baseUpdatedAt?: string | null };

const saveAsync = vi.fn<(vars: SaveVars) => Promise<SaveLessonResult>>();
const uploadAsync = vi.fn<(vars: unknown) => Promise<unknown>>(() => Promise.resolve({}));
const updateMutate = vi.fn<(vars: unknown, opts?: unknown) => void>();

vi.mock('../../../api/lessons', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/lessons')>();
  return {
    ...actual,
    useSaveLesson: () => ({ mutateAsync: saveAsync, isPending: false }),
  };
});

vi.mock('../../../api/assets', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/assets')>();
  return {
    ...actual,
    useSpaceAssets: () => ({ data: [], isPending: false }),
    useAssetMutations: () => ({ upload: { mutateAsync: uploadAsync, isPending: false } }),
    useAssetUrls: () => ({ resolve: () => null, pending: false }),
  };
});

vi.mock('../../../api/items', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/items')>();
  return {
    ...actual,
    useItemMutations: () => ({ update: { mutate: updateMutate, isPending: false } }),
  };
});

vi.mock('../../../api/spaces', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../api/spaces')>();
  return { ...actual, useAdminSpace: () => ({ data: { slug: 'toan' } }) };
});

const BASE = '2026-03-01T10:00:00.123456+00:00';
const FRESH = '2026-03-01T10:05:00.654321+00:00';

const item: Item = {
  id: 'it1',
  title: 'Hàm số',
  slug: 'ham-so',
  type: 'lesson',
  status: 'draft',
  group_label: null,
  summary: null,
  space_id: 'sp1',
  sort_order: 0,
  created_at: '2026-01-01T00:00:00Z',
  updated_at: '2026-01-01T00:00:00Z',
  created_by: null,
  deleted_at: null,
  deleted_by: null,
  links: null,
};

function makeLesson(extra: Partial<Lesson> = {}): Lesson {
  return {
    item_id: 'it1',
    space_id: 'sp1',
    title: 'Hàm số',
    summary: null,
    body_md: '## Mở đầu\n\nNội dung.',
    layout: 'flow',
    tags: [],
    toc: [],
    reading_minutes: 1,
    source: null,
    updated_at: BASE,
    assets: [],
    ...extra,
  };
}

function result(extra: Partial<SaveLessonResult> = {}): SaveLessonResult {
  return { item_id: 'it1', updated_at: FRESH, toc: [], reading_minutes: 1, tags: [], ...extra };
}

const refetchLesson = vi.fn<() => Promise<Lesson | undefined>>();
const onReload = vi.fn<() => Promise<void>>(() => Promise.resolve());

function renderEditor(path = '/admin/spaces/sp1/lesson/it1', lesson = makeLesson()) {
  const router = createMemoryRouter(
    [
      {
        path: '/admin/spaces/sp1/lesson/it1',
        element: (
          <LessonEditor
            item={item}
            lesson={lesson}
            spaceId="sp1"
            latestUpdatedAt={lesson.updated_at}
            refetchLesson={refetchLesson}
            onReload={onReload}
          />
        ),
      },
      { path: '/admin/spaces/sp1', element: <p>Trang không gian</p> },
    ],
    { initialEntries: [path] },
  );
  render(
    <ToastProvider>
      <RouterProvider router={router} />
    </ToastProvider>,
  );
  return router;
}

function body(): HTMLTextAreaElement {
  return screen.getByLabelText('Thân bài (Markdown)');
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  saveAsync.mockResolvedValue(result());
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('LessonEditor', () => {
  it('lưu chỉ phần đổi, kèm toc + reading_minutes và mốc updated_at nguyên vẹn', async () => {
    const user = userEvent.setup();
    renderEditor();
    const save = screen.getByRole('button', { name: 'Lưu' });
    expect(save).toBeDisabled();

    const next = '## Mở đầu\n\nNội dung.\n\n## Phần hai\n\nThêm.';
    fireEvent.change(body(), { target: { value: next } });
    expect(save).toBeEnabled();
    await user.click(save);

    expect(saveAsync).toHaveBeenCalledTimes(1);
    expect(saveAsync.mock.calls[0]![0]).toEqual({
      body_md: next,
      toc: computeToc(next),
      reading_minutes: readingMinutes(next),
      baseUpdatedAt: BASE,
    });
    expect(await screen.findByText('Đã lưu bài học.')).toBeInTheDocument();
    expect(save).toBeDisabled();

    // Lần lưu sau dùng mốc server vừa trả về.
    fireEvent.change(body(), { target: { value: `${next}\n\nNữa.` } });
    await user.click(save);
    expect(saveAsync.mock.calls[1]![0].baseUpdatedAt).toBe(FRESH);
  });

  it('chỉ đổi tiêu đề → không gửi body_md / toc', async () => {
    const user = userEvent.setup();
    renderEditor();
    const title = screen.getByLabelText(/Tiêu đề/, { selector: 'input' });
    await user.clear(title);
    await user.type(title, 'Hàm số bậc hai');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    expect(saveAsync.mock.calls[0]![0]).toEqual({ title: 'Hàm số bậc hai', baseUpdatedAt: BASE });
  });

  it('nút Đậm bọc vùng chọn', async () => {
    const user = userEvent.setup();
    renderEditor();
    const ta = body();
    ta.focus();
    ta.setSelectionRange(11, 19); // "Nội dung"
    await user.click(screen.getByRole('button', { name: 'Đậm (Ctrl B)' }));
    expect(ta.value).toBe('## Mở đầu\n\n**Nội dung**.');
  });

  it('xung đột → Ghi đè đọc lại bài và lưu với mốc mới', async () => {
    const user = userEvent.setup();
    saveAsync.mockRejectedValueOnce(new ApiError('edit_conflict'));
    refetchLesson.mockResolvedValue(makeLesson({ updated_at: FRESH, body_md: 'Bản người khác.' }));
    renderEditor();
    fireEvent.change(body(), { target: { value: 'Bản của tôi.' } });
    await user.click(screen.getByRole('button', { name: 'Lưu' }));

    const dialog = await screen.findByRole('dialog', { name: 'Bài học đã thay đổi trên máy chủ' });
    expect(dialog).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ghi đè bằng bản của tôi' }));

    await waitFor(() => expect(saveAsync).toHaveBeenCalledTimes(2));
    expect(refetchLesson).toHaveBeenCalledTimes(1);
    expect(saveAsync.mock.calls[1]![0]).toMatchObject({
      body_md: 'Bản của tôi.',
      baseUpdatedAt: FRESH,
    });
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Bài học đã thay đổi trên máy chủ' })).toBeNull(),
    );
  });

  it('Ghi đè so với bản mới nhất: chỉ đổi tiêu đề, người khác đổi thân bài → gửi cả thân bài', async () => {
    const user = userEvent.setup();
    saveAsync.mockRejectedValueOnce(new ApiError('edit_conflict'));
    refetchLesson.mockResolvedValue(makeLesson({ updated_at: FRESH, body_md: 'Bản người khác.' }));
    renderEditor();
    const title = screen.getByLabelText(/Tiêu đề/, { selector: 'input' });
    await user.clear(title);
    await user.type(title, 'Tên mới');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    expect(saveAsync.mock.calls[0]![0]).toEqual({ title: 'Tên mới', baseUpdatedAt: BASE });
    await user.click(await screen.findByRole('button', { name: 'Ghi đè bằng bản của tôi' }));

    await waitFor(() => expect(saveAsync).toHaveBeenCalledTimes(2));
    const mine = '## Mở đầu\n\nNội dung.';
    expect(saveAsync.mock.calls[1]![0]).toEqual({
      title: 'Tên mới',
      body_md: mine,
      toc: computeToc(mine),
      reading_minutes: readingMinutes(mine),
      baseUpdatedAt: FRESH,
    });
  });

  it('xung đột → Tải bản mới nhất bỏ bản nháp và dựng lại', async () => {
    const user = userEvent.setup();
    saveAsync.mockRejectedValueOnce(new ApiError('edit_conflict'));
    renderEditor();
    fireEvent.change(body(), { target: { value: 'Bản của tôi.' } });
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    await user.click(await screen.findByRole('button', { name: 'Tải bản mới nhất' }));
    expect(onReload).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem(draftStorageKey('it1'))).toBeNull();
  });

  it('tự lưu bản nháp vào localStorage sau khi gõ', async () => {
    vi.useFakeTimers();
    try {
      renderEditor();
      fireEvent.change(body(), { target: { value: 'Đang viết dở.' } });
      act(() => {
        vi.advanceTimersByTime(1000);
      });
      const raw = localStorage.getItem(draftStorageKey('it1'));
      expect(raw).not.toBeNull();
      const stored = JSON.parse(raw!) as StoredLessonDraft;
      expect(stored.baseUpdatedAt).toBe(BASE);
      expect(stored.fields.body).toBe('Đang viết dở.');
    } finally {
      vi.useRealTimers();
    }
  });

  it('có bản nháp cũ → hỏi khôi phục; Khôi phục nạp lại chữ và mốc của bản nháp', async () => {
    const user = userEvent.setup();
    const draft: StoredLessonDraft = {
      version: 1,
      itemId: 'it1',
      baseUpdatedAt: '2026-02-01T00:00:00+00:00',
      savedAt: Date.now(),
      fields: { title: 'Hàm số', summary: '', tags: [], layout: 'flow', body: 'Bản nháp.' },
    };
    localStorage.setItem(draftStorageKey('it1'), JSON.stringify(draft));
    renderEditor();
    expect(screen.getByText(/Có bản nháp chưa lưu trên máy này/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Khôi phục' }));
    expect(body().value).toBe('Bản nháp.');
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    expect(saveAsync.mock.calls[0]![0].baseUpdatedAt).toBe('2026-02-01T00:00:00+00:00');
  });

  it('Bỏ bản nháp → giữ bản trên server và xoá bản nháp', async () => {
    const user = userEvent.setup();
    const draft: StoredLessonDraft = {
      version: 1,
      itemId: 'it1',
      baseUpdatedAt: BASE,
      savedAt: Date.now(),
      fields: { title: 'Hàm số', summary: '', tags: [], layout: 'flow', body: 'Bản nháp.' },
    };
    localStorage.setItem(draftStorageKey('it1'), JSON.stringify(draft));
    renderEditor();
    await user.click(screen.getByRole('button', { name: 'Bỏ bản nháp' }));
    expect(body().value).toBe('## Mở đầu\n\nNội dung.');
    expect(localStorage.getItem(draftStorageKey('it1'))).toBeNull();
  });

  it('đang hỏi khôi phục bản nháp → khoá ô soạn; trả lời xong mở khoá và focus vào thân bài', async () => {
    const user = userEvent.setup();
    const draft: StoredLessonDraft = {
      version: 1,
      itemId: 'it1',
      baseUpdatedAt: BASE,
      savedAt: Date.now(),
      fields: { title: 'Hàm số', summary: '', tags: [], layout: 'flow', body: 'Bản nháp.' },
    };
    localStorage.setItem(draftStorageKey('it1'), JSON.stringify(draft));
    renderEditor();
    expect(body()).toBeDisabled();
    expect(screen.getByLabelText(/Tiêu đề/, { selector: 'input' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Đậm (Ctrl B)' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Khôi phục' }));
    expect(body()).toBeEnabled();
    expect(body().value).toBe('Bản nháp.');
    await waitFor(() => expect(body()).toHaveFocus());
  });

  it('tải lại ngay sau khi gõ (trước khi tự lưu chạy) → vẫn ghi bản nháp', () => {
    renderEditor();
    fireEvent.change(body(), { target: { value: 'Vừa gõ xong.' } });
    expect(localStorage.getItem(draftStorageKey('it1'))).toBeNull();
    fireEvent(window, new Event('pagehide'));
    const stored = JSON.parse(localStorage.getItem(draftStorageKey('it1'))!) as StoredLessonDraft;
    expect(stored.fields.body).toBe('Vừa gõ xong.');
    expect(stored.baseUpdatedAt).toBe(BASE);
  });

  it('rời trang khi chưa lưu → hỏi; Ở lại giữ nguyên trang', async () => {
    const user = userEvent.setup();
    const router = renderEditor();
    fireEvent.change(body(), { target: { value: 'Chưa lưu.' } });
    await act(() => router.navigate('/admin/spaces/sp1'));
    const stay = await screen.findByRole('button', { name: 'Ở lại' });
    await user.click(stay);
    expect(router.state.location.pathname).toBe('/admin/spaces/sp1/lesson/it1');

    await act(() => router.navigate('/admin/spaces/sp1'));
    await user.click(await screen.findByRole('button', { name: 'Rời trang' }));
    expect(await screen.findByText('Trang không gian')).toBeInTheDocument();
  });

  it('màn hẹp: tab Soạn / Xem trước nằm trên URL', async () => {
    vi.stubGlobal(
      'matchMedia',
      (query: string) =>
        ({
          matches: false,
          media: query,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList,
    );
    const user = userEvent.setup();
    const router = renderEditor();
    expect(screen.getByRole('tab', { name: 'Soạn' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.queryByRole('tabpanel', { name: 'Xem trước' })).toBeNull();
    await user.click(screen.getByRole('tab', { name: 'Xem trước' }));
    expect(router.state.location.search).toBe('?view=preview');
    expect(screen.getByRole('tabpanel', { name: 'Xem trước' })).toBeInTheDocument();
  });

  it('mở thẳng ?view=preview trên màn hẹp hiện bản xem trước', () => {
    vi.stubGlobal(
      'matchMedia',
      () =>
        ({
          matches: false,
          addEventListener: () => {},
          removeEventListener: () => {},
        }) as unknown as MediaQueryList,
    );
    renderEditor('/admin/spaces/sp1/lesson/it1?view=preview');
    expect(screen.getByRole('tab', { name: 'Xem trước' })).toHaveAttribute('aria-selected', 'true');
  });

  it('thiếu tiêu đề → báo lỗi, không gọi lưu', async () => {
    const user = userEvent.setup();
    renderEditor();
    await user.clear(screen.getByLabelText(/Tiêu đề/, { selector: 'input' }));
    await user.click(screen.getByRole('button', { name: 'Lưu' }));
    expect(saveAsync).not.toHaveBeenCalled();
    expect(screen.getByLabelText(/Tiêu đề/, { selector: 'input' })).toHaveAttribute(
      'aria-invalid',
      'true',
    );
  });
});
