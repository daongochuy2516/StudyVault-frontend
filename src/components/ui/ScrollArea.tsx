import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type HTMLAttributes,
  type Ref,
} from 'react';
import { cx } from './cx';
import { bindScrollbar, elementSource, type ScrollAxis, type ScrollSource } from './scrollbar';

interface ScrollbarTrackProps {
  axis: ScrollAxis;
  source: ScrollSource;
  /** `auto`: chỉ hiện khi trỏ chuột vào vùng hoặc vừa cuộn. `always`: luôn hiện khi cuộn được. */
  mode: 'auto' | 'always';
  className?: string;
  style?: CSSProperties;
}

/** Rãnh + thanh kéo. Chỉ để nhìn và kéo bằng chuột; bàn phím / trình đọc màn hình dùng cuộn gốc. */
export function ScrollbarTrack({ axis, source, mode, className, style }: ScrollbarTrackProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const thumbRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const track = trackRef.current;
    const thumb = thumbRef.current;
    if (!track || !thumb) return;
    return bindScrollbar(track, thumb, axis, source, { pageOnTrackClick: mode === 'always' });
  }, [axis, source, mode]);

  return (
    <div
      ref={trackRef}
      aria-hidden="true"
      className={cx('sb-track', className)}
      data-axis={axis}
      data-mode={mode}
      data-idle=""
      style={style}
    >
      <div ref={thumbRef} className="sb-thumb" />
    </div>
  );
}

/** Đưa node cho ref của nơi gọi (hàm hoặc object), như React tự làm với prop `ref`. */
function assignRef<T>(ref: Ref<T> | undefined, node: T | null) {
  if (typeof ref === 'function') ref(node);
  else if (ref) ref.current = node;
}

type ScrollTag = 'div' | 'nav' | 'aside' | 'pre';

export interface ScrollAreaProps extends HTMLAttributes<HTMLElement> {
  /** Hướng cuộn có thanh tự vẽ. Khung vẫn cần class overflow tương ứng trong `className`. */
  axis?: ScrollAxis;
  as?: ScrollTag;
  /** Class của khung bọc ngoài (bố cục: flex-1, min-h-0, lề…). `className` là của khung cuộn. */
  rootClassName?: string;
  viewportRef?: Ref<HTMLElement>;
}

/**
 * Vùng cuộn có thanh cuộn tự vẽ (D-61). Thanh gốc bị ẩn (`scrollbar-none`), rãnh nằm trong khung
 * bọc nên không trôi theo nội dung. Thay cho mọi `<div className="overflow-…-auto">`.
 */
export function ScrollArea({
  axis = 'y',
  as = 'div',
  rootClassName,
  className,
  viewportRef,
  children,
  ...rest
}: ScrollAreaProps) {
  // Giữ node trong state (cùng node thì React bỏ qua) để ref gọi lại nhiều lần không gắn lại rãnh.
  const [viewport, setViewportNode] = useState<HTMLElement | null>(null);
  const source = useMemo(() => (viewport ? elementSource(viewport, axis) : null), [viewport, axis]);
  const setViewport = useCallback(
    (node: HTMLElement | null) => {
      setViewportNode(node);
      assignRef(viewportRef, node);
    },
    [viewportRef],
  );
  // Thẻ động: kiểu ref của từng thẻ khác nhau nhưng đều là HTMLElement.
  const Tag = as as 'div';

  return (
    <div className={cx('sb-root', rootClassName)}>
      <Tag ref={setViewport} className={cx('scrollbar-none', className)} {...rest}>
        {children}
      </Tag>
      {source && <ScrollbarTrack axis={axis} source={source} mode="auto" />}
    </div>
  );
}
