import {
  AArrowDown,
  AArrowUp,
  BookOpen,
  Maximize,
  Minimize,
  MoveHorizontal,
  Printer,
  Search,
  Volume2,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { ThemeMenu } from '../../components/ThemeMenu';
import { IconButton, cx } from '../../components/ui';
import { t } from '../../i18n/t';
import type { TranslationKey } from '../../i18n/vi';
import { FONT_SIZES, LINE_WIDTHS, stepValue, type LineWidth, type ReaderPrefs } from './prefs';

const WIDTH_LABEL: Record<LineWidth, TranslationKey> = {
  narrow: 'lessonReader.width.narrow',
  normal: 'lessonReader.width.normal',
  wide: 'lessonReader.width.wide',
};

export interface ReaderToolbarProps {
  /** vertical: cột công cụ bên phải (từ 1024px); horizontal: thanh dính dưới header. */
  orientation: 'vertical' | 'horizontal';
  prefs: ReaderPrefs;
  onPrefs: (patch: Partial<ReaderPrefs>) => void;
  fullscreen: boolean;
  onFullscreen: () => void;
  onFind: () => void;
  findOpen: boolean;
  /** Nút dấu trang (LessonBookmarkControls), đặt sau nút tìm. */
  bookmarks?: ReactNode;
  /** Đọc to (P6-15). Không truyền = trình duyệt không hỗ trợ, ẩn nút. */
  readAloud?: { active: boolean; onToggle: () => void };
  /**
   * Chế độ trang A4 (P6-13). Dưới 640px ẩn (thanh công cụ hết chỗ): bài có ngắt trang có nút bật ở
   * header (LessonReader), thanh chế độ trang có nút tắt.
   */
  sheets?: { active: boolean; onToggle: () => void };
}

/** Công cụ đọc: cỡ chữ, độ rộng dòng, giao diện, tìm, dấu trang, đọc to, trang A4, toàn màn hình, in. */
export function ReaderToolbar({
  orientation,
  prefs,
  onPrefs,
  fullscreen,
  onFullscreen,
  onFind,
  findOpen,
  bookmarks,
  readAloud,
  sheets,
}: ReaderToolbarProps) {
  const vertical = orientation === 'vertical';
  const nextWidth = LINE_WIDTHS[(LINE_WIDTHS.indexOf(prefs.lineWidth) + 1) % LINE_WIDTHS.length];
  return (
    <div
      role="toolbar"
      aria-label={t('lessonReader.toolbar')}
      aria-orientation={orientation}
      className={cx(
        'flex items-center gap-1',
        vertical
          ? 'flex-col rounded-xl border border-border bg-surface p-1'
          : 'justify-between py-1 sm:justify-start',
      )}
    >
      <IconButton
        label={t('lessonReader.fontSmaller')}
        icon={<AArrowDown className="size-5" aria-hidden="true" />}
        disabled={prefs.fontSize === FONT_SIZES[0]}
        onClick={() => onPrefs({ fontSize: stepValue(FONT_SIZES, prefs.fontSize, -1) })}
      />
      <IconButton
        label={t('lessonReader.fontLarger')}
        icon={<AArrowUp className="size-5" aria-hidden="true" />}
        disabled={prefs.fontSize === FONT_SIZES[FONT_SIZES.length - 1]}
        onClick={() => onPrefs({ fontSize: stepValue(FONT_SIZES, prefs.fontSize, 1) })}
      />
      {/* Màn hẹp: dòng đã vừa màn hình, nút độ rộng vô nghĩa. */}
      <IconButton
        label={t('lessonReader.width', { value: t(WIDTH_LABEL[prefs.lineWidth]) })}
        icon={<MoveHorizontal className="size-5" aria-hidden="true" />}
        className="max-sm:hidden"
        onClick={() => onPrefs({ lineWidth: nextWidth ?? 'normal' })}
      />
      <ThemeMenu />
      <IconButton
        label={t('lessonReader.find')}
        icon={<Search className="size-5" aria-hidden="true" />}
        aria-pressed={findOpen}
        onClick={onFind}
      />
      {bookmarks}
      {readAloud && (
        <IconButton
          label={t(readAloud.active ? 'readAloud.close' : 'readAloud.open')}
          icon={<Volume2 className="size-5" aria-hidden="true" />}
          aria-pressed={readAloud.active}
          onClick={readAloud.onToggle}
          data-read-aloud-toggle=""
        />
      )}
      {sheets && (
        <IconButton
          label={t(sheets.active ? 'paged.toFlow' : 'paged.toPaged')}
          icon={<BookOpen className="size-5" aria-hidden="true" />}
          aria-pressed={sheets.active}
          onClick={sheets.onToggle}
          className="max-sm:hidden"
          data-paged-toggle=""
        />
      )}
      <IconButton
        label={t(fullscreen ? 'lessonReader.exitFullscreen' : 'lessonReader.fullscreen')}
        icon={
          fullscreen ? (
            <Minimize className="size-5" aria-hidden="true" />
          ) : (
            <Maximize className="size-5" aria-hidden="true" />
          )
        }
        onClick={onFullscreen}
      />
      <IconButton
        label={t('lessonReader.print')}
        icon={<Printer className="size-5" aria-hidden="true" />}
        className="max-sm:hidden"
        onClick={() => window.print()}
      />
    </div>
  );
}
