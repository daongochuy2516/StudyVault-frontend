import type { readerExtras as vi } from '../vi/readerExtras';
import type { EnPart } from './types';

export const readerExtras = {
  // A4 page mode
  'paged.mode': 'Viewing as A4 pages',
  'paged.toPaged': 'View as A4 pages',
  'paged.toFlow': 'Continuous view',
  'paged.toPagedShort': 'A4 pages',
  'paged.spread': 'Two pages side by side',
  'paged.single': 'Single page',
  'paged.print': 'Print / Save as PDF',
  'paged.sheet': 'Page {n} of {total}',

  // Read aloud
  'readAloud.open': 'Read this lesson aloud',
  'readAloud.close': 'Turn off read aloud',
  'readAloud.region': 'Read aloud',
  'readAloud.progress': 'Reading sentence {current} of {total}',
  'readAloud.finished': 'Finished reading the lesson',
  'readAloud.nothing': 'There is no text to read',
  'readAloud.pause': 'Pause',
  'readAloud.resume': 'Resume',
  'readAloud.restart': 'Read again from the selected section',
  'readAloud.stop': 'Stop reading',
  'readAloud.rate': 'Reading speed: {rate}',
  'readAloud.rateNext': 'Change to {rate}',
  'readAloud.noVoice':
    'This device has no Vietnamese voice, so the default voice is used. Install a Vietnamese voice in your operating system settings for clearer speech.',

  // Bookmarks
  'bookmarks.title': 'Bookmarks',
  'bookmarks.open': 'Bookmarks ({n})',
  'bookmarks.loading': 'Loading bookmarks…',
  'bookmarks.empty': 'No bookmarks in this item yet.',
  'bookmarks.added': 'Bookmark added',
  'bookmarks.removed': 'Bookmark removed',
  'bookmarks.delete': 'Delete bookmark “{label}”',
  'bookmarks.lessonTop': 'Start of lesson',
  'bookmarks.addHeading': 'Bookmark “{heading}”',
  'bookmarks.removeHeading': 'Remove bookmark “{heading}”',
  'bookmarks.headingMissing':
    'This section is no longer in the lesson (opening it goes to the start)',
  'bookmarks.addPage': 'Bookmark page {page}',
  'bookmarks.removePage': 'Remove bookmark on page {page}',
  'bookmarks.pdfPage': 'Page {page}',
  'bookmarks.pdfPageOf': 'Page {page} of {total}',
  'bookmarks.pageMissing': 'The file no longer has this page (opening it goes to the last page)',
  'bookmarks.guestNote':
    'You are not signed in: bookmarks are saved only in this browser and are lost when you clear browser data.',
  'bookmarks.privateNote':
    'Bookmarks are saved in your account and only you can see them (not even admins).',

  // Errors (014_annotations)
  'error.invalidAnnotation': 'Invalid bookmark or note position.',
  'error.annotationLimit': 'This item has too many bookmarks and notes. Delete some first.',
  'error.annotationItemType': 'Only lessons and PDFs can have bookmarks and notes.',
  'error.storageUnavailable':
    'Your browser does not allow saving data (private mode or out of space). Sign in to save to your account.',

  // Help: "Reading" section
  'help.reader.title': 'Reading: A4 pages, read aloud, bookmarks',
  'help.reader.intro':
    'These tools are on the lesson toolbar (and on the PDF viewer toolbar for bookmarks).',
  'help.reader.paged':
    'A4 pages: the “View as A4 pages” button splits the lesson into sheets where the author placed page breaks. Lessons set to page mode open this way. From 1280px wide you can view two pages side by side. A sheet longer than A4 grows taller instead of splitting. On phones, the “A4 pages” button sits right below the lesson title.',
  'help.reader.print':
    'Print / Save as PDF: opens the browser print dialog, one sheet per A4 page (15 mm margins). Choose “Save as PDF” to get a file.',
  'help.reader.readAloud':
    'Read aloud: reads from the section you are viewing, highlights the current sentence, and lets you change the speed. Code blocks are skipped; formulas are read only if they have a description; images are read by their caption. Switching tabs pauses reading (press “Resume” to continue from that sentence); leaving the lesson stops it. If your browser does not support it, the button is not shown.',
  'help.reader.bookmarks':
    'Bookmarks: mark the section you are reading (lessons) or the page you are viewing (PDF), then reopen it from the “Bookmarks” list.',
  'help.reader.privacy':
    'Your bookmarks and notes are private: not even admins can see them. If you lose access to a space, they are hidden (no one can read the quoted content) until you regain access.',
  'help.reader.guest': 'If you are not signed in, bookmarks are saved only in the current browser.',
} satisfies EnPart<typeof vi>;
