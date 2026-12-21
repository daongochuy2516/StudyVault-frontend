import type { fileItem as vi } from '../vi/fileItem';
import type { EnPart, SameAsVi } from './types';

export const fileItem = {
  'fileItem.pdf.addTitle': 'Add PDF file',
  'fileItem.pdf.editTitle': 'Edit PDF item',
  'fileItem.html.addTitle': 'Add HTML page',
  'fileItem.html.editTitle': 'Edit HTML page item',
  'fileItem.add': 'Add item',
  'fileItem.added': 'Added “{title}”.',
  'fileItem.slugHint':
    'Used in the item’s URL. Lowercase letters without accents, digits and hyphens only.',
  'fileItem.file': 'File',
  'fileItem.pdf.fileHint': 'One .pdf file, up to 50 MB.',
  'fileItem.html.fileHint':
    'One self-contained .html file (CSS, scripts and images embedded in the file), up to 10 MB.',
  'fileItem.choose': 'Choose file',
  'fileItem.replace': 'Replace file',
  'fileItem.chosen': 'Selected: {name} · {size}',
  'fileItem.current': 'Current file: {name} · {size}',
  'fileItem.currentPages': 'Current file: {name} · {size} · {pages|# page|# pages}',
  'fileItem.none': 'This item has no file yet.',
  'fileItem.fileRequired': 'Choose a file to upload.',
  'fileItem.checking': 'Checking file…',
  'fileItem.pages': '{n|# page|# pages}',
  'fileItem.pagesUnknown':
    'Could not count the pages (password-protected or damaged PDF?). You can still upload it.',
  'fileItem.duplicate':
    'This file has the same content as an existing item in the space: {titles}.',
  'fileItem.relativeRefs':
    'The page refers to external files that will not load when viewed (the page runs in an isolated frame with only the file’s own content): {refs}. Embed them in the file.',
  'fileItem.relativeRefsMore': '{refs} and other files',
  'fileItem.charset':
    'The page declares the “{charset}” encoding. The viewer reads every page as UTF-8, so accented characters may break; save the file as UTF-8.',
  'fileItem.allowDownload': 'Allow PDF download',
  'fileItem.allowDownloadHint':
    'Only shows or hides the download button in the viewer; anyone who can view it can still save the file.',
  'fileItem.uploading': 'Uploading… {pct}%',
  'fileItem.uploadFailed':
    'The item was created but the file could not be uploaded: {message} Press Save to try again.',
  'fileItem.cleanupFailed':
    'File replaced. The old file could not be removed from storage yet; this does not affect learners.',
  'fileItem.saved': 'Saved “{title}”.',
} satisfies EnPart<typeof vi>;

export const identical: SameAsVi<typeof vi> = ['fileItem.file'];
