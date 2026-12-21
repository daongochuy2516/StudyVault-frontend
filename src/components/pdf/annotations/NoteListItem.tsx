import { CornerDownRight, StickyNote, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { AnnotationColor } from '../../../api/annotations';
import { t } from '../../../i18n/t';
import { Button } from '../../ui/Button';
import { cx } from '../../ui/cx';
import { IconButton } from '../../ui/IconButton';
import { ColorSwatches } from './ColorSwatches';
import { NoteForm } from './NoteForm';
import { SWATCH_CLASS } from './styles';

export interface NoteListItemProps {
  id: string;
  color: AnnotationColor;
  quote: string | null;
  noteMd: string | null;
  /** Dòng phụ: heading / trang. */
  where?: string;
  /** Nhảy tới đoạn (không truyền = mồ côi, không có chỗ để nhảy). */
  onJump?: () => void;
  jumpLabel?: string;
  onColor: (color: AnnotationColor) => void;
  onSaveNote: (note: string) => void;
  onDelete: () => void;
  deleting?: boolean;
}

/** Một dòng trong bảng Ghi chú: đoạn trích, ghi chú, nhảy tới, đổi màu, sửa ghi chú, xoá. */
export function NoteListItem({
  id,
  color,
  quote,
  noteMd,
  where,
  onJump,
  jumpLabel,
  onColor,
  onSaveNote,
  onDelete,
  deleting,
}: NoteListItemProps) {
  const [editing, setEditing] = useState(false);
  const shortQuote = quoteLabel(quote);
  return (
    <li
      data-annot-entry={id}
      className="flex flex-col gap-2 rounded-xl border border-border bg-bg/40 p-3"
    >
      <div className="flex items-start gap-2">
        <span
          aria-hidden="true"
          className={cx('mt-1 size-3 shrink-0 rounded-full', SWATCH_CLASS[color])}
        />
        <div className="min-w-0 flex-1">
          {where && <p className="truncate text-xs text-muted">{where}</p>}
          {quote && (
            <blockquote className="line-clamp-3 text-sm text-text italic break-words">
              “{quote}”
            </blockquote>
          )}
        </div>
      </div>
      {noteMd && !editing && (
        <p className="text-sm whitespace-pre-wrap text-text break-words">{noteMd}</p>
      )}
      {editing ? (
        <NoteForm
          initial={noteMd}
          onSave={(note) => {
            onSaveNote(note);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
          onRemove={noteMd ? () => onSaveNote('') : undefined}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-1">
          {onJump && (
            <Button
              size="sm"
              variant="secondary"
              icon={<CornerDownRight className="size-4" aria-hidden="true" />}
              onClick={onJump}
              data-annot-jump=""
            >
              {jumpLabel ?? t('annot.panel.jump')}
            </Button>
          )}
          <IconButton
            label={t(noteMd ? 'annot.note.edit' : 'annot.note.add')}
            icon={<StickyNote className="size-5" aria-hidden="true" />}
            onClick={() => setEditing(true)}
          />
          <ColorSwatches value={color} verb="change" onPick={onColor} />
          <IconButton
            label={t('annot.panel.deleteOne', { quote: shortQuote })}
            variant="danger"
            icon={<Trash2 className="size-5" aria-hidden="true" />}
            loading={deleting}
            onClick={onDelete}
            className="ms-auto"
          />
        </div>
      )}
    </li>
  );
}

/** Đoạn trích rút gọn cho nhãn nút (trình đọc màn hình đọc được đang xoá đoạn nào). */
export function quoteLabel(quote: string | null): string {
  const q = (quote ?? '').trim();
  if (q === '') return t('annot.panel.title');
  return q.length > 40 ? `${q.slice(0, 40)}…` : q;
}
