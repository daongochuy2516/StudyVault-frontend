import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PdfViewer } from './PdfViewer';
import type { PdfDocumentLike, PdfLoader, PdfPageLike } from './types';

/*
  Test component với tài liệu giả (jsdom không có canvas thật / worker pdf.js). Phần pdf.js thật
  nằm ở pdfjs.real.test.ts.
*/

const TEXTS = ['Mở đầu tài liệu', 'Chương 2: tính tổng', 'Trang ba', 'Tính tổng lần hai', 'Hết'];

interface FakeOptions {
  /** Cỡ trang (điểm PDF) theo chỉ số; mặc định 300×400. */
  sizeOf?: (index: number) => { w: number; h: number };
  cleanup?: (index: number) => void;
}

function fakePage(index: number, options: FakeOptions = {}): PdfPageLike {
  const { w, h } = options.sizeOf?.(index) ?? { w: 300, h: 400 };
  return {
    getViewport: ({ scale }) => ({
      width: w * scale,
      height: h * scale,
      transform: [scale, 0, 0, -scale, 0, h * scale],
    }),
    render: () => ({ promise: Promise.resolve(), cancel: vi.fn<() => void>() }),
    cleanup: () => options.cleanup?.(index),
    getTextContent: () =>
      Promise.resolve({
        items: [
          { str: TEXTS[index] ?? '', transform: [12, 0, 0, 12, 30, 350], width: 150, height: 12 },
        ],
      }),
  };
}

function fakeDoc(options: FakeOptions = {}): PdfDocumentLike {
  return {
    numPages: TEXTS.length,
    getPage: (n) => Promise.resolve(fakePage(n - 1, options)),
    getOutline: () =>
      Promise.resolve([
        { title: 'Chương 2', dest: 'c2', items: [{ title: 'Phần con', dest: [3], items: [] }] },
        { title: 'Trang web', dest: null, url: 'javascript:alert(1)', items: [] },
      ]),
    getDestination: (id) => Promise.resolve(id === 'c2' ? [{ num: 9, gen: 0 }] : null),
    getPageIndex: () => Promise.resolve(1),
    getData: () => Promise.resolve(new Uint8Array([37, 80, 68, 70])),
  };
}

const okLoader: PdfLoader = () => ({
  promise: Promise.resolve(fakeDoc()),
  destroy: vi.fn<() => void>(),
});

const loaderFor =
  (options: FakeOptions): PdfLoader =>
  () => ({ promise: Promise.resolve(fakeDoc(options)), destroy: vi.fn<() => void>() });

beforeEach(() => {
  // Vùng cuộn 800×600 trong jsdom (mặc định mọi kích thước là 0).
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.hasAttribute('data-pdf-scroller') ? 800 : 0;
  });
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.hasAttribute('data-pdf-scroller') ? 600 : 0;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function setup(props: Partial<Parameters<typeof PdfViewer>[0]> = {}) {
  const onPageChange = vi.fn<(page: number) => void>();
  const utils = render(
    <PdfViewer
      src="https://files.example/a.pdf"
      title="Đề thi mẫu"
      loader={okLoader}
      onPageChange={onPageChange}
      {...props}
    />,
  );
  await waitFor(() => expect(utils.container.querySelector('[data-page]')).not.toBeNull());
  const scroller = utils.container.querySelector<HTMLElement>('[data-pdf-scroller]');
  if (!scroller) throw new Error('no scroller');
  return { ...utils, onPageChange, scroller };
}

describe('PdfViewer', () => {
  it('hiện tổng số trang, chỉ dựng trang gần khung nhìn', async () => {
    const { container } = await setup();
    expect(screen.getByRole('region', { name: 'Trình xem PDF: Đề thi mẫu' })).toBeInTheDocument();
    expect(screen.getByText('/ 5')).toBeInTheDocument();
    // Vừa bề rộng 800px: trang cao ~1035px, khung 600px → trang 1 + 1 trang dự phòng.
    const pages = container.querySelectorAll('[data-page]');
    expect(pages.length).toBeLessThan(5);
    expect(pages[0]?.getAttribute('aria-label')).toBe('Trang 1');
  });

  it('mở ở initialPage và báo onPageChange (không báo trang 1 trước)', async () => {
    const { onPageChange } = await setup({ initialPage: 3 });
    await waitFor(() => expect(onPageChange).toHaveBeenLastCalledWith(3));
    expect(onPageChange.mock.calls).toEqual([[3]]);
  });

  it('pageRequest nhảy tới trang; đổi nonce thì nhảy lại cùng trang', async () => {
    const { rerender, onPageChange, scroller } = await setup({
      pageRequest: { page: 4, nonce: 1 },
    });
    await waitFor(() => expect(onPageChange).toHaveBeenLastCalledWith(4));
    fireEvent.keyDown(scroller, { key: 'PageUp' });
    await waitFor(() => expect(onPageChange).toHaveBeenLastCalledWith(3));
    const viewer = (pageRequest: { page: number; nonce: number }) => (
      <PdfViewer
        src="https://files.example/a.pdf"
        title="Đề thi mẫu"
        loader={okLoader}
        onPageChange={onPageChange}
        pageRequest={pageRequest}
      />
    );
    // Cùng nonce: không nhảy nữa (người đọc đã tự cuộn đi).
    rerender(viewer({ page: 4, nonce: 1 }));
    expect(onPageChange).toHaveBeenLastCalledWith(3);
    rerender(viewer({ page: 4, nonce: 2 }));
    await waitFor(() => expect(onPageChange).toHaveBeenLastCalledWith(4));
    // Trang ngoài phạm vi: kẹp về trang cuối.
    rerender(viewer({ page: 99, nonce: 3 }));
    await waitFor(() => expect(onPageChange).toHaveBeenLastCalledWith(5));
  });

  it('một trang ngang không đẩy các trang dọc lệch khỏi khung nhìn', async () => {
    const { container } = await setup({
      loader: loaderFor({ sizeOf: (i) => (i === 1 ? { w: 800, h: 400 } : { w: 300, h: 400 }) }),
    });
    // Vừa bề rộng theo trang 1: rộng 800 − 2×12 → đặt ở lề 12px dù trang 2 rộng hơn khung.
    await waitFor(() =>
      expect(
        Number.parseFloat(
          container.querySelector<HTMLElement>('[data-page="2"]')?.style.width ?? '0',
        ),
      ).toBeCloseTo((776 / 300) * 800, 1),
    );
    expect(container.querySelector<HTMLElement>('[data-page="1"]')?.style.left).toBe('12px');
  });

  it('trang hẹp hơn khung được căn giữa theo khung', async () => {
    const { container } = await setup();
    fireEvent.click(screen.getByRole('button', { name: 'Vừa trang' }));
    const page = container.querySelector<HTMLElement>('[data-page="1"]');
    const width = Number.parseFloat(page?.style.width ?? '0');
    expect(Number.parseFloat(page?.style.left ?? '0')).toBeCloseTo((800 - width) / 2);
  });

  it('phím → / PageDown / ← đổi trang', async () => {
    const { scroller, onPageChange } = await setup();
    fireEvent.keyDown(scroller, { key: 'ArrowRight' });
    await waitFor(() => expect(onPageChange).toHaveBeenLastCalledWith(2));
    fireEvent.keyDown(scroller, { key: 'PageDown' });
    await waitFor(() => expect(onPageChange).toHaveBeenLastCalledWith(3));
    fireEvent.keyDown(scroller, { key: 'ArrowLeft' });
    await waitFor(() => expect(onPageChange).toHaveBeenLastCalledWith(2));
  });

  it('trang tràn ngang: ←/→ để cuộn ngang, PageDown vẫn đổi trang', async () => {
    const { scroller, onPageChange } = await setup();
    vi.spyOn(scroller, 'scrollWidth', 'get').mockReturnValue(1600);
    expect(fireEvent.keyDown(scroller, { key: 'ArrowRight' })).toBe(true);
    fireEvent.keyDown(scroller, { key: 'PageDown' });
    await waitFor(() => expect(onPageChange).toHaveBeenLastCalledWith(2));
    expect(onPageChange).not.toHaveBeenCalledWith(3);
  });

  it('phím mũi tên trên thanh tab của thanh bên không đổi trang', async () => {
    const { onPageChange } = await setup();
    fireEvent.click(screen.getByRole('button', { name: 'Mục lục và ảnh thu nhỏ' }));
    const tab = screen.getByRole('tab', { name: 'Ảnh thu nhỏ' });
    expect(fireEvent.keyDown(tab, { key: 'ArrowRight' })).toBe(true);
    expect(onPageChange).not.toHaveBeenCalledWith(2);
  });

  it('trang ra khỏi khung nhìn được page.cleanup(); gỡ thì canvas thu về 0', async () => {
    const cleanup = vi.fn<(index: number) => void>();
    const { container, onPageChange, unmount } = await setup({ loader: loaderFor({ cleanup }) });
    await waitFor(() => expect(container.querySelector('[data-page="1"] canvas')).not.toBeNull());
    const canvas = container.querySelector<HTMLCanvasElement>('[data-page="1"] canvas');
    expect(canvas?.width).toBeGreaterThan(0);
    const input = screen.getByLabelText(
      'Trang hiện tại (tổng 5 trang), gõ số rồi Enter để tới trang',
    );
    fireEvent.change(input, { target: { value: '5' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(onPageChange).toHaveBeenLastCalledWith(5));
    await waitFor(() => expect(cleanup).toHaveBeenCalledWith(0));
    expect(canvas?.width).toBe(0);
    expect(cleanup).not.toHaveBeenCalledWith(4);
    unmount();
  });

  it('gõ số trang rồi Enter để nhảy', async () => {
    const { onPageChange } = await setup();
    const input = screen.getByLabelText(
      'Trang hiện tại (tổng 5 trang), gõ số rồi Enter để tới trang',
    );
    fireEvent.change(input, { target: { value: '5' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(onPageChange).toHaveBeenLastCalledWith(5));
  });

  it('phóng to / thu nhỏ / vừa trang', async () => {
    const { scroller } = await setup();
    // (800 − 24) / 400 = 194%.
    expect(screen.getByText('194%')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Phóng to' }));
    expect(screen.getByText('200%')).toBeInTheDocument();
    fireEvent.keyDown(scroller, { key: '-' });
    expect(screen.getByText('175%')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Vừa trang' }));
    // (600 − 24) / 533.3 = 108%.
    expect(screen.getByText('108%')).toBeInTheDocument();
  });

  it('nút tải chỉ có khi allowDownload', async () => {
    const first = await setup();
    expect(screen.queryByRole('button', { name: 'Tải PDF về' })).toBeNull();
    first.unmount();

    const createObjectURL = vi.fn<(obj: Blob) => string>(() => 'blob:x');
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectURL, configurable: true });
    Object.defineProperty(URL, 'revokeObjectURL', {
      value: vi.fn<(url: string) => void>(),
      configurable: true,
    });
    const click = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => undefined);
    await setup({ allowDownload: true });
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Tải PDF về' }));
    });
    expect(createObjectURL).toHaveBeenCalled();
    expect(click).toHaveBeenCalled();
  });

  it('Ctrl+F mở ô tìm, đếm và nhảy tới kết quả, tô sáng', async () => {
    const { scroller, onPageChange, container } = await setup();
    fireEvent.keyDown(scroller, { key: 'f', ctrlKey: true });
    const input = await screen.findByRole('searchbox', { name: 'Tìm chữ trong PDF' });
    fireEvent.change(input, { target: { value: 'tinh tong' } });
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('1 / 2'), {
      timeout: 3000,
    });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(onPageChange).toHaveBeenLastCalledWith(2));
    await waitFor(() => expect(container.querySelector('[data-match="active"]')).not.toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'Kết quả sau' }));
    await waitFor(() => expect(onPageChange).toHaveBeenLastCalledWith(4));
    expect(screen.getByRole('status').textContent).toBe('2 / 2');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('searchbox')).toBeNull();
  });

  it('tìm bắt đầu từ trang đang đọc, không từ trang 1', async () => {
    const { scroller, onPageChange } = await setup({ initialPage: 3 });
    fireEvent.keyDown(scroller, { key: 'f', ctrlKey: true });
    const input = await screen.findByRole('searchbox', { name: 'Tìm chữ trong PDF' });
    fireEvent.change(input, { target: { value: 'tinh tong' } });
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('2 / 2'), {
      timeout: 3000,
    });
    fireEvent.keyDown(input, { key: 'Enter' });
    await waitFor(() => expect(onPageChange).toHaveBeenLastCalledWith(4));
  });

  it('không thấy kết quả thì báo', async () => {
    const { scroller } = await setup();
    fireEvent.keyDown(scroller, { key: 'f', ctrlKey: true });
    fireEvent.change(await screen.findByRole('searchbox'), {
      target: { value: 'không có chữ này' },
    });
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Không thấy'), {
      timeout: 3000,
    });
  });

  it('mục lục nhảy trang; URL lạ trong mục lục không thành link', async () => {
    const { onPageChange } = await setup();
    fireEvent.click(screen.getByRole('button', { name: 'Mục lục và ảnh thu nhỏ' }));
    const item = await screen.findByRole('button', { name: 'Chương 2' });
    fireEvent.click(item);
    await waitFor(() => expect(onPageChange).toHaveBeenLastCalledWith(2));
    fireEvent.click(screen.getByRole('button', { name: 'Phần con' }));
    await waitFor(() => expect(onPageChange).toHaveBeenLastCalledWith(4));
    expect(screen.queryByRole('link', { name: /Trang web/ })).toBeNull();
  });

  it('tab ảnh thu nhỏ: bấm để tới trang', async () => {
    const { onPageChange } = await setup();
    fireEvent.click(screen.getByRole('button', { name: 'Mục lục và ảnh thu nhỏ' }));
    fireEvent.click(screen.getByRole('tab', { name: 'Ảnh thu nhỏ' }));
    const thumb = await screen.findByRole('button', { name: 'Tới trang 2' });
    fireEvent.click(thumb);
    await waitFor(() => expect(onPageChange).toHaveBeenLastCalledWith(2));
    expect(screen.getByRole('button', { name: 'Tới trang 2' }).getAttribute('aria-current')).toBe(
      'page',
    );
  });

  it('lỗi tải: báo theo loại lỗi và thử lại', async () => {
    const loader = vi
      .fn<PdfLoader>()
      .mockReturnValueOnce({
        promise: Promise.reject(Object.assign(new Error('x'), { kind: 'invalid' })),
        destroy: vi.fn<() => void>(),
      })
      .mockReturnValue({ promise: Promise.resolve(fakeDoc()), destroy: vi.fn<() => void>() });
    const { container } = render(<PdfViewer src="https://f/a.pdf" title="A" loader={loader} />);
    expect(await screen.findByText('File không phải PDF hợp lệ hoặc đã hỏng.')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(container.querySelector('[data-page]')).not.toBeNull());
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('toàn màn hình: không có Fullscreen API thì phủ cả cửa sổ', async () => {
    await setup();
    const region = screen.getByRole('region', { name: 'Trình xem PDF: Đề thi mẫu' });
    fireEvent.click(screen.getByRole('button', { name: 'Toàn màn hình' }));
    await waitFor(() => expect(region.className).toContain('fixed'));
    // Bỏ hẳn bo góc / viền của khung thường, chừa vùng an toàn, trang sau không cuộn.
    expect(region.className).not.toContain('rounded-xl');
    expect(region.className).not.toMatch(/(^|\s)border(\s|$)/);
    expect(region.className).toContain('pt-[env(safe-area-inset-top)]');
    expect(document.documentElement.style.overflow).toBe('hidden');
    fireEvent.keyDown(region, { key: 'Escape' });
    await waitFor(() => expect(region.className).not.toContain('fixed'));
    expect(region.className).toContain('rounded-xl');
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('phủ cả cửa sổ: tiêu đề và nút quay lại trên thanh công cụ, phím tắt chạy ngay', async () => {
    const { container, scroller } = await setup({ fill: { back: <a href="/s/x">Quay lại</a> } });
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Đề thi mẫu');
    expect(screen.getByRole('link', { name: 'Quay lại' })).toBeInTheDocument();
    expect(container.firstElementChild).not.toHaveClass('rounded-xl');
    expect(scroller).toHaveFocus();
    act(() => scroller.blur());
    expect(document.body).toHaveFocus();
    fireEvent.keyDown(document.body, { key: 'f', ctrlKey: true });
    expect(screen.getByRole('search')).toBeInTheDocument();
  });

  it('không phủ cửa sổ: phím ngoài trình xem không bị bắt, không cướp focus', async () => {
    const { scroller } = await setup();
    expect(scroller).not.toHaveFocus();
    fireEvent.keyDown(document.body, { key: 'f', ctrlKey: true });
    expect(screen.queryByRole('search')).not.toBeInTheDocument();
  });

  it('toàn màn hình giả: Esc khi đang mở ô tìm chỉ đóng ô tìm', async () => {
    const { scroller } = await setup();
    const region = screen.getByRole('region', { name: 'Trình xem PDF: Đề thi mẫu' });
    fireEvent.click(screen.getByRole('button', { name: 'Toàn màn hình' }));
    await waitFor(() => expect(region.className).toContain('fixed'));
    fireEvent.keyDown(scroller, { key: 'f', ctrlKey: true });
    const input = await screen.findByRole('searchbox');
    fireEvent.keyDown(input, { key: 'Escape' });
    expect(screen.queryByRole('searchbox')).toBeNull();
    expect(region.className).toContain('fixed');
    fireEvent.keyDown(scroller, { key: 'Escape' });
    await waitFor(() => expect(region.className).not.toContain('fixed'));
  });
});
