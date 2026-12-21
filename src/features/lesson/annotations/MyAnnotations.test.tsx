import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AnnotationRow, MyBookmark } from '../../../api/annotations';
import { createFakeDb } from '../../../api/testing';
import { ToastProvider } from '../../../components/ui';
import { MyAnnotationsSections, groupBookmarks, itemHref } from './MyAnnotations';

const fake = vi.hoisted(() => ({ client: null as unknown, account: true }));
vi.mock('../../../api/client', () => ({ db: () => fake.client }));
vi.mock('../../../auth/AuthContext', async () => ({
  AuthContext: (await import('react')).createContext(null),
  useAccountIdentity: () => (fake.account ? { userId: 'u1' } : null),
}));

function bookmark(p: Partial<MyBookmark>): MyBookmark {
  return {
    id: 'b1',
    item_id: 'i1',
    title: 'Bài 1',
    type: 'lesson',
    space_id: 's1',
    space_slug: 'triet-hoc',
    space_title: 'Triết học',
    item_slug: 'bai-1',
    anchor: { heading: 'cau-2' },
    label: 'Câu 2',
    created_at: '2026-12-02',
    ...p,
  };
}

function note(p: Partial<AnnotationRow>): AnnotationRow {
  return {
    id: 'n1',
    item_id: 'i2',
    kind: 'note',
    anchor: { page: 3, rects: [[0, 0, 1, 1]], quote: 'đoạn trên trang 3' },
    color: 'blue',
    label: null,
    note_md: 'Ôn kỹ',
    ink: null,
    created_at: '2026-12-01',
    updated_at: '2026-12-01',
    ...p,
  };
}

const deleted = vi.fn<() => void>();

function setup() {
  const f = createFakeDb({
    rpc: (fn) => {
      if (fn === 'my_bookmarks') {
        return {
          data: [
            bookmark({}),
            bookmark({
              id: 'b2',
              item_id: 'i2',
              type: 'pdf',
              title: 'Tài liệu',
              item_slug: 'tai-lieu',
              anchor: { page: 5 },
              label: 'Trang 5',
            }),
            bookmark({ id: 'b3', anchor: {}, label: null }),
          ],
        };
      }
      if (fn === 'my_annotations') return { data: [note({})] };
      if (fn === 'delete_my_annotations') {
        deleted();
        return { data: 4 };
      }
      return {};
    },
    from: () => ({
      data: [
        {
          id: 'i2',
          title: 'Tài liệu',
          slug: 'tai-lieu',
          type: 'pdf',
          deleted_at: null,
          spaces: { slug: 'triet-hoc', title: 'Triết học', deleted_at: null },
        },
      ],
    }),
  });
  fake.client = f.client;
  return f;
}

function renderSections() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <ToastProvider>
          <MyAnnotationsSections />
        </ToastProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  fake.account = true;
  deleted.mockReset();
});

describe('itemHref / groupBookmarks', () => {
  it('bài học → #h-<slug>, PDF → ?page= (trang 1 không thêm)', () => {
    expect(itemHref('s', 'i', { heading: 'cau-2' })).toBe('/s/s/i#h-cau-2');
    expect(itemHref('s', 'i', { page: 4 })).toBe('/s/s/i?page=4');
    expect(itemHref('s', 'i', { page: 1 })).toBe('/s/s/i');
  });

  it('gom theo mục, giữ thứ tự mới nhất trước', () => {
    const groups = groupBookmarks([
      bookmark({ id: 'a', item_id: 'x' }),
      bookmark({ id: 'b', item_id: 'y' }),
      bookmark({ id: 'c', item_id: 'x' }),
    ]);
    expect(groups.map((g) => [g.itemId, g.rows.map((r) => r.id)])).toEqual([
      ['x', ['a', 'c']],
      ['y', ['b']],
    ]);
  });
});

describe('MyAnnotationsSections', () => {
  it('Dấu trang và Ghi chú của tôi gom theo mục, link tới đúng chỗ', async () => {
    setup();
    renderSections();
    const bookmarks = await screen.findByRole('region', { name: 'Dấu trang' });
    await waitFor(() =>
      expect(within(bookmarks).getByRole('link', { name: 'Câu 2' })).toBeVisible(),
    );
    expect(within(bookmarks).getByRole('link', { name: 'Câu 2' })).toHaveAttribute(
      'href',
      '/s/triet-hoc/bai-1#h-cau-2',
    );
    expect(within(bookmarks).getByRole('link', { name: 'Trang 5' })).toHaveAttribute(
      'href',
      '/s/triet-hoc/tai-lieu?page=5',
    );
    expect(within(bookmarks).getByRole('link', { name: 'Đầu bài' })).toHaveAttribute(
      'href',
      '/s/triet-hoc/bai-1',
    );

    const notes = screen.getByRole('region', { name: 'Ghi chú của tôi' });
    await waitFor(() => expect(within(notes).getByText('“đoạn trên trang 3”')).toBeVisible());
    expect(within(notes).getByText('Ôn kỹ')).toBeVisible();
    expect(within(notes).getByRole('link', { name: 'Tài liệu' })).toHaveAttribute(
      'href',
      '/s/triet-hoc/tai-lieu',
    );
    expect(within(notes).getByText('“đoạn trên trang 3”').closest('a')).toHaveAttribute(
      'href',
      '/s/triet-hoc/tai-lieu?page=3',
    );
  });

  it('xoá mọi ghi chú và dấu trang qua delete_my_annotations sau khi xác nhận', async () => {
    const f = setup();
    const user = userEvent.setup();
    renderSections();
    await user.click(await screen.findByRole('button', { name: 'Xoá mọi ghi chú và dấu trang' }));
    const dialog = await screen.findByRole('dialog', { name: 'Xoá mọi ghi chú và dấu trang?' });
    await user.click(within(dialog).getByRole('button', { name: 'Xoá mọi ghi chú và dấu trang' }));
    await waitFor(() => expect(deleted).toHaveBeenCalledTimes(1));
    expect(f.rpcCalls.find((c) => c.fn === 'delete_my_annotations')?.args).toEqual({
      p_item_id: null,
      p_kinds: null,
    });
    expect(await screen.findByText('Đã xoá 4 dòng')).toBeVisible();
  });

  it('không phải tài khoản: không hiện gì, không gọi server', () => {
    fake.account = false;
    const f = setup();
    const { container } = renderSections();
    expect(container.querySelector('[data-me-annotations]')).toBeNull();
    expect(f.rpcCalls).toEqual([]);
  });
});
