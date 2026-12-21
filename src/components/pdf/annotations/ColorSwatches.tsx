import { Check } from 'lucide-react';
import { ANNOTATION_COLORS, type AnnotationColor } from '../../../api/annotations';
import { t } from '../../../i18n/t';
import type { TranslationKey } from '../../../i18n/vi';
import { cx } from '../../ui/cx';
import { SWATCH_CLASS } from './styles';

export const COLOR_LABEL: Record<AnnotationColor, TranslationKey> = {
  yellow: 'annot.color.yellow',
  green: 'annot.color.green',
  blue: 'annot.color.blue',
  pink: 'annot.color.pink',
  purple: 'annot.color.purple',
};

export interface ColorSwatchesProps {
  /** Màu đang chọn (đánh dấu aria-pressed); không truyền = chưa chọn màu nào. */
  value?: AnnotationColor | null;
  onPick: (color: AnnotationColor) => void;
  /** Nhãn của mỗi nút: 'pick' = "Tô màu …" (đoạn mới), 'change' = "Đổi sang màu …". */
  verb?: 'pick' | 'change' | 'pen';
  disabled?: boolean;
  className?: string;
}

/** Năm ô màu tô. Dưới 640px mỗi ô 44px (vùng chạm), từ 640px 32px. */
export function ColorSwatches({
  value,
  onPick,
  verb = 'pick',
  disabled,
  className,
}: ColorSwatchesProps) {
  return (
    <span className={cx('inline-flex items-center gap-0.5', className)}>
      {ANNOTATION_COLORS.map((color) => {
        const name = t(COLOR_LABEL[color]);
        const label =
          verb === 'pen'
            ? t('annot.pdf.penColor', { color: name })
            : verb === 'change'
              ? t('annot.color.change', { color: name })
              : t('annot.color.pick', { color: name });
        const active = value === color;
        return (
          <button
            key={color}
            type="button"
            aria-label={label}
            data-tooltip={label}
            aria-pressed={value === undefined ? undefined : active}
            disabled={disabled}
            data-annot-color={color}
            // Giữ vùng chọn chữ: bấm nút không được làm mất đoạn đang chọn.
            onPointerDown={(e) => e.preventDefault()}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => onPick(color)}
            className="inline-flex size-11 shrink-0 items-center justify-center rounded-lg hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-50 sm:size-8"
          >
            <span
              aria-hidden="true"
              className={cx(
                'inline-flex size-6 items-center justify-center rounded-full ring-1 ring-border sm:size-5',
                SWATCH_CLASS[color],
                active && 'ring-2 ring-text',
              )}
            >
              {active && <Check className="size-3.5 text-paper" strokeWidth={3} />}
            </span>
          </button>
        );
      })}
    </span>
  );
}
