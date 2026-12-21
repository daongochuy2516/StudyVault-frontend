import { useEffect, useRef } from 'react';

export interface TextSelectionInfo {
  /** Bản sao của vùng chọn (vùng chọn thật đổi tiếp khi người dùng kéo). */
  range: Range;
  /** Phần tử gần nhất chứa đầu vùng chọn (để biết thuộc trang PDF nào…). */
  startElement: Element | null;
  /** Chọn bằng bàn phím (Shift + mũi tên): ô nổi nên nhận focus để Tab / mũi tên tới được. */
  viaKeyboard: boolean;
}

type RootLike = HTMLElement | null | { readonly current: HTMLElement | null };

function sameRange(a: Range | null, b: Range | null): boolean {
  if (a === null || b === null) return a === b;
  return (
    a.startContainer === b.startContainer &&
    a.startOffset === b.startOffset &&
    a.endContainer === b.endContainer &&
    a.endOffset === b.endOffset
  );
}

/**
 * Theo dõi vùng chọn chữ ổn định nằm trọn trong `root` và báo qua `onChange` (null = không chọn gì,
 * hoặc chọn ra ngoài). Chỉ báo khi người dùng đã thả chuột / ngón tay (đang kéo thì chưa), gộp các
 * lần selectionchange liên tiếp (tay cầm chọn chữ trên điện thoại), không báo lại cùng một vùng.
 * `accept` lọc thêm (vd. chỉ trong lớp chữ của PDF). `root` có thể là ref (đọc lúc gắn listener).
 */
export function useTextSelection(
  root: RootLike,
  enabled: boolean,
  onChange: (info: TextSelectionInfo | null) => void,
  accept?: (range: Range) => boolean,
): void {
  const onChangeRef = useRef(onChange);
  const acceptRef = useRef(accept);
  useEffect(() => {
    onChangeRef.current = onChange;
    acceptRef.current = accept;
  });

  useEffect(() => {
    const el = root && 'current' in root ? root.current : root;
    if (!el || !enabled) return;
    let down = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let last: Range | null = null;
    let keyboard = false;

    const report = (range: Range | null) => {
      if (sameRange(last, range)) return;
      last = range;
      if (!range) {
        onChangeRef.current(null);
        return;
      }
      const start = range.startContainer;
      onChangeRef.current({
        range,
        startElement:
          start.nodeType === Node.ELEMENT_NODE ? (start as Element) : start.parentElement,
        viaKeyboard: keyboard,
      });
    };

    const check = () => {
      timer = null;
      if (down) return;
      const sel = el.ownerDocument.getSelection?.();
      if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
        report(null);
        return;
      }
      const range = sel.getRangeAt(0);
      if (
        !el.contains(range.commonAncestorContainer) ||
        range.toString().trim() === '' ||
        (acceptRef.current && !acceptRef.current(range))
      ) {
        report(null);
        return;
      }
      report(range.cloneRange());
    };
    const schedule = (ms: number) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(check, ms);
    };
    const onSelection = () => schedule(180);
    const onDown = (e: PointerEvent) => {
      keyboard = false;
      if (el.contains(e.target as Node)) down = true;
    };
    const onUp = () => {
      if (!down) return;
      down = false;
      schedule(20);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.shiftKey || e.key === 'Shift') {
        keyboard = true;
        schedule(60);
      }
    };

    const doc = el.ownerDocument;
    doc.addEventListener('selectionchange', onSelection);
    doc.addEventListener('pointerdown', onDown, true);
    doc.addEventListener('pointerup', onUp, true);
    doc.addEventListener('pointercancel', onUp, true);
    doc.addEventListener('keyup', onKeyUp, true);
    return () => {
      if (timer) clearTimeout(timer);
      doc.removeEventListener('selectionchange', onSelection);
      doc.removeEventListener('pointerdown', onDown, true);
      doc.removeEventListener('pointerup', onUp, true);
      doc.removeEventListener('pointercancel', onUp, true);
      doc.removeEventListener('keyup', onKeyUp, true);
    };
  }, [root, enabled]);
}

/** Bỏ vùng chọn chữ hiện tại (sau khi đã tô). */
export function clearTextSelection(): void {
  try {
    globalThis.getSelection?.()?.removeAllRanges();
  } catch {
    // không có Selection API (môi trường lạ): bỏ qua
  }
}

/** Điểm (node, offset) dưới toạ độ màn hình, cho "bấm vào đoạn đã tô". */
export function caretAt(
  doc: Document,
  x: number,
  y: number,
): { node: Node; offset: number } | null {
  const d = doc as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  if (typeof d.caretPositionFromPoint === 'function') {
    const p = d.caretPositionFromPoint(x, y);
    return p ? { node: p.offsetNode, offset: p.offset } : null;
  }
  if (typeof d.caretRangeFromPoint === 'function') {
    const r = d.caretRangeFromPoint(x, y);
    return r ? { node: r.startContainer, offset: r.startOffset } : null;
  }
  return null;
}
