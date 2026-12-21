import { StickyNote } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { newAnnotationId } from '../../../api/annotations';
import { errorMessage } from '../../../api/errors';
import { t } from '../../../i18n/t';
import { cx } from '../../ui/cx';
import { useNotify } from '../../ui/useNotify';
import type { TextEntry } from '../textIndex';
import { outputScale } from '../zoom';
import { buildInkStroke, pointInRects, polylinePoints, strokeHit, type Point } from './geometry';
import { PdfTextLayer } from './PdfTextLayer';
import { INK_COLOR, INK_HEX, PAPER_CLASS } from './styles';
import type { PdfAnnotations } from './usePdfAnnotations';

/** Bề rộng nét bút (px ở zoom lúc vẽ; lưu theo tỉ lệ bề rộng trang). */
const PEN_PX = 2.5;
/** Cục tẩy: khoảng cách tối đa tới nét (px). */
const ERASER_PX = 10;

export interface PdfPageOverlayProps {
  /** Chỉ số trang, từ 0. */
  index: number;
  top: number;
  left: number;
  width: number;
  height: number;
  cssScale: number;
  ctl: PdfAnnotations;
}

/**
 * Lớp ghi chú của một trang PDF, chồng đúng lên ô trang: khung tô sáng, nét vẽ (SVG, toạ độ 0..1),
 * lớp chữ để chọn (công cụ "chọn") hoặc canvas để vẽ / tẩy (công cụ bút / cục tẩy).
 */
export function PdfPageOverlay({
  index,
  top,
  left,
  width,
  height,
  cssScale,
  ctl,
}: PdfPageOverlayProps) {
  const page = index + 1;
  const items = ctl.byPage.get(page) ?? [];
  const highlights = items.filter((a) => a.kind !== 'ink');
  const strokes = items.filter((a) => a.kind === 'ink');
  const notify = useNotify();

  // Ma trận viewport + chữ của trang cho lớp chữ.
  const [transform, setTransform] = useState<{ scale: number; m: number[] } | null>(null);
  const [text, setText] = useState<TextEntry | null>(null);
  const { loadPage, textFor } = ctl;
  useEffect(() => {
    let alive = true;
    loadPage(index).then(
      (p) =>
        alive && setTransform({ scale: cssScale, m: p.getViewport({ scale: cssScale }).transform }),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [loadPage, index, cssScale]);
  useEffect(() => {
    let alive = true;
    textFor(index).then(
      (entry) => alive && setText(entry),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [textFor, index]);

  // ---- Vẽ / tẩy ------------------------------------------------------------------------------
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const drawing = useRef<{ id: number; points: Point[] } | null>(null);
  const erased = useRef(new Set<string>());
  const drawingTool = ctl.tool === 'pen' || ctl.tool === 'eraser';

  // Canvas vẽ theo mật độ điểm ảnh của màn hình (đổi cỡ = xoá nét đang vẽ dở, chấp nhận được),
  // cùng trần điểm ảnh với canvas trang (zoom 5 trên điện thoại dpr 3: iOS từ chối canvas quá lớn,
  // getContext trả null và còn có thể làm trắng canvas các trang).
  const dpr = typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1;
  const ratio = outputScale(width, height, dpr);

  const localPoint = (e: ReactPointerEvent<HTMLCanvasElement>): Point => {
    const el = e.currentTarget;
    const rect = el.getBoundingClientRect();
    // Đang chụm phóng to (transform trên khung nội dung): đổi về px của ô trang.
    const sx = rect.width > 0 ? el.offsetWidth / rect.width : 1;
    const sy = rect.height > 0 ? el.offsetHeight / rect.height : 1;
    return [(e.clientX - rect.left) * sx, (e.clientY - rect.top) * sy];
  };

  const ctx2d = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext?.('2d') ?? null;
    if (!canvas || !ctx) return null;
    const k = canvas.width / Math.max(1, width);
    ctx.setTransform(k, 0, 0, k, 0, 0);
    return ctx;
  };

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext?.('2d');
    if (canvas && ctx) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
  };

  const eraseAt = (p: Point) => {
    for (const s of strokes) {
      if (!s.ink || erased.current.has(s.id)) continue;
      if (strokeHit(s.ink, p, width, height, ERASER_PX)) {
        erased.current.add(s.id);
        ctl.remove.mutate(s.id, {
          onSuccess: () => notify.info(t('annot.pdf.erased')),
          onError: (e) => notify.error(errorMessage(e)),
        });
      }
    }
  };

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (!e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) {
      // Ngón thứ hai (chụm phóng to): bỏ nét đang vẽ dở.
      drawing.current = null;
      clearCanvas();
      return;
    }
    e.preventDefault();
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      // Con trỏ đã nhả trước khi bắt (hoặc môi trường không hỗ trợ): vẫn vẽ / tẩy bình thường.
    }
    const p = localPoint(e);
    if (ctl.tool === 'eraser') {
      erased.current = new Set();
      drawing.current = { id: e.pointerId, points: [] };
      eraseAt(p);
      return;
    }
    drawing.current = { id: e.pointerId, points: [p] };
    const ctx = ctx2d();
    if (ctx) {
      ctx.strokeStyle = INK_HEX[ctl.penColor];
      ctx.fillStyle = INK_HEX[ctl.penColor];
      ctx.lineWidth = PEN_PX;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.arc(p[0], p[1], PEN_PX / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const d = drawing.current;
    if (!d || d.id !== e.pointerId) return;
    const p = localPoint(e);
    if (ctl.tool === 'eraser') {
      eraseAt(p);
      return;
    }
    const last = d.points[d.points.length - 1];
    d.points.push(p);
    const ctx = ctx2d();
    if (ctx && last) {
      ctx.beginPath();
      ctx.moveTo(last[0], last[1]);
      ctx.lineTo(p[0], p[1]);
      ctx.stroke();
    }
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const d = drawing.current;
    drawing.current = null;
    if (!d || d.id !== e.pointerId || ctl.tool !== 'pen') return;
    const ink = buildInkStroke(d.points, width, height, PEN_PX);
    clearCanvas();
    if (!ink) {
      notify.error(t('annot.pdf.strokeTooBig'));
      return;
    }
    ctl.add.mutate(
      { id: newAnnotationId(), kind: 'ink', anchor: { page }, color: ctl.penColor, ink },
      { onError: (err) => notify.error(errorMessage(err)) },
    );
  };

  // ---- Bấm vào đoạn đã tô (công cụ chọn, không đang chọn chữ) ----------------------------------
  const onClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (ctl.tool !== 'select') return;
    const sel = window.getSelection?.();
    if (sel && !sel.isCollapsed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    // Đoạn thêm sau nằm trên: tìm từ cuối.
    for (let i = highlights.length - 1; i >= 0; i--) {
      const h = highlights[i];
      if (h && pointInRects(h.anchor.rects, x, y)) {
        ctl.setPop({ kind: 'edit', id: h.id, page });
        return;
      }
    }
  };

  return (
    // oxlint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-static-element-interactions -- bấm chuột vào đoạn đã tô chỉ là lối tắt; bàn phím sửa / xoá qua bảng Ghi chú
    <div
      data-annot-page={page}
      className="absolute"
      style={{ top, left, width, height }}
      onClick={onClick}
    >
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {highlights.map((h) =>
          (h.anchor.rects ?? []).map(([x, y, w, hh], i, all) => (
            <span
              key={`${h.id}-${i}`}
              data-annot-rect={h.id}
              className={cx('sv-annot-rect absolute rounded-[2px]', PAPER_CLASS[h.color])}
              style={{
                left: `${x * 100}%`,
                top: `${y * 100}%`,
                width: `${w * 100}%`,
                height: `${hh * 100}%`,
              }}
            >
              {h.noteMd && i === all.length - 1 && (
                <StickyNote
                  className="absolute -top-2 -right-2 size-3.5 rounded-sm bg-paper text-warning"
                  aria-hidden="true"
                />
              )}
            </span>
          )),
        )}
      </div>
      {strokes.length > 0 && (
        <svg
          className="pointer-events-none absolute inset-0 size-full"
          viewBox="0 0 1 1"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {strokes.map((s) =>
            s.ink ? (
              <polyline
                key={s.id}
                data-annot-ink={s.id}
                points={polylinePoints(s.ink)}
                fill="none"
                stroke={INK_COLOR[s.color]}
                strokeWidth={Math.max(1, s.ink.width * width)}
                strokeLinecap="round"
                strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            ) : null,
          )}
        </svg>
      )}
      {ctl.tool === 'select' && text && transform && transform.scale === cssScale && (
        <PdfTextLayer entry={text} transform={transform.m} />
      )}
      {drawingTool && (
        <canvas
          ref={canvasRef}
          role="img"
          width={Math.max(1, Math.floor(width * ratio))}
          height={Math.max(1, Math.floor(height * ratio))}
          aria-label={t(ctl.tool === 'pen' ? 'annot.pdf.drawHint' : 'annot.pdf.eraseHint')}
          data-annot-canvas={ctl.tool}
          className={cx(
            'absolute inset-0 size-full touch-none',
            ctl.tool === 'pen' ? 'cursor-crosshair' : 'cursor-cell',
          )}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={() => {
            drawing.current = null;
            clearCanvas();
          }}
        />
      )}
    </div>
  );
}
