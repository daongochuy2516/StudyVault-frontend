import { act, render, screen } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ItemFile } from '../../api/itemFiles';
import type { PdfViewerProps } from '../../components/pdf';
import HtmlItemView from './HtmlItemView';
import PdfItemView, { pageFromSearch } from './PdfItemView';

type Q<T> = {
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  data: T | undefined;
  error: unknown;
  dataUpdatedAt: number;
  refetch: () => Promise<unknown>;
};

function q<T>(data: T, extra: Partial<Q<T>> = {}): Q<T> {
  return {
    isPending: false,
    isError: false,
    isFetching: false,
    data,
    error: null,
    dataUpdatedAt: 0,
    refetch: vi.fn<() => Promise<unknown>>(() => Promise.resolve()),
    ...extra,
  };
}

const h = vi.hoisted(() => ({
  file: null as unknown as Q<ItemFile | null>,
  signed: null as unknown as Q<string | null>,
  text: null as unknown as Q<string | null>,
  signedPaths: [] as (string | null | undefined)[],
  textEnabled: [] as (boolean | undefined)[],
  viewer: [] as PdfViewerProps[],
}));

vi.mock('../../api/itemFiles', async (orig) => ({
  ...(await orig<typeof import('../../api/itemFiles')>()),
  useItemFile: () => h.file,
  useContentText: (_path: string | null | undefined, opts?: { enabled?: boolean }) => {
    h.textEnabled.push(opts?.enabled);
    return h.text;
  },
}));
vi.mock('../../api/files', () => ({
  useSignedFileUrl: (path: string | null | undefined) => {
    h.signedPaths.push(path);
    return h.signed;
  },
}));
vi.mock('../../components/pdf', () => ({
  PdfViewerLazy: (p: PdfViewerProps) => {
    h.viewer.push(p);
    return <p>viewer {p.src}</p>;
  },
}));
vi.mock('../../components/html/HtmlFrame', () => ({
  HtmlFrame: (p: { html: string; title: string }) => (
    <p>
      frame {p.title}: {p.html}
    </p>
  ),
}));

function file(p: Partial<ItemFile> = {}): ItemFile {
  return {
    item_id: 'it1',
    storage_path: 'sp1/it1/u-de.pdf',
    original_name: 'de.pdf',
    mime: 'application/pdf',
    size_bytes: 1000,
    sha256: null,
    page_count: 12,
    allow_download: false,
    created_at: '',
    updated_at: '',
    ...p,
  };
}

function Where() {
  const loc = useLocation();
  return <p data-testid="where">{loc.search}</p>;
}

beforeEach(() => {
  h.file = q<ItemFile | null>(file());
  h.signed = q<string | null>('https://files.example/signed?sig=1', { dataUpdatedAt: 1 });
  h.text = q<string | null>('<h1>Xin chào</h1>');
  h.signedPaths = [];
  h.textEnabled = [];
  h.viewer = [];
});

describe('pageFromSearch', () => {
  it('số nguyên ≥ 1, còn lại là 1', () => {
    expect(pageFromSearch('7')).toBe(7);
    expect(pageFromSearch(null)).toBe(1);
    expect(pageFromSearch('0')).toBe(1);
    expect(pageFromSearch('-3')).toBe(1);
    expect(pageFromSearch('2.5')).toBe(1);
    expect(pageFromSearch('abc')).toBe(1);
  });
});

describe('PdfItemView', () => {
  function renderPdf(path = '/s/triet/de') {
    return render(
      <MemoryRouter initialEntries={[path]}>
        <PdfItemView itemId="it1" title="Đề thi" fill={{ back: <a href="/s/triet">Quay lại</a> }} />
        <Where />
      </MemoryRouter>,
    );
  }

  it('ký URL từ storage_path, truyền allow_download và trang ?page= vào trình xem', () => {
    renderPdf('/s/triet/de?page=4');
    expect(h.signedPaths.at(-1)).toBe('sp1/it1/u-de.pdf');
    const props = h.viewer.at(-1)!;
    expect(props.src).toBe('https://files.example/signed?sig=1');
    expect(props.title).toBe('Đề thi');
    expect(props.allowDownload).toBe(false);
    expect(props.initialPage).toBe(4);
  });

  it('đổi trang: cập nhật ?page= (bỏ khi về trang 1), không gọi lại khi trùng', () => {
    renderPdf('/s/triet/de?x=1');
    const props = () => h.viewer.at(-1)!;
    act(() => props().onPageChange?.(5));
    expect(screen.getByTestId('where')).toHaveTextContent('?x=1&page=5');
    act(() => props().onPageChange?.(5));
    expect(screen.getByTestId('where')).toHaveTextContent('?x=1&page=5');
    act(() => props().onPageChange?.(1));
    expect(screen.getByTestId('where')).toHaveTextContent('?x=1');
    expect(screen.getByTestId('where')).not.toHaveTextContent('page');
  });

  it('lỗi mạng khi mở file: ký lại URL (signed URL có thể đã hết hạn); lỗi khác thì không', () => {
    h.signed = q<string | null>('https://files.example/old', {
      dataUpdatedAt: Date.now() - 3600_000,
    });
    renderPdf();
    const props = h.viewer.at(-1)!;
    props.onLoadError?.('invalid');
    expect(h.signed.refetch).not.toHaveBeenCalled();
    props.onLoadError?.('network');
    expect(h.signed.refetch).toHaveBeenCalledTimes(1);
  });

  it('vừa ký xong mà vẫn lỗi mạng: không ký lại liên tục', () => {
    h.signed = q<string | null>('https://files.example/new', { dataUpdatedAt: Date.now() });
    renderPdf();
    h.viewer.at(-1)!.onLoadError?.('network');
    expect(h.signed.refetch).not.toHaveBeenCalled();
  });

  it('mục chưa có file / không ký được URL', () => {
    h.file = q<ItemFile | null>(null);
    const { unmount } = renderPdf();
    expect(screen.getByText('Mục này chưa có file')).toBeVisible();
    unmount();
    h.file = q<ItemFile | null>(file());
    h.signed = q<string | null>(null);
    renderPdf();
    expect(screen.getByText('Không mở được file')).toBeVisible();
    expect(h.viewer).toHaveLength(0);
  });
});

describe('HtmlItemView', () => {
  it('tải nội dung qua signed URL rồi đưa vào HtmlFrame', () => {
    h.file = q<ItemFile | null>(file({ mime: 'text/html', storage_path: 'sp1/it1/u-a.html' }));
    render(<HtmlItemView itemId="it1" title="Trang A" />);
    expect(screen.getByText('frame Trang A: <h1>Xin chào</h1>')).toBeInTheDocument();
    expect(h.textEnabled.at(-1)).toBe(true);
  });

  it('file vượt 10 MB: không tải, báo quá lớn', () => {
    h.file = q<ItemFile | null>(file({ mime: 'text/html', size_bytes: 11 * 1024 * 1024 }));
    render(<HtmlItemView itemId="it1" title="Trang A" />);
    expect(h.textEnabled.at(-1)).toBe(false);
    expect(screen.getByText('Trang quá lớn (tối đa 10 MB).')).toBeVisible();
  });

  it('không đọc được nội dung → báo không mở được', () => {
    h.file = q<ItemFile | null>(file({ mime: 'text/html' }));
    h.text = q<string | null>(null);
    render(<HtmlItemView itemId="it1" title="Trang A" />);
    expect(screen.getByText('Không mở được file')).toBeVisible();
  });
});
