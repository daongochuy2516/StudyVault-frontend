import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { guestAnnotationsKey, readGuestAnnotations } from '../../../api/annotations';
import { ToastProvider } from '../../../components/ui';
import { LessonAnnotations, LessonNotesButton } from './LessonAnnotations';

// Trình đọc bài học với ghi chú của khách (localStorage). jsdom không có CSS Custom Highlight API
// nên đi đường dự phòng: lớp phủ khung màu [data-annot-overlay] (jsdom không đo chữ: stub
// Range.getClientRects, mỗi đoạn text node một khung rộng 5px mỗi ký tự).

const ITEM = '55555555-5555-4555-8555-555555555555';
const TOC = [
  { depth: 2, text: 'Câu 1', slug: 'cau-1' },
  { depth: 2, text: 'Câu 2', slug: 'cau-2' },
];
const HTML = [
  '<h2 id="h-cau-1">Câu 1</h2>',
  '<p>Triết học là hệ thống tri thức lý luận chung nhất.</p>',
  '<h2 id="h-cau-2">Câu 2</h2>',
  '<p>Vật chất có trước, ý thức có sau.</p>',
].join('');

function seed() {
  localStorage.setItem(
    guestAnnotationsKey(ITEM),
    JSON.stringify([
      {
        id: 'g-placed',
        kind: 'note',
        anchor: { quote: 'ý thức có sau', heading: 'cau-2' },
        color: 'blue',
        noteMd: 'Nhớ kỹ',
        createdAt: '2026-12-01T00:00:00Z',
      },
      {
        id: 'g-orphan',
        kind: 'highlight',
        anchor: { quote: 'đoạn đã bị xoá khỏi bài', heading: 'cau-1' },
        color: 'pink',
        createdAt: '2026-12-02T00:00:00Z',
      },
    ]),
  );
}

function Harness() {
  const [article, setArticle] = useState<HTMLDivElement | null>(null);
  const [open, setOpen] = useState(false);
  return (
    <>
      <LessonNotesButton itemId={ITEM} onClick={() => setOpen(true)} />
      {/* oxlint-disable-next-line react/no-danger -- nội dung test cố định */}
      <div ref={setArticle} data-testid="article" dangerouslySetInnerHTML={{ __html: HTML }} />
      <LessonAnnotations
        itemId={ITEM}
        article={article}
        toc={TOC}
        panelOpen={open}
        onPanelOpenChange={setOpen}
      />
    </>
  );
}

function renderHarness() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <ToastProvider>
        <Harness />
      </ToastProvider>
    </QueryClientProvider>,
  );
}

let restoreRects: (() => void) | null = null;
beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
  const proto = Range.prototype;
  const original = Object.getOwnPropertyDescriptor(proto, 'getClientRects');
  Object.defineProperty(proto, 'getClientRects', {
    configurable: true,
    writable: true,
    value(this: Range) {
      return [
        { left: this.startOffset * 5, top: 0, width: this.toString().length * 5, height: 16 },
      ];
    },
  });
  restoreRects = () => {
    if (original) Object.defineProperty(proto, 'getClientRects', original);
    else Reflect.deleteProperty(proto, 'getClientRects');
  };
});
afterEach(() => {
  window.getSelection()?.removeAllRanges();
  restoreRects?.();
});

/** Các khung của một ghi chú trong lớp phủ dự phòng. */
function overlayRects(article: HTMLElement, id: string): HTMLElement[] {
  return [...article.querySelectorAll<HTMLElement>(`[data-annot-overlay] [data-annot="${id}"]`)];
}

describe('LessonAnnotations (khách)', () => {
  it('tô lại đoạn đã lưu, liệt kê theo bài + mồ côi (không âm thầm bỏ)', async () => {
    seed();
    const user = userEvent.setup();
    renderHarness();
    const article = screen.getByTestId('article');
    await waitFor(() => expect(overlayRects(article, 'g-placed')).toHaveLength(1));
    const [box] = overlayRects(article, 'g-placed');
    // Khung phủ đúng đoạn "ý thức có sau" (5px mỗi ký tự), màu + dấu ghi chú.
    expect(box!.style.width).toBe(`${'ý thức có sau'.length * 5}px`);
    expect(box).toHaveAttribute('data-color', 'blue');
    expect(box).toHaveAttribute('data-note');
    // Bài không bị sửa: không còn <mark> tách text node.
    expect(article.querySelector('mark')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Ghi chú và tô sáng (2)' }));
    const panel = screen.getByRole('dialog', { name: 'Ghi chú (2)' });
    const placed = panel.querySelector('[data-annot-list]') as HTMLElement;
    expect(within(placed).getByText('“ý thức có sau”')).toBeVisible();
    expect(within(placed).getByText('Nhớ kỹ')).toBeVisible();
    expect(within(placed).getByText('Câu 2')).toBeVisible();
    const orphans = panel.querySelector('[data-annot-orphans]') as HTMLElement;
    expect(within(orphans).getByText('“đoạn đã bị xoá khỏi bài”')).toBeVisible();
    expect(within(panel).getByText('Không còn tìm thấy trong bài (1)')).toBeVisible();
    // Mồ côi không có nút "Đến đoạn này".
    expect(within(orphans).queryByRole('button', { name: 'Đến đoạn này' })).toBeNull();
    expect(within(panel).getByText(/chỉ lưu trên trình duyệt này/)).toBeVisible();

    // Xoá mồ côi từ bảng.
    await user.click(
      within(orphans).getByRole('button', { name: 'Xoá “đoạn đã bị xoá khỏi bài”' }),
    );
    await waitFor(() => expect(readGuestAnnotations(ITEM, 'lesson')).toHaveLength(1));
  });

  it('chọn chữ → ô nổi → chọn màu: lưu với neo text-quote, tô ngay', async () => {
    renderHarness();
    const article = screen.getByTestId('article');
    const p = article.querySelectorAll('p')[0]!;
    const text = p.firstChild!;
    const start = 'Triết học là '.length;
    const range = document.createRange();
    range.setStart(text, start);
    range.setEnd(text, start + 'hệ thống tri thức'.length);
    act(() => {
      window.getSelection()!.removeAllRanges();
      window.getSelection()!.addRange(range);
      document.dispatchEvent(new Event('selectionchange'));
    });
    const popover = await screen.findByRole('dialog', { name: 'Tô sáng đoạn đã chọn' });
    fireEvent.click(within(popover).getByRole('button', { name: 'Tô màu Xanh lá' }));
    await waitFor(() => expect(readGuestAnnotations(ITEM, 'lesson')).toHaveLength(1));
    const saved = readGuestAnnotations(ITEM, 'lesson')[0]!;
    expect(saved).toMatchObject({
      kind: 'highlight',
      color: 'green',
      anchor: { quote: 'hệ thống tri thức', heading: 'cau-1', suffix: ' lý luận chung nhất.' },
    });
    expect(saved.anchor.prefix).toMatch(/Triết học là $/);
    await waitFor(() =>
      expect(
        article.querySelector<HTMLElement>('[data-annot-overlay] [data-color="green"]')?.style
          .width,
      ).toBe(`${'hệ thống tri thức'.length * 5}px`),
    );
    expect(screen.queryByRole('dialog', { name: 'Tô sáng đoạn đã chọn' })).toBeNull();
  });

  it('ô nổi: thêm ghi chú cho đoạn mới (màu mặc định vàng)', async () => {
    const user = userEvent.setup();
    renderHarness();
    const article = screen.getByTestId('article');
    const text = article.querySelectorAll('p')[1]!.firstChild!;
    const range = document.createRange();
    range.setStart(text, 0);
    range.setEnd(text, 'Vật chất'.length);
    act(() => {
      window.getSelection()!.addRange(range);
      document.dispatchEvent(new Event('selectionchange'));
    });
    const popover = await screen.findByRole('dialog', { name: 'Tô sáng đoạn đã chọn' });
    await user.click(within(popover).getByRole('button', { name: 'Thêm ghi chú' }));
    await user.type(within(popover).getByLabelText('Ghi chú'), 'Khái niệm gốc');
    await user.click(within(popover).getByRole('button', { name: 'Lưu ghi chú' }));
    await waitFor(() =>
      expect(readGuestAnnotations(ITEM, 'lesson')[0]).toMatchObject({
        kind: 'note',
        color: 'yellow',
        noteMd: 'Khái niệm gốc',
        anchor: { quote: 'Vật chất', heading: 'cau-2' },
      }),
    );
  });

  it('Esc trong ô soạn ghi chú chỉ đóng ô soạn, giữ ô nổi (không mất vùng đang tô)', async () => {
    const user = userEvent.setup();
    renderHarness();
    const text = screen.getByTestId('article').querySelectorAll('p')[1]!.firstChild!;
    const range = document.createRange();
    range.setStart(text, 0);
    range.setEnd(text, 'Vật chất'.length);
    act(() => {
      window.getSelection()!.addRange(range);
      document.dispatchEvent(new Event('selectionchange'));
    });
    const popover = await screen.findByRole('dialog', { name: 'Tô sáng đoạn đã chọn' });
    await user.click(within(popover).getByRole('button', { name: 'Thêm ghi chú' }));
    await user.type(within(popover).getByLabelText('Ghi chú'), 'Đang gõ');
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog', { name: 'Tô sáng đoạn đã chọn' })).toBeInTheDocument();
    expect(within(popover).queryByLabelText('Ghi chú')).toBeNull();
    expect(within(popover).getByRole('button', { name: 'Thêm ghi chú' })).toHaveFocus();
    // Esc lần nữa (ngoài ô soạn) mới đóng ô nổi.
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Tô sáng đoạn đã chọn' })).toBeNull();
  });

  it('chọn chữ bằng bàn phím (Shift + mũi tên): focus vào ô nổi; chọn bằng chuột thì không', async () => {
    renderHarness();
    const text = screen.getByTestId('article').querySelectorAll('p')[1]!.firstChild!;
    const range = document.createRange();
    range.setStart(text, 0);
    range.setEnd(text, 'Vật chất'.length);
    act(() => {
      window.getSelection()!.addRange(range);
      document.dispatchEvent(new KeyboardEvent('keyup', { key: 'ArrowRight', shiftKey: true }));
    });
    const popover = await screen.findByRole('dialog', { name: 'Tô sáng đoạn đã chọn' });
    await waitFor(() =>
      expect(within(popover).getByRole('button', { name: 'Tô màu Vàng' })).toHaveFocus(),
    );
    act(() => {
      window.getSelection()!.removeAllRanges();
      document.dispatchEvent(new Event('selectionchange'));
    });
  });

  it('bài render lại khi đang tô (dự phòng): React cập nhật chữ đúng, không lặp chữ / không sập', async () => {
    localStorage.setItem(
      guestAnnotationsKey(ITEM),
      JSON.stringify([
        {
          id: 'r1',
          kind: 'highlight',
          anchor: { quote: 'hệ thống tri thức' },
          color: 'green',
          createdAt: '2026-12-01T00:00:00Z',
        },
      ]),
    );
    function Live() {
      const [article, setArticle] = useState<HTMLDivElement | null>(null);
      const [body, setBody] = useState('Triết học là hệ thống tri thức lý luận.');
      return (
        <>
          <button type="button" onClick={() => setBody('Triết học là hệ thống tri thức. Đã sửa.')}>
            sửa
          </button>
          <button type="button" onClick={() => setBody('')}>
            xoá
          </button>
          <div ref={setArticle} data-testid="live">
            <div>{body ? <p>{body}</p> : null}</div>
          </div>
          <LessonAnnotations
            itemId={ITEM}
            article={article}
            toc={[]}
            panelOpen={false}
            onPanelOpenChange={() => {}}
          />
        </>
      );
    }
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const user = userEvent.setup();
    render(
      <QueryClientProvider client={client}>
        <ToastProvider>
          <Live />
        </ToastProvider>
      </QueryClientProvider>,
    );
    const live = screen.getByTestId('live');
    await waitFor(() => expect(overlayRects(live, 'r1')).toHaveLength(1));
    await user.click(screen.getByRole('button', { name: 'sửa' }));
    expect(live.querySelector('p')!.textContent).toBe('Triết học là hệ thống tri thức. Đã sửa.');
    // Neo lại sau khi DOM đổi (MutationObserver, gộp 150 ms).
    await waitFor(() => expect(overlayRects(live, 'r1')).toHaveLength(1));
    // React gỡ đoạn văn đang được tô: không NotFoundError.
    await user.click(screen.getByRole('button', { name: 'xoá' }));
    expect(live.querySelector('p')).toBeNull();
    await waitFor(() => expect(live.querySelector('[data-annot-overlay]')).toBeNull());
  });
});
