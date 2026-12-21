import type { duplicate as vi } from '../vi/duplicate';
import type { EnPart } from './types';

export const duplicate = {
  'duplicate.action': 'Duplicate',
  'duplicate.item.label': 'Duplicate “{title}”',
  'duplicate.space.label': 'Duplicate space “{title}”',
  'duplicate.item.title': 'Duplicate item',
  'duplicate.space.title': 'Duplicate space',
  'duplicate.item.description':
    'Copies the item and its content (questions, lesson, files, images) into a new draft item. Learning progress, notes and import history are not copied.',
  'duplicate.space.description':
    'Copies every item (except those in the trash), images and the cover image into a new space. The new space is private, a draft, with no password and no members; you are the owner.',
  'duplicate.target': 'Copy to space',
  'duplicate.targetHint':
    'Only spaces you can edit are listed. Copying to another space also copies the shared images the lesson uses.',
  'duplicate.disabled':
    'This space has “Allow duplicating” turned off: only the space owner and admins can duplicate. Ask the space owner to turn it on in the Access tab.',
  'duplicate.targetCurrent': '{title} (this space)',
  'duplicate.targetLoading': 'Loading spaces…',
  'duplicate.targetThis': 'This space',
  'duplicate.targetLoadFailed':
    'Could not load the list of spaces ({message}). You can still duplicate within this space.',
  'duplicate.titleField': 'Title of the copy',
  'duplicate.slugField': 'Slug of the copy',
  'duplicate.slugHint': 'Lowercase letters without accents, digits and hyphens only.',
  'duplicate.titleSuffix': ' (copy)',
  'duplicate.submit': 'Duplicate',

  // Chép file
  'duplicate.copying': 'Copying files {done}/{total}…',
  'duplicate.copyingLabel': 'File copy progress',
  'duplicate.copyingHint': 'Keep this page open until copying finishes.',
  'duplicate.failed.title': '{count|# file|# files} could not be copied',
  'duplicate.failed.body':
    'The copy was created but is missing these files: the matching images, PDFs, HTML pages or cover image will not show. Click Retry files to try again. If you close this dialog the list is not kept: you will have to upload each file again in the copy.',
  'duplicate.failed.list': 'Files not copied',
  'duplicate.retry': 'Retry files',
  'duplicate.closeAnyway': 'Close, skip failed files',

  // Công tắc ở tab Truy cập (025_fork_toggle, D-55)
  'duplicate.toggle.label': 'Allow duplicating',
  'duplicate.toggle.hint':
    'On: co-editors can also duplicate items and the whole space (a duplicated space belongs to whoever makes it). Off (default): only the space owner and admins.',

  // Kết quả
  'duplicate.done.item': 'Duplicated “{title}”.',
  'duplicate.done.itemOther': 'Duplicated “{title}” to “{space}”.',
  'duplicate.done.space': 'Duplicated space “{title}”.',

  // Lỗi
  'duplicate.error.assetConflict':
    'The target space already has images with the same name but different content: {names}. Rename the images in one of the two spaces and try again.',
  'duplicate.error.tooLarge':
    'The space is too large to duplicate at once (up to 500 items and 2000 files). Split the space or duplicate items one by one.',
  'duplicate.error.assetConflictShort':
    'The target space already has images with the same name but different content. Rename the images and try again.',

  // Trợ giúp
  'duplicate.help.title': 'Duplicate spaces and items',
  'duplicate.help.intro':
    'Use this to build a new quiz from an old one, move a copy of a lesson to another space, or start a new class from existing materials.',
  'duplicate.help.item':
    'Item: click the duplicate button on the item’s row in the Items tab, pick the target space, and edit the title and slug. The copy is a draft at the end of the list.',
  'duplicate.help.space':
    'Space: click the duplicate button on the Space page. The new space is private, a draft, with no password and no members; each item keeps its status, but no one sees it until you publish the space.',
  'duplicate.help.what':
    'Copied: questions (numbering, answers, explanations; import warning flags are dropped), lessons, links, PDF / HTML files, images and the cover image. Not copied: learning progress, attempts, notes, bookmarks, import history, members, password.',
  'duplicate.help.assets':
    'Copying a lesson to another space also copies the shared images it uses. If the target space already has an image with the same name but different content, it is not copied, so the lesson never shows the wrong image: rename the image and try again. Within the same space, the lesson’s own images get new names and the copy is updated to match.',
  'duplicate.help.files':
    'Files are copied after the copy is created. If the network fails midway, the dialog keeps the list of files not yet copied and offers a Retry files button. If you close the dialog while files have failed, you have to upload those files again in the copy.',
  'duplicate.help.embeds':
    'Questions embedded in a lesson point to a quiz by slug in the same space. Copying the lesson to another space does not copy that quiz: duplicate the quiz there first (keeping its slug), or edit the slug in the copied lesson’s embed block.',
  'duplicate.help.who':
    'Space owners and admins can always duplicate. Co-editors can duplicate (items, within this space or into another one, and the whole space) only when the space owner turns on “Allow duplicating” in the Access tab; it is off by default and is not copied to duplicates. The target must be a space you can edit; duplicating a space also requires permission to create spaces, and the copy belongs to whoever makes it.',
} satisfies EnPart<typeof vi>;
