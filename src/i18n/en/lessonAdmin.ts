import type { lessonAdmin as vi } from '../vi/lessonAdmin';
import type { EnPart, SameAsVi } from './types';

export const lessonAdmin = {
  'lessonAdmin.back': 'Back to item list',
  'lessonAdmin.notFound': 'Lesson not found',
  'lessonAdmin.notFoundBody':
    'This item was deleted, is not a lesson, or belongs to another space.',
  'lessonAdmin.untitled': '(Untitled)',

  'lessonAdmin.create.title': 'Add lesson',
  'lessonAdmin.create.hint':
    'The lesson is created as a draft, then the editor opens so you can write it.',
  'lessonAdmin.create.submit': 'Create and edit',
  'lessonAdmin.create.done': 'Lesson created.',

  'lessonAdmin.info': 'Lesson details',
  'lessonAdmin.content': 'Content',
  'lessonAdmin.field.format': 'Format',
  'lessonAdmin.field.version': 'Version',
  'lessonAdmin.field.title': 'Title',
  'lessonAdmin.field.summary': 'Summary',
  'lessonAdmin.field.tags': 'Tags',
  'lessonAdmin.field.layout': 'Layout',
  'lessonAdmin.summaryHint': 'Shown under the title and on the item card. Up to 500 characters.',
  'lessonAdmin.tagsHint': 'Press Enter or comma to add a tag. Up to 20 tags.',
  'lessonAdmin.layout.flow': 'Continuous',
  'lessonAdmin.layout.flowHint': 'The whole lesson on one long page.',
  'lessonAdmin.layout.paged': 'Paged',
  'lessonAdmin.layout.pagedHint':
    'Page breaks <!-- pagebreak --> show as page dividers (good for lessons meant to be printed).',

  'lessonAdmin.toolbar': 'Formatting',
  'lessonAdmin.tool.bold': 'Bold (Ctrl B)',
  'lessonAdmin.tool.italic': 'Italic (Ctrl I)',
  'lessonAdmin.tool.heading': 'Heading (## / ###)',
  'lessonAdmin.tool.formula': 'Formula',
  'lessonAdmin.tool.code': 'Code',
  'lessonAdmin.tool.callout': 'Callout',
  'lessonAdmin.tool.image': 'Insert image',
  'lessonAdmin.ph.bold': 'bold text',
  'lessonAdmin.ph.italic': 'italic text',
  'lessonAdmin.ph.heading': 'Section title',
  'lessonAdmin.ph.formula': 'a^2 + b^2 = c^2',
  'lessonAdmin.ph.code': 'code',
  'lessonAdmin.ph.callout': 'Callout text',
  'lessonAdmin.body': 'Body (Markdown)',
  'lessonAdmin.bodyPlaceholder': '## First section\n\nWrite your content in Markdown…',
  'lessonAdmin.bodyHint':
    'Markdown, $…$ formulas, ```mermaid blocks, > [!NOTE] callouts. Paste or drop images into the box to insert them.',
  'lessonAdmin.dropHere': 'Drop images here to insert',
  'lessonAdmin.uploading': 'Uploading {count|# image|# images}…',
  'lessonAdmin.viewTabs': 'Write or preview',
  'lessonAdmin.view.write': 'Write',
  'lessonAdmin.view.preview': 'Preview',
  'lessonAdmin.previewEmpty': 'Nothing here yet.',
  'lessonAdmin.stats':
    '{words|# word|# words} · {minutes} min read · {toc|# TOC entry|# TOC entries}',

  'lessonAdmin.warnings': '{count|# thing|# things} to review',
  'lessonAdmin.warningsHint':
    'These do not block saving. Click a line to jump to that spot in the editor.',
  'lessonAdmin.issues.more': 'and {count} more',
  'lessonAdmin.loc.line': 'Line {n}',
  'lessonAdmin.issue.E_FRONT_MATTER':
    'Missing front matter: the document must start with a --- line followed by format, version and title lines.',
  'lessonAdmin.issue.E_YAML':
    'Front matter syntax error (one "key: value" per line, closed by a --- line).',
  'lessonAdmin.issue.E_FORMAT':
    'Not SVLF: needs "format: studyvault.lesson" and "version: 2" (older lessons with "version: 1" are still accepted).',
  'lessonAdmin.issue.E_REQUIRED': 'Missing {field}.',
  'lessonAdmin.issue.E_INVALID': 'Invalid {field}.',
  'lessonAdmin.issue.E_LIMIT': '{field} is over the limit ({max}).',
  'lessonAdmin.issue.E_LIMIT_BODY':
    'The body is too long (max {max} characters). Split it into several lessons.',
  'lessonAdmin.issue.W_UNKNOWN_KEY': 'Key "{key}" is not supported and will be dropped.',
  'lessonAdmin.issue.W_H1':
    'Level 1 heading (#) in the body: the lesson already has a title, use ## for main sections.',
  'lessonAdmin.issue.W_HEADING_SKIP': 'Heading level skipped (from level {previous} to {depth}).',
  'lessonAdmin.issue.W_CODE_LANG':
    'Code block has no language (e.g. ```python): it will not be highlighted.',
  'lessonAdmin.issue.W_HTML': 'HTML tag <{tag}> is not supported and will be stripped on display.',
  'lessonAdmin.issue.W_MISSING_ASSET': 'Image "{name}" is not in the space yet.',
  'lessonAdmin.issue.W_ASSET_NAME':
    'Invalid image name "{name}" (only lowercase letters without accents, digits, dots, hyphens and underscores).',
  'lessonAdmin.issue.W_LARGE':
    'This lesson is very long. Split it into several lessons so it opens faster.',
  'lessonAdmin.issue.W_TOC_LIMIT':
    'Too many sections: the table of contents keeps only the first {max}.',

  'lessonAdmin.error.titleRequired': 'Enter a title.',
  'lessonAdmin.error.titleLong': 'The title can be up to 200 characters.',
  'lessonAdmin.error.summaryLong': 'The summary can be up to 500 characters.',
  'lessonAdmin.error.tags': 'Up to 20 tags, each 1–50 characters.',
  'lessonAdmin.error.bodyLong':
    'The body is too long (max 500,000 characters). Split it into several lessons.',
  'lessonAdmin.error.fix': 'Fix the fields with errors before saving.',

  'lessonAdmin.save': 'Save',
  'lessonAdmin.saveShortcut': 'Save (Ctrl S)',
  'lessonAdmin.saved': 'Lesson saved.',
  'lessonAdmin.status.saving': 'Saving…',
  'lessonAdmin.status.unsaved': 'Unsaved changes (a draft is kept on this device).',
  'lessonAdmin.status.unsavedNoDraft':
    'Unsaved changes. Your browser does not allow keeping a draft, so save soon.',
  'lessonAdmin.status.saved': 'No unsaved changes.',
  'lessonAdmin.status.savedAt': 'Saved at {time}.',

  'lessonAdmin.draft.found': 'There is an unsaved draft on this device (from {time}).',
  'lessonAdmin.draft.older':
    'The lesson was saved again after this draft. If you restore it and save, you will be asked before overwriting.',
  'lessonAdmin.draft.restore': 'Restore',
  'lessonAdmin.draft.discard': 'Discard draft',
  'lessonAdmin.remoteChanged':
    'This lesson was just saved elsewhere (another tab or another person). When you save, you can choose to load the new version or overwrite it.',
  'lessonAdmin.remoteChangedAction': 'See options',

  'lessonAdmin.conflict.title': 'The lesson changed on the server',
  'lessonAdmin.conflict.body':
    'Someone (or another tab) saved this lesson after you opened it. Choose which version to keep.',
  'lessonAdmin.conflict.hint':
    '“Load latest version” discards your changes and opens the server version. “Overwrite” saves your version in place of the server version.',
  'lessonAdmin.conflict.reload': 'Load latest version',
  'lessonAdmin.conflict.overwrite': 'Overwrite with my version',

  'lessonAdmin.leave.title': 'Leave without saving?',
  'lessonAdmin.leave.body':
    'Your changes are not saved to the server. A draft is kept on this device, and you will be offered to restore it when you reopen the lesson.',
  'lessonAdmin.leave.confirm': 'Leave',
  'lessonAdmin.leave.stay': 'Stay',

  'lessonAdmin.image.failed': 'Could not insert image “{name}”: {reason}',
  'lessonAdmin.image.pasted': 'pasted image',
  'lessonAdmin.image.uploaded': 'Image “{name}” uploaded.',
  'lessonAdmin.image.reused': 'This image is already in the space, reusing “{name}”.',

  'lessonAdmin.tab.assets': 'Images',
  'lessonAdmin.assets.list': 'Space images and files',
  'lessonAdmin.assets.hint':
    '{count|# file|# files}. Use ![](asset:name) in a lesson. Renaming or deleting does not update lessons that use them.',
  'lessonAdmin.assets.hintEmpty': 'Images shared by all lessons in this space.',
  'lessonAdmin.assets.empty': 'No images yet',
  'lessonAdmin.assets.emptyBody':
    'Upload images here, or paste / drop them straight into the lesson editor.',
  'lessonAdmin.assets.upload': 'Upload images',
  'lessonAdmin.assets.shared': 'Shared',
  'lessonAdmin.assets.ofItem': 'Belongs to an item',
  'lessonAdmin.assets.copy': 'Copy insert syntax for “{name}”',
  'lessonAdmin.assets.copied': 'Copied {snippet}',
  'lessonAdmin.assets.copyFailed': 'Could not copy. Type ![](asset:name) by hand.',
  'lessonAdmin.assets.duplicate': 'This image is already in the space as “{name}”.',
  'lessonAdmin.assets.rename': 'Rename “{name}”',
  'lessonAdmin.assets.renameTitle': 'Rename image',
  'lessonAdmin.assets.renameSubmit': 'Rename',
  'lessonAdmin.assets.renamed': 'Renamed “{from}” to “{to}”.',
  'lessonAdmin.assets.name': 'New name',
  'lessonAdmin.assets.nameHint':
    'Lowercase letters without accents, digits, dots, hyphens, underscores.',
  'lessonAdmin.assets.nameInvalid':
    'Names may only contain lowercase letters without accents, digits, dots, hyphens and underscores (up to 120 characters).',
  'lessonAdmin.assets.checkingUsage': 'Looking for lessons that use this image…',
  'lessonAdmin.assets.notUsed': 'No lesson uses this image yet.',
  'lessonAdmin.assets.usageFailed':
    'Could not check which lessons use this image. Renaming or deleting it may leave those lessons with a missing image.',
  'lessonAdmin.assets.usedIn': 'Used in {list}.',
  'lessonAdmin.assets.usedInMore': 'Used in {list} and {count|# other lesson|# other lessons}.',
  'lessonAdmin.assets.renameWarn':
    'These lessons will show "missing image" until you fix the asset: reference in them.',
  'lessonAdmin.assets.delete': 'Delete “{name}”',
  'lessonAdmin.assets.deleteTitle': 'Delete image?',
  'lessonAdmin.assets.deleteBody': 'Delete “{name}” for good. This cannot be undone.',
  'lessonAdmin.assets.deleteConfirm': 'Delete image',
  'lessonAdmin.assets.deleted': '“{name}” deleted.',
  'lessonAdmin.assets.deletedNotCleaned':
    '“{name}” deleted. The file in storage could not be cleaned up yet; learners are not affected.',
  'importLesson.template.quizGroup': 'Quiz (multiple-choice questions)',
  'importLesson.template.lessonGroup': 'Lesson (Markdown reading)',
  'importLesson.prompt.batchTip':
    'For long materials Claude splits the answer into batches (about {size} per batch): paste each batch in step 4 in order, and type “tiếp” (continue) in Claude to get the next one.',
  'importLesson.guard.noLesson': 'No lesson could be read yet.',
  'importLesson.paste.hint':
    'Paste Claude’s whole reply (the ````markdown block). If the lesson comes in batches, paste them in order: the bodies are joined, and the front matter comes from batch 1.',
  'importLesson.paste.placeholder':
    '````markdown\n---\nformat: studyvault.lesson\nversion: 2\ntitle: …\n---\n…\n````',
  'importLesson.paste.live':
    'Read lesson “{title}” · {sections|# section|# sections} · about {minutes} min read',
  'importLesson.paste.liveErrors':
    'Could not read the lesson: {errors|# error|# errors} (see the Check step)',
  'importLesson.paste.blocks': '{count|# markdown block|# markdown blocks}',
  'importLesson.paste.noBlock': 'No markdown block, using the whole text',
  'importLesson.paste.empty': 'No content',
  'importLesson.paste.frontMatterDiffers':
    'The front matter of this batch differs from batch 1: only batch 1’s front matter is used, this one is ignored.',
  'importLesson.paste.order':
    'Batches are joined in list order. If you pasted the wrong batch, remove it and paste again.',
  'importLesson.paste.removeBody':
    'The body of this batch will be removed from the lesson being imported.',
  'importLesson.loc': 'Batch {batch} · line {line}',
  'importLesson.check.errors': '{count|# error|# errors} to fix before saving.',
  'importLesson.check.backToPaste': 'Back to Paste',
  'importLesson.check.ok': 'Lesson read with no errors.',
  'importLesson.check.size': 'Content',
  'importLesson.check.sizeValue':
    '{sections|# TOC entry|# TOC entries} · about {minutes} min read · {images|# image|# images}',
  'importLesson.check.frontMatterDiffers':
    'The front matter of batch {list} differs from batch 1 (ignored; batch 1’s front matter is used).',
  'importLesson.check.warningsHint':
    'These do not block saving. You can fix them later in the lesson editor, or ask Claude to fix them and paste again.',
  'importLesson.assets.title': 'Images in the lesson',
  'importLesson.assets.space': 'Space for the images',
  'importLesson.assets.spaceHint':
    'Images uploaded here are shared across the whole space, so pick the space where the lesson will be saved.',
  'importLesson.assets.allPresent': 'All images the lesson uses are here ({count}).',
  'importLesson.assets.missing':
    '{count|# image is|# images are} missing. Upload each one with the exact name below (Claude lists the images to upload after each batch).',
  'importLesson.assets.upload': 'Upload image',
  'importLesson.assets.badName': 'Invalid name, fix it in the lesson',
  'importLesson.assets.takenByOther':
    'This name belongs to another lesson’s private image, rename it in the lesson',
  'importLesson.assets.optional':
    'You can save first and upload images later in the space’s Images tab; missing images show a placeholder.',
  'importLesson.preview.hint':
    'The lesson as learners will see it. Nothing is saved yet; images not uploaded yet show a placeholder.',
  'importLesson.target.existing': 'Existing lesson',
  'importLesson.target.existingHint': 'Replace all the content of an existing lesson.',
  'importLesson.target.new': 'New lesson',
  'importLesson.target.newHint': 'Create a lesson item (draft) in the selected space.',
  'importLesson.target.lesson': 'Lesson',
  'importLesson.target.pick': 'Choose a lesson',
  'importLesson.target.none': 'This space has no lessons yet: choose “New lesson”.',
  'importLesson.target.need': 'Choose a lesson.',
  'importLesson.save.summary': 'Will save lesson “{title}” ({sections|# TOC entry|# TOC entries}).',
  'importLesson.save.target': 'Target lesson',
  'importLesson.save.replaceWarn':
    'This lesson already has content: saving replaces the whole body, title, summary and tags with the imported version.',
  'importLesson.save.submit': 'Save lesson',
  'importLesson.save.confirmTitle': 'Replace lesson content?',
  'importLesson.save.confirmBody':
    'All current content of “{title}” will be replaced by the imported version. This cannot be undone.',
  'importLesson.save.confirm': 'Replace content',
  'importLesson.save.done': 'Lesson “{title}” saved.',
} satisfies EnPart<typeof vi>;

export const identical: SameAsVi<typeof vi> = [
  'lessonAdmin.tool.code',
  'lessonAdmin.ph.formula',
  'lessonAdmin.ph.code',
  'importLesson.paste.placeholder',
];
