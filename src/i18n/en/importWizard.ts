import type { importWizard as vi } from '../vi/importWizard';
import type { EnPart, SameAsVi } from './types';

export const importWizard = {
  'import.title': 'Import with AI',
  'import.subtitle':
    'Pick a template → copy the prompt → send it to Claude with your material → paste the result → check → preview → save.',
  'import.open': 'Import with AI',
  'import.help': 'Help',
  'import.clear': 'Clear draft',
  'import.clearTitle': 'Clear the draft?',
  'import.clearBody':
    'The template, options, pasted batches and every edit in this wizard will be lost. Saved quizzes are not affected.',
  'import.clearConfirm': 'Clear draft',
  'import.cleared': 'Draft cleared.',
  'import.saveFailed':
    'Could not save the draft on this device (blocked by the browser or too much data). Reloading the page will lose your work.',
  'import.steps': 'Import steps',
  'import.step.doneSr': '(done)',
  'import.stepTitle': 'Step {n}. {label}',
  'import.back': 'Back',
  'import.next': 'Next: {label}',

  'import.step.template': 'Pick template',
  'import.step.options': 'Options',
  'import.step.prompt': 'Copy prompt',
  'import.step.paste': 'Paste result',
  'import.step.check': 'Check',
  'import.step.preview': 'Preview',
  'import.step.save': 'Save',

  'import.guard.template': 'Pick a template in step 1 first.',
  'import.guard.paste': 'Paste at least one batch of results in step 4.',
  'import.guard.noQuestions': 'No valid questions yet.',
  'import.guard.errors': 'There are still errors to fix in the Check step.',
  'import.guard.duplicateNumbers':
    'Some questions share a number in the same section: fix them in the Check step.',

  'import.template.hint':
    'Pick the template that fits your material. Each template is a ready-made prompt for Claude.',
  'import.template.list': 'Prompt templates',
  'import.template.example': 'See an example result',
  'import.template.projectHint': 'Already have a result from a Claude Project?',
  'import.template.skip': 'Paste result now',

  'import.options.hint':
    'Options for the “{template}” template. The prompt in the next step updates automatically.',
  'import.options.reset': 'Reset to defaults',
  'import.options.range': 'Enter a whole number from {min} to {max}.',

  'import.prompt.label': 'Prompt (read-only)',
  'import.prompt.copy': 'Copy prompt',
  'import.prompt.copied': 'Copied ✓',
  'import.prompt.copyFailed': 'Could not copy. Select the text in the box and copy it manually.',
  'import.prompt.openClaude': 'Open Claude',
  'import.prompt.chars': '{count|# character|# characters}',
  'import.prompt.guideTitle': 'Send to Claude',
  'import.prompt.guide1':
    'Click “Open Claude” to open claude.ai in a new tab (or open the Claude app).',
  'import.prompt.guide2': 'Attach your material: {attach}',
  'import.prompt.guide3': 'Paste the copied prompt into the chat box and send it.',
  'import.prompt.guide4': 'Copy Claude’s entire reply, come back here and paste it in step 4.',
  'import.prompt.batchTip':
    'If the material has more than {size} questions, Claude replies in several batches: paste each batch in step 4, and type “tiếp” (continue) in Claude to get the next one.',

  'import.project.title': 'Use a Claude Project',
  'import.project.body':
    'Download the instructions file and paste it into the Instructions of a Project on claude.ai. From then on, just attach your material and type “trích quiz” (extract a quiz), “soạn 30 câu” (write 30 questions) or “giải đề” (solve the test), with no need to copy a prompt each time.',
  'import.project.download': 'Download Claude Project instructions',
  'import.project.downloadFailed': 'The browser blocked the download.',

  'import.paste.label': 'Claude’s result',
  'import.paste.hint':
    'Paste the whole reply (it may contain several ```json blocks). Each click on “Add batch” makes one batch; when you paste the result of a fix prompt, questions with the same section and number are replaced.',
  'import.paste.placeholder': '```json\n{ "format": "studyvault.quiz", … }\n```',
  'import.paste.live': 'Read {count|# question|# questions} · {errors|# error|# errors}',
  'import.paste.tooLarge': 'Too large: at most {max} per paste. Split it up and paste each part.',
  'import.paste.tooMany': '{max} batches reached. Remove an old batch before pasting more.',
  'import.paste.add': 'Add batch',
  'import.paste.addedToast': 'Batch added.',
  'import.paste.batches': 'Pasted batches ({count})',
  'import.paste.empty': 'No batches yet. Paste Claude’s reply into the box above.',
  'import.paste.batch': 'Batch {n}',
  'import.paste.blocks': '{count|# JSON block|# JSON blocks}',
  'import.paste.added': '{count|# new question|# new questions}',
  'import.paste.replaced': '{count} replaced',
  'import.paste.keyConflict':
    'Section “{title}” reuses the key “{key}” of section “{existing}”, so it was split into a separate section (key “{newKey}”) instead of replacing the old questions.',
  'import.paste.errors': '{count|# error|# errors}',
  'import.paste.remove': 'Remove batch {n}',
  'import.paste.removeTitle': 'Remove batch {n}?',
  'import.paste.removeBody':
    'This batch’s questions and any edits to its invalid questions will be dropped from the import.',
  'import.paste.removeConfirm': 'Remove batch',
  'import.paste.showRaw': 'Show pasted content (about {size})',
  'import.paste.replaceHint':
    'A question with the same section key (“key”) and number (“n”) as one in an earlier batch replaces it; other questions are added to the end of the section.',

  'import.check.summary': '{ok} OK · {warnings} with warnings · {errors|# error|# errors}',
  'import.check.errorsBlock':
    'Questions with errors are not saved yet. Fix them here, or create a fix prompt for Claude and paste the result in step 4.',
  'import.check.duplicatesBlock':
    '{count|# question has|# questions have} the same number as another question in the same section: two questions with one number cannot be saved. Click “Auto-fix” (clears the later question’s number so it is numbered automatically) or edit the number.',
  'import.check.autoFix': 'Auto-fix ({count})',
  'import.check.autoFixed': 'Auto-fixed {count|# question|# questions}.',
  'import.check.fixPrompt': 'Create fix prompt',
  'import.check.problemsOnly': 'Only questions with problems',
  'import.check.listLabel': 'Questions and status',
  'import.check.noProblems': 'No questions with problems left.',
  'import.check.empty': 'No questions yet.',
  'import.check.status.ok': 'OK',
  'import.check.status.warning': 'Warning',
  'import.check.status.error': 'Error',
  'import.check.questionRow': 'Section {section} · Question {n}',
  'import.check.questionNoNumber': 'Section {section} · Unnumbered question',
  'import.check.sectionRow': 'Section {section} (whole section)',
  'import.check.blockRow': 'Batch {n} (whole JSON block)',
  'import.check.limitRow': 'Whole import',
  'import.check.moreIssues': 'and {count|# more issue|# more issues}',
  'import.check.note': 'AI note',
  'import.check.notEditable':
    'Cannot be edited here: create a fix prompt, or remove the batch and paste it again.',
  'import.check.edit': 'Edit',
  'import.check.editRow': 'Edit {row}',
  'import.check.edited': 'Edited',
  'import.check.editTitle': 'Edit question {n} · section {section}',
  'import.check.editTitleNoNumber': 'Edit question · section {section}',
  'import.check.saved': 'Question updated (not saved to the quiz yet).',
  'import.check.deleted': 'Question removed from the import.',

  'import.fix.title': 'Fix prompt',
  'import.fix.hint':
    'Send this prompt to Claude in the same conversation, then paste the reply in step 4: the fixed questions replace the invalid ones.',
  'import.fix.withWarnings': 'Include warnings',
  'import.fix.withWarningsHint':
    'Ask Claude to also review duplicate questions, skipped numbers, answers the AI was unsure of… (warnings that can be auto-fixed are not sent).',
  'import.fix.part':
    'Prompt {n}/{total}: {count|# error|# errors}; {remaining} left for the next prompt',
  'import.fix.prev': 'Previous',
  'import.fix.next': 'Next',
  'import.fix.copy': 'Copy fix prompt',
  'import.fix.goPaste': 'Go to paste step',
  'import.fix.close': 'Close',
  'import.fix.nothing': 'No errors to send.',

  'import.compare.clashes': '{count|# number already taken|# numbers already taken}',
  'import.compare.title': 'Compare with target quiz',
  'import.compare.pickTarget': 'Pick target quiz',
  'import.compare.noTarget': 'Pick a target quiz to check for duplicates of existing questions.',
  'import.compare.newQuiz': 'Saving to a new quiz: nothing to compare with.',
  'import.compare.summary':
    'The target quiz has {existing|# question|# questions}; {duplicates|# pasted question repeats|# pasted questions repeat} an existing one.',
  'import.compare.incoming': '{count|# pasted question|# pasted questions}',
  'import.compare.incomingExisting': '{count} pasted · {existing} existing',
  'import.compare.loadFailed': 'Could not load the target quiz.',

  'import.target.kind': 'Save to',
  'import.target.existing': 'Existing quiz',
  'import.target.existingHint': 'Add to or replace questions in an existing quiz.',
  'import.target.new': 'New quiz',
  'import.target.newHint': 'Create a quiz item (draft) in the selected space.',
  'import.target.space': 'Space',
  'import.target.pickSpace': 'Pick a space',
  'import.target.quiz': 'Quiz',
  'import.target.pickQuiz': 'Pick a quiz',
  'import.target.noQuiz': 'This space has no quizzes yet: choose “New quiz”.',
  'import.target.loading': 'Loading…',
  'import.target.needSpace': 'Pick a space.',
  'import.target.needQuiz': 'Pick a quiz.',

  'import.preview.hint':
    'Try it as a learner, in practice mode. Nothing is saved yet, and your test attempt is not recorded.',
  'import.preview.untitled': 'Untitled quiz',
  'import.preview.backToSave': 'Go to Save step',

  'import.save.summary':
    'Will save {questions|# question|# questions} in {sections|# section|# sections}.',
  'import.save.target': 'Target quiz',
  'import.save.submit': 'Save {count|# question|# questions}',
  'import.save.done': 'Saved: {inserted} new, {updated} updated, {deleted} deleted.',
  'import.save.mode.newSection': 'Create new sections',
  'import.save.mode.newSectionHint':
    'Each section is saved as a new section of the quiz; a section whose key matches an existing one gets a new key (e.g. p1 → p1-2). Existing questions are not touched.',
  'import.save.renamed': 'Section keys to change: {list}.',
  'import.save.noRename':
    'No section keys clash with the quiz: sections are created as they are in the data.',
  'import.save.appendClash':
    '{count|# question has|# questions have} the same number as an existing question in the quiz (sections {sections}): “Append” will be rejected. Choose “Create new sections” or a replace mode.',
  'import.save.numberConflict':
    'Question {n} of section “{section}” already exists in the quiz or has a duplicate number. Choose “Create new sections”, a replace mode, or fix the number in the Check step.',
  'import.save.confirmSection':
    'Replace {sections|# existing section|# existing sections}: {deleted|# question|# questions} will be deleted permanently (those with no matching number in the new data), {updated} with the same number updated in place, {inserted} added.',
  'import.save.confirmAll':
    'The quiz will match the new data exactly: {deleted|# question|# questions} will be deleted permanently (including {dropped|# section|# sections} not in the new data), {updated} with the same number updated in place, {inserted} added.',
} satisfies EnPart<typeof vi>;

export const identical: SameAsVi<typeof vi> = [
  'import.step.prompt',
  'import.prompt.copy',
  'import.paste.placeholder',
  'import.target.quiz',
];
