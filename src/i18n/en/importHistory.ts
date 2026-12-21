import type { importHistory as vi } from '../vi/importHistory';
import type { EnPart, SameAsVi } from './types';

// Do not put double curly braces in strings: t() replaces {name} with a parameter.
export const importHistory = {
  'importHistory.title': 'Import history',
  'importHistory.intro':
    'Every import (pasting Claude’s output or importing a file) is recorded. You can undo the latest import that has not been undone.',
  'importHistory.introLesson':
    'Every save from "Import with AI" is recorded. You can undo the latest one that has not been undone.',
  'importHistory.empty': 'No imports yet.',
  'importHistory.mode.append': 'Append',
  'importHistory.mode.replace_section': 'Replace matching sections',
  'importHistory.mode.replace_all': 'Replace all',
  'importHistory.mode.new_section': 'Create new sections',
  'importHistory.mode.lesson': 'Replace lesson content',
  'importHistory.via.aiPaste': 'Pasted from Claude',
  'importHistory.via.file': 'From file',
  'importHistory.via.legacy': 'Legacy data',
  'importHistory.via.editor': 'Editor',
  'importHistory.override': 'Edited template',
  'importHistory.overrideHint':
    'The prompt used the template an admin edited in the app, not the default one.',
  'importHistory.template': 'Template {name} v{version}',
  'importHistory.countsQuiz': 'Questions: {inserted} added · {updated} edited · {deleted} deleted',
  'importHistory.countsSections': '{count|# new section|# new sections}',
  'importHistory.countsLesson': '{chars|# character|# characters} · {toc|# heading|# headings}',
  'importHistory.by': '{name} · {time}',
  'importHistory.unknownActor': 'Deleted account',
  'importHistory.latest': 'Latest',
  'importHistory.undoneBadge': 'Undone',
  'importHistory.undoneAt': 'Undone by {name} · {time}',
  'importHistory.undo': 'Undo',
  'importHistory.undoLabel': 'Undo the import from {time}',
  'importHistory.tooLarge': 'Too large to undo ({size})',
  'importHistory.tooLargeHint':
    'The snapshot before this import was over 8 MB, so it was not saved.',
  'importHistory.expired': 'No snapshot left to undo',
  'importHistory.expiredHint': 'Snapshots of old imports (over 90 days) have been cleaned up.',
  'importHistory.staleBadge': 'Edited since import',
  'importHistory.confirmTitle': 'Undo this import?',
  'importHistory.confirmQuiz':
    'Questions added by this import ({inserted}) are deleted; edited or deleted questions and sections go back to exactly how they were before the import. Study stats for deleted questions will be lost.',
  'importHistory.confirmLesson':
    'The body, title, summary, tags and display settings go back to how they were before the import.',
  'importHistory.staleWarn':
    'The item was edited after this import. Undoing will overwrite those edits on the affected questions and sections (or lesson).',
  'importHistory.confirm': 'Undo',
  'importHistory.confirmForce': 'Undo anyway',
  'importHistory.done':
    'Undone. Questions: {deleted} removed, {restored} reverted, {reinserted} restored.',
  'importHistory.doneLesson': 'Undone: the lesson is back to its version before the import.',
  'importHistory.showMore': 'Show {count|# more import|# more imports}',
  'importHistory.error.notLatest': 'Only the latest import can be undone.',
  'importHistory.error.alreadyUndone': 'This import has already been undone.',
  'importHistory.error.notUndoable': 'This import no longer has a snapshot to undo.',
  'importHistory.error.stale': 'The item changed after the import. Confirm again to undo anyway.',
  'importHistory.error.undoConflict':
    'Could not undo: an old section key or question number was reused after the import. Fix it by hand.',

  'importHistory.saved.title': 'Saved',
  'importHistory.saved.quiz': 'Questions: {inserted} added, {updated} edited, {deleted} deleted.',
  'importHistory.saved.lesson': 'Lesson "{title}" saved.',
  'importHistory.saved.openQuiz': 'Open quiz editor',
  'importHistory.saved.openLesson': 'Open lesson editor',
  'importHistory.saved.undo': 'Undo',
  'importHistory.saved.undone': 'This save was undone.',
  'importHistory.saved.noRun': 'To undo, open the editor and see Import history.',
  'importHistory.saved.restart': 'Import another batch',
  'importHistory.saved.editAgain': 'Edit and save again',

  'prompts.nav': 'Prompt templates',
  'prompts.title': 'Prompt templates',
  'prompts.subtitle':
    'Edit the "Import with AI" templates. Edits are saved on the server and replace the built-in defaults for everyone using the wizard and the Claude Skill.',
  'prompts.list': 'Templates',
  'prompts.group.svqf': 'Question templates (SVQF)',
  'prompts.group.svlf': 'Lesson templates (SVLF)',
  'prompts.status.default': 'Default',
  'prompts.status.overridden': 'Edited',
  'prompts.status.outdated': 'Code is newer',
  'prompts.status.invalid': 'Invalid edit',
  'prompts.pick': 'Choose a template to view or edit.',
  'prompts.notFound': 'This template does not exist.',
  'prompts.version': 'v{version}',
  'prompts.tabs': 'Template views',
  'prompts.tab.edit': 'Edit',
  'prompts.tab.preview': 'Preview',
  'prompts.tab.diff': 'Compare with original',
  'prompts.editor.label': 'Template content',
  'prompts.editor.hint':
    'Placeholders (text in double curly braces) are filled from the options in step 2 of the wizard. Use only the placeholders below; the spec placeholder is required.',
  'prompts.placeholders': 'Available placeholders',
  'prompts.placeholderRequired': 'required',
  'prompts.placeholderUnused': 'unused',
  'prompts.insert': 'Insert {name} at the cursor',
  'prompts.error.unknown': 'Invalid placeholders: {list}.',
  'prompts.error.required': 'Missing required placeholder {name} (format spec).',
  'prompts.error.empty': 'The content is empty.',
  'prompts.error.tooLong': 'Longer than {max} characters.',
  'prompts.chars': '{count} / {max} characters',
  'prompts.unsaved': 'You have unsaved changes',
  'prompts.unsavedShort': 'Unsaved',
  'prompts.save': 'Save edits',
  'prompts.saved': 'Template saved.',
  'prompts.revert': 'Discard changes',
  'prompts.reset': 'Reset to default',
  'prompts.resetTitle': 'Reset template to default?',
  'prompts.resetBody':
    'Your edits to "{name}" will be deleted; the wizard and the Claude Skill will use the built-in version again.',
  'prompts.resetConfirm': 'Reset',
  'prompts.resetDone': 'Reset to default.',
  'prompts.outdated':
    'The built-in template is now v{code}, but your edit is based on v{based}. Open "Compare with original" to update your edit, or reset to default.',
  'prompts.invalidStored':
    'The saved edit is not valid for the current template, so the wizard is using the default. Fix it and save, or reset to default.',
  'prompts.meta': 'Last edited {time}',
  'prompts.previewHint': 'The prompt with default options, as shown in step 3 of the wizard.',
  'prompts.previewInvalid': 'Fix the errors in the Edit tab before previewing.',
  'prompts.diffHint': 'Compares the built-in default (v{version}) with what you are editing.',
  'prompts.diffSame': 'Same as the default.',
  'prompts.diff.add': 'Added',
  'prompts.diff.del': 'Removed',
  'prompts.diff.summary': '+{add} · −{del} lines',
  'prompts.leaveTitle': 'Discard unsaved changes?',
  'prompts.leaveBody': 'A template has unsaved edits. Leaving this page will lose them.',
  'prompts.leaveStay': 'Stay',
  'prompts.leaveConfirm': 'Discard changes',

  'skill.download': 'Download Claude Skill (.zip)',
  'skill.downloadFailed': 'Could not create the .zip file. Try again later.',
  'help.skill.title': 'Claude Skill',
  'help.skill.intro':
    'The skill bundles the prompt templates (including admin edits), the SVQF / SVLF specs and sample output. Install it once on claude.ai; after that, just attach your material and say what you want in a few words ("extract a quiz", "write 30 questions", "make a lesson"…), and Claude picks the right template.',
  'help.skill.step1': 'Click "Download Claude Skill (.zip)" below.',
  'help.skill.step2': 'On claude.ai, open Settings → Capabilities and turn on Skills if it is off.',
  'help.skill.step3': 'Click "Upload skill" and choose the .zip file you just downloaded.',
  'help.skill.step4':
    'Start a new chat, attach your material and say what you need. Copy the result and paste it into the "Import with AI" wizard at step 4.',
  'help.skill.update':
    'When an admin edits templates on the Prompt templates page (or the app updates them), download the skill again and upload it to replace the old one.',
  'help.skill.vsProject':
    'Unlike a Claude Project, the skill works in any chat; you do not need to open a specific Project.',
} satisfies EnPart<typeof vi>;

export const identical: SameAsVi<typeof vi> = ['prompts.version', 'help.skill.title'];
