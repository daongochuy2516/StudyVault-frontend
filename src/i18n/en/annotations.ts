import type { annotations as vi } from '../vi/annotations';
import type { EnPart } from './types';

export const annotations = {
  // Màu
  'annot.color.yellow': 'Yellow',
  'annot.color.green': 'Green',
  'annot.color.blue': 'Blue',
  'annot.color.pink': 'Pink',
  'annot.color.purple': 'Purple',
  'annot.color.pick': 'Highlight {color}',
  'annot.color.change': 'Change to {color}',

  // Ô nổi khi chọn chữ / bấm vào đoạn đã tô
  'annot.popover.new': 'Highlight selection',
  'annot.popover.edit': 'Highlighted text',
  'annot.note.add': 'Add note',
  'annot.note.edit': 'Edit note',
  'annot.note.label': 'Note',
  'annot.note.placeholder': 'Write your note…',
  'annot.note.save': 'Save note',
  'annot.note.cancel': 'Cancel',
  'annot.note.remove': 'Remove note',
  'annot.note.length': '{n} / {max} characters',
  'annot.note.hint': 'Ctrl + Enter to save',
  'annot.delete': 'Delete highlight',
  'annot.close': 'Close',
  'annot.added': 'Highlighted',
  'annot.noteSaved': 'Note saved',
  'annot.deleted': 'Highlight deleted',
  'annot.tooLong': 'Selection too long: you can highlight up to 1000 characters at a time.',
  'annot.locked': 'Loading your session, try again in a moment.',

  // Bảng "Ghi chú"
  'annot.panel.title': 'Notes',
  'annot.panel.open': 'Notes and highlights ({n})',
  'annot.panel.loading': 'Loading notes…',
  'annot.panel.empty':
    'No highlights or notes yet. Select some text in the lesson to highlight it or add a note.',
  'annot.panel.emptyPdf':
    'No highlights or notes yet. Select text on a page to highlight it, or turn on the pen to draw.',
  'annot.panel.jump': 'Go to this passage',
  'annot.panel.jumpPage': 'Go to page {page}',
  'annot.panel.top': 'Top of lesson',
  'annot.panel.page': 'Page {page}',
  'annot.panel.pageMissing': 'Page {page} (no longer in the file)',
  'annot.panel.ink': '{n|# stroke|# strokes}',
  'annot.panel.orphans': 'No longer found in the lesson ({n})',
  'annot.panel.orphansHint':
    'The lesson was edited, so the passages below no longer match anywhere. Your notes are kept; delete them if you no longer need them.',
  'annot.panel.deleteOne': 'Delete “{quote}”',
  'annot.panel.guestNote':
    'Notes are stored only in this browser (clearing browser data deletes them). Sign in to save them to your account.',
  'annot.panel.privateNote':
    'Notes are stored in your account and only you can see them (admins cannot either).',
  'annot.panel.deleteAll': 'Delete all notes on this item',
  'annot.panel.deleteAllConfirm':
    'Delete all highlights, notes and strokes on this item ({n})? This cannot be undone.',
  'annot.panel.deleteAllYes': 'Delete all',
  'annot.panel.deletedAll': 'All notes on this item deleted',
  'annot.move.body': 'You have {n|# note|# notes} saved on this device from before you signed in.',
  'annot.move.go': 'Move to account',
  'annot.move.later': 'Later',
  'annot.move.done': 'Moved {n|# note|# notes} to your account',
  'annot.move.pendingLabel':
    '{label}, {n|# note|# notes} on this device waiting to move to your account',

  // PDF: bút, cục tẩy
  'annot.pdf.tools': 'Notes and drawing',
  'annot.pdf.toolsBar': 'Note tools',
  'annot.pdf.pen': 'Pen',
  'annot.pdf.eraser': 'Eraser',
  'annot.pdf.penColor': 'Pen color: {color}',
  'annot.pdf.drawHint': 'Drag on the page to draw. Turn off the pen to scroll with your finger.',
  'annot.pdf.eraseHint': 'Tap or drag across a stroke to erase it.',
  'annot.pdf.selectHint': 'Select text on the page to highlight it or add a note.',
  'annot.pdf.strokeTooBig': 'Stroke too long. Draw it as several shorter strokes.',
  'annot.pdf.erased': 'Stroke erased',
  'annot.pdf.close': 'Close note tools',

  // Trang /me
  'annot.me.bookmarks': 'Bookmarks',
  'annot.me.bookmarksEmpty':
    'No bookmarks yet. Click the bookmark icon while reading a lesson or PDF to save a spot to come back to.',
  'annot.me.notes': 'My notes',
  'annot.me.notesEmpty':
    'No notes yet. While reading a lesson or PDF, select some text to highlight it or add a note.',
  'annot.me.loadFailed': 'Could not load the list.',
  'annot.me.lesson': 'Lesson',
  'annot.me.pdf': 'PDF',
  'annot.me.inSpace': 'in {space}',
  'annot.me.more': 'Show {n} more',
  'annot.me.less': 'Show less',
  'annot.me.privacy': 'Only you can see your bookmarks and notes, not even admins.',
  'annot.me.deleteAll': 'Delete all notes and bookmarks',
  'annot.me.deleteAllTitle': 'Delete all notes and bookmarks?',
  'annot.me.deleteAllBody':
    'All your bookmarks, highlights, notes and strokes on every item will be deleted permanently, including on items you can no longer view.',
  'annot.me.deletedAll': 'Deleted {n|# entry|# entries}',

  // Trợ giúp
  'annot.help.title': 'Highlights, notes and drawing on PDFs',
  'annot.help.intro':
    'While reading a lesson or PDF, you can highlight key passages, add notes beside them and (on PDFs) draw by hand.',
  'annot.help.select':
    'Select some text (drag with the mouse, or press and hold on a phone): a popup appears with 5 colors and an "Add note" button. Click highlighted text to change its color, edit the note or delete it.',
  'annot.help.panel':
    'The "Notes" button on the toolbar opens a list of every highlight in lesson order; click "Go to this passage" to jump to it.',
  'annot.help.orphans':
    'If the lesson is edited and a highlight no longer matches, the note is not lost: it moves to the end of the list under "No longer found in the lesson", with the old quote.',
  'annot.help.pdf':
    'On PDFs: click "Notes and drawing" to turn on the pen (drag on the page to draw; turn off the pen to scroll with your finger) or the eraser (tap a stroke to erase it).',
  'annot.help.me': 'The "My progress" page collects all your bookmarks and notes, grouped by item.',
  'annot.help.privacy':
    'Account notes are visible only to you, not even to admins. Guests store them in the current browser; sign in, then reopen the item to move them to your account.',
} satisfies EnPart<typeof vi>;
