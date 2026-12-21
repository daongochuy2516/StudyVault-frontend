import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { guestAnnotationsKey, readGuestAnnotations } from '../../../api/annotations';
import { ToastProvider } from '../../ui';
import { PdfViewer } from '../PdfViewer';
import type { PdfDocumentLike, PdfLoader, PdfPageLike } from '../types';
import { MAX_CANVAS_PIXELS } from '../zoom';
import { GuestMoveBanner, useGuestMove } from './GuestMoveBanner';
import { PdfPageOverlay } from './PdfPageOverlay';
import type { PdfAnnotations as PdfAnnotationsCtl } from './usePdfAnnotations';

// Lớp ghi chú của trình xem PDF (W9) với tài liệu giả, ghi chú của khách trong localStorage.

const ITEM = '66666666-6666-4666-8666-666666666666';

function fakePage(index: number): PdfPageLike {
  return {
    getViewport: ({ scale }) => ({
      width: 300 * scale,
      height: 400 * scale,
      transform: [scale, 0, 0, -scale, 0, 400 * scale],
    }),
    render: () => ({ promise: Promise.resolve(), cancel: vi.fn<() => void>() }),
    getTextContent: () =>
      Promise.resolve({
        items: [
          {
            str: `Chữ trang ${index + 1}`,
            transform: [12, 0, 0, 12, 30, 350],
            width: 150,
            height: 12,
            hasEOL: true,
          },
        ],
      }),
  };
}

const doc: PdfDocumentLike = {
  numPages: 3,
  getPage: (n) => Promise.resolve(fakePage(n - 1)),
  getOutline: () => Promise.resolve(null),
  getDestination: () => Promise.resolve(null),
  getPageIndex: () => Promise.resolve(0),
  getData: () => Promise.resolve(new Uint8Array([37, 80, 68, 70])),
};
const loader: PdfLoader = () => ({ promise: Promise.resolve(doc), destroy: vi.fn<() => void>() });

function seed() {
  localStorage.setItem(
    guestAnnotationsKey(ITEM),
    JSON.stringify([
      {
        id: 'h1',
        kind: 'note',
        anchor: { page: 1, rects: [[0.1, 0.1, 0.4, 0.03]], quote: 'Chữ trang 1' },
        color: 'green',
        noteMd: 'Ý chính',
        createdAt: '2026-12-01T00:00:00Z',
      },
      {
        id: 'k1',
        kind: 'ink',
        anchor: { page: 1 },
        color: 'blue',
        ink: {
          v: 1,
          width: 0.004,
          points: [
            [0.2, 0.5],
            [0.8, 0.5],
          ],
        },
        createdAt: '2026-12-02T00:00:00Z',
      },
      {
        id: 'h9',
        kind: 'highlight',
        anchor: { page: 9, rects: [[0.1, 0.1, 0.2, 0.02]], quote: 'trang đã mất' },
        color: 'pink',
        createdAt: '2026-12-03T00:00:00Z',
      },
    ]),
  );
}

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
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

async function setup(itemId: string | null = ITEM) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const utils = render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <PdfViewer
          src="https://files.example/a.pdf"
          title="Tài liệu"
          loader={loader}
          itemId={itemId ?? undefined}
        />
      </ToastProvider>
    </QueryClientProvider>,
  );
  await waitFor(() => expect(utils.container.querySelector('[data-page]')).not.toBeNull());
  return utils;
}

describe('PdfViewer: tô sáng, ghi chú, nét vẽ', () => {
  it('vẽ lại tô sáng (khung chuẩn hoá) và nét vẽ (SVG) của trang; có lớp chữ để chọn', async () => {
    seed();
    const { container } = await setup();
    await waitFor(() => expect(container.querySelector('[data-annot-rect="h1"]')).not.toBeNull());
    const rect = container.querySelector<HTMLElement>('[data-annot-rect="h1"]')!;
    expect(rect.style.left).toBe('10%');
    expect(rect.style.width).toBe('40%');
    expect(container.querySelector('[data-annot-ink="k1"]')?.getAttribute('points')).toBe(
      '0.2,0.5 0.8,0.5',
    );
    await waitFor(() =>
      expect(
        container.querySelector('[data-annot-page="1"] [data-annot-text-layer]')?.textContent,
      ).toContain('Chữ trang 1'),
    );
  });

  it('không có itemId (xem trước): không có công cụ ghi chú', async () => {
    const { container } = await setup(null);
    expect(screen.queryByRole('button', { name: 'Ghi chú và vẽ' })).toBeNull();
    expect(container.querySelector('[data-annot-page]')).toBeNull();
  });

  it('thanh công cụ: bút → canvas vẽ; vẽ một nét → lưu nét chuẩn hoá', async () => {
    const user = userEvent.setup();
    const { container } = await setup();
    await user.click(screen.getByRole('button', { name: 'Ghi chú và vẽ' }));
    const bar = screen.getByRole('toolbar', { name: 'Công cụ ghi chú' });
    await user.click(within(bar).getByRole('button', { name: 'Bút vẽ' }));
    const canvas = await waitFor(() => {
      const el = container.querySelector<HTMLCanvasElement>('[data-annot-page="1"] canvas');
      if (!el) throw new Error('no canvas');
      return el;
    });
    // Lớp chữ tắt khi đang vẽ (không chọn chữ nhầm).
    expect(container.querySelector('[data-annot-page="1"] [data-annot-text-layer]')).toBeNull();
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 400,
      height: 500,
      right: 400,
      bottom: 500,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    vi.spyOn(canvas, 'offsetWidth', 'get').mockReturnValue(400);
    vi.spyOn(canvas, 'offsetHeight', 'get').mockReturnValue(500);
    const page = container.querySelector<HTMLElement>('[data-annot-page="1"]')!;
    const width = Number.parseFloat(page.style.width);
    const height = Number.parseFloat(page.style.height);
    act(() => {
      fireEvent.pointerDown(canvas, {
        pointerId: 1,
        isPrimary: true,
        clientX: 40,
        clientY: 50,
        button: 0,
        pointerType: 'pen',
      });
      fireEvent.pointerMove(canvas, {
        pointerId: 1,
        clientX: 200,
        clientY: 50,
        pointerType: 'pen',
      });
      fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 200, clientY: 50, pointerType: 'pen' });
    });
    await waitFor(() => expect(readGuestAnnotations(ITEM, 'pdf')).toHaveLength(1));
    const saved = readGuestAnnotations(ITEM, 'pdf')[0]!;
    expect(saved).toMatchObject({ kind: 'ink', color: 'blue', anchor: { page: 1 } });
    // Toạ độ theo ô trang (canvas đổi về px của ô trang), chuẩn hoá 0..1.
    expect(saved.ink?.points[0]?.[0]).toBeCloseTo(40 / width, 3);
    expect(saved.ink?.points[0]?.[1]).toBeCloseTo(50 / height, 3);
    expect(saved.ink?.points.every(([x, y]) => x >= 0 && x <= 1 && y >= 0 && y <= 1)).toBe(true);
  });

  it('cục tẩy: bấm trúng nét → xoá nét đó', async () => {
    seed();
    const user = userEvent.setup();
    const { container } = await setup();
    await user.click(screen.getByRole('button', { name: 'Ghi chú và vẽ' }));
    await user.click(screen.getByRole('button', { name: 'Cục tẩy' }));
    const canvas = container.querySelector<HTMLCanvasElement>('[data-annot-page="1"] canvas')!;
    const page = container.querySelector<HTMLElement>('[data-annot-page="1"]')!;
    const width = Number.parseFloat(page.style.width);
    const height = Number.parseFloat(page.style.height);
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width,
      height,
      right: width,
      bottom: height,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    vi.spyOn(canvas, 'offsetWidth', 'get').mockReturnValue(width);
    vi.spyOn(canvas, 'offsetHeight', 'get').mockReturnValue(height);
    act(() => {
      fireEvent.pointerDown(canvas, {
        pointerId: 2,
        isPrimary: true,
        clientX: width * 0.5,
        clientY: height * 0.5 + 2,
        button: 0,
        pointerType: 'mouse',
      });
      fireEvent.pointerUp(canvas, { pointerId: 2 });
    });
    await waitFor(() =>
      expect(readGuestAnnotations(ITEM, 'pdf').map((a) => a.id)).toEqual(['h1', 'h9']),
    );
  });

  it('bảng Ghi chú: theo trang, trang không còn trong tệp có ghi chú, số nét vẽ mỗi trang', async () => {
    seed();
    const user = userEvent.setup();
    await setup();
    await user.click(screen.getByRole('button', { name: 'Ghi chú và vẽ' }));
    await user.click(screen.getByRole('button', { name: 'Ghi chú và tô sáng (3)' }));
    const panel = screen.getByRole('dialog', { name: 'Ghi chú (3)' });
    expect(within(panel).getByText('“Chữ trang 1”')).toBeVisible();
    expect(within(panel).getByText('Ý chính')).toBeVisible();
    expect(within(panel).getByText('Trang 9 (tệp không còn trang này)')).toBeVisible();
    expect(within(panel).getByText(/Trang 1 · 1 nét vẽ/)).toBeVisible();
    expect(within(panel).getByRole('button', { name: 'Đến trang 1' })).toBeVisible();
    // Trang 9 không còn: nút nhảy về trang cuối.
    expect(within(panel).getByRole('button', { name: 'Đến trang 3' })).toBeVisible();
  });

  it('canvas vẽ có trần điểm ảnh như canvas trang (zoom 5 trên điện thoại dpr 3)', () => {
    vi.spyOn(window, 'devicePixelRatio', 'get').mockReturnValue(3);
    const pending = () => new Promise<never>(() => {});
    const ctl = {
      tool: 'pen',
      penColor: 'blue',
      byPage: new Map(),
      loadPage: pending,
      textFor: pending,
      add: { mutate: vi.fn<() => void>() },
      remove: { mutate: vi.fn<() => void>() },
      setPop: vi.fn<() => void>(),
    } as unknown as PdfAnnotationsCtl;
    // Trang vừa bề rộng 343px phóng 5 lần: 1715 × 2425 px CSS → 37 triệu điểm ảnh nếu nhân dpr 3.
    const { container } = render(
      <ToastProvider>
        <PdfPageOverlay
          index={0}
          top={0}
          left={0}
          width={1715}
          height={2425}
          cssScale={5}
          ctl={ctl}
        />
      </ToastProvider>,
    );
    const canvas = container.querySelector('canvas')!;
    expect(canvas.width * canvas.height).toBeLessThanOrEqual(MAX_CANVAS_PIXELS);
    // Vẫn giữ tỉ lệ khung trang.
    expect(canvas.width / canvas.height).toBeCloseTo(1715 / 2425, 2);
  });

  it('nút tải về luôn ở thanh công cụ chính (cả dưới 640px); bút bật thì gợi ý hiện cả trên điện thoại', async () => {
    const user = userEvent.setup();
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <ToastProvider>
          <PdfViewer
            src="https://files.example/a.pdf"
            title="Tài liệu"
            loader={loader}
            itemId={ITEM}
            allowDownload
          />
        </ToastProvider>
      </QueryClientProvider>,
    );
    const download = await screen.findByRole('button', { name: 'Tải PDF về' });
    expect(download.className).not.toMatch(/hidden/);
    await user.click(screen.getByRole('button', { name: 'Ghi chú và vẽ' }));
    const bar = screen.getByRole('toolbar', { name: 'Công cụ ghi chú' });
    expect(within(bar).queryByRole('button', { name: 'Tải PDF về' })).toBeNull();
    expect(screen.getAllByRole('button', { name: 'Tải PDF về' })).toHaveLength(1);
    const hint = bar.querySelector<HTMLElement>('[data-annot-hint]')!;
    // Công cụ chọn: gợi ý chỉ hiện từ 640px.
    expect(hint.className.split(' ')).toContain('hidden');
    await user.click(within(bar).getByRole('button', { name: 'Bút vẽ' }));
    expect(hint.className.split(' ')).not.toContain('hidden');
    expect(hint.className.split(' ')).toContain('block');
    expect(hint).toHaveTextContent('Tắt bút để cuộn trang bằng ngón tay');
  });

  it('xoá đoạn đang mở ô sửa (từ bảng Ghi chú): đóng ô nổi, không setState của cha lúc render', async () => {
    seed();
    const errors = vi.spyOn(console, 'error');
    const user = userEvent.setup();
    const { container } = await setup();
    await waitFor(() => expect(container.querySelector('[data-annot-rect="h1"]')).not.toBeNull());
    const page = container.querySelector<HTMLElement>('[data-annot-page="1"]')!;
    vi.spyOn(page, 'getBoundingClientRect').mockReturnValue({
      left: 0,
      top: 0,
      width: 100,
      height: 100,
      right: 100,
      bottom: 100,
      x: 0,
      y: 0,
      toJSON: () => ({}),
    });
    fireEvent.click(page, { clientX: 20, clientY: 11 });
    const popover = await screen.findByRole('dialog', { name: 'Đoạn đã tô sáng' });
    expect(popover).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Ghi chú và vẽ' }));
    await user.click(screen.getByRole('button', { name: 'Ghi chú và tô sáng (3)' }));
    const panel = screen.getByRole('dialog', { name: 'Ghi chú (3)' });
    await user.click(within(panel).getByRole('button', { name: 'Xoá “Chữ trang 1”' }));
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'Đoạn đã tô sáng' })).toBeNull(),
    );
    expect(errors.mock.calls.some((c) => String(c[0]).includes('Cannot update a component'))).toBe(
      false,
    );
  });

  it('lời mời chuyển ghi chú khách: "Để sau" ở một nơi cập nhật mọi nơi đang đếm', async () => {
    seed();
    const user = userEvent.setup();
    function Counter() {
      const { count } = useGuestMove(ITEM, 'pdf', 'account');
      return <p data-testid="count">{count}</p>;
    }
    const client = new QueryClient();
    render(
      <QueryClientProvider client={client}>
        <ToastProvider>
          <Counter />
          <GuestMoveBanner itemId={ITEM} target="pdf" mode="account" />
        </ToastProvider>
      </QueryClientProvider>,
    );
    expect(screen.getByTestId('count')).toHaveTextContent('3');
    await user.click(screen.getByRole('button', { name: 'Để sau' }));
    expect(screen.getByTestId('count')).toHaveTextContent('0');
    expect(screen.queryByRole('button', { name: 'Để sau' })).toBeNull();
  });
});
