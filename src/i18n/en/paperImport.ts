import type { paperImport as vi } from '../vi/paperImport';
import type { EnPart, SameAsVi } from './types';

export const paperImport = {
  'paperImport.title': 'Import a PDF exam',
  'paperImport.subtitle':
    'The PDF itself is the exam paper; an AI assistant builds the answer key by question number. Learners fill in an answer sheet and the server grades it; answers never reach their device.',
  'paperImport.clearBody':
    'Drop the target, pasted batches and edits of this exam. The chosen PDF is dropped too.',

  'paperImport.step.target': 'Choose quiz',
  'paperImport.step.pdf': 'Exam PDF',
  'paperImport.step.prompt': 'Prompt',
  'paperImport.step.paste': 'Paste key',
  'paperImport.step.check': 'Check',
  'paperImport.step.preview': 'Preview',
  'paperImport.step.save': 'Save',

  'paperImport.guard.target': 'Choose an existing quiz, or a space + title + URL for a new quiz.',
  'paperImport.guard.pdf': 'Choose the exam PDF first (after a reload you must choose it again).',
  'paperImport.guard.labelDup':
    'Some questions share a label within a section. Fix or delete the duplicates.',
  'paperImport.guard.answerPages':
    'The PDF still has answer pages. Remove them in the Check step, or confirm keeping them.',

  'paperImport.target.hint':
    'A PDF exam is saved as an exam-only quiz: its questions are "Câu 1", "Câu 2"… ("Question 1"… for papers not in Vietnamese) following the numbers printed on the paper. An existing quiz has all its questions replaced.',
  'paperImport.target.existingQuiz':
    'This quiz has {count|# question|# questions}. Saving the PDF exam replaces all of them with the new answer key.',
  'paperImport.target.hasPaper':
    'This quiz already has a PDF exam ({count|# question|# questions}). Saving replaces the file and the whole answer key.',

  'paperImport.pdf.hint':
    'Choose the exam PDF (up to 50 MB). In the next step, send this same file to the AI assistant with the prompt.',
  'paperImport.pdf.choose': 'Choose PDF file',
  'paperImport.pdf.change': 'Choose another file',
  'paperImport.pdf.checking': 'Reading the file…',
  'paperImport.pdf.chosen': '{name} · {size} · {pages|# page|# pages}',
  'paperImport.pdf.unreadable':
    'This PDF cannot be read (password-protected or damaged). Learners would not be able to open it either.',
  'paperImport.pdf.memoryOnly':
    'The file stays in this tab until the Save step and is not kept in the draft. After a reload choose it again; pasted batches are kept.',

  'paperImport.prompt.guide1':
    'Click "Copy prompt" and open the AI assistant (Claude or the one you use).',
  'paperImport.prompt.guide2': 'Paste the prompt and attach the exam file you chose ({name}).',
  'paperImport.prompt.guide3':
    'Long exam: work in batches as the prompt explains; each reply is one ```json block.',
  'paperImport.prompt.guide4': 'Copy the whole reply and go to the "Paste key" step.',

  'paperImport.paste.label': 'Answer key (SVAF) returned by the AI assistant',
  'paperImport.paste.hint':
    'Paste the whole reply; it may contain several ```json blocks. A later batch with the same section and question number replaces the earlier question.',
  'paperImport.paste.placeholder': '```json\n{ "format": "studyvault.answerkey", … }\n```',
  'paperImport.paste.live': 'Read {count|# question|# questions}, {errors|# error|# errors}.',
  'paperImport.paste.quizHint':
    'This is a full question set (SVQF), not the answer key of a PDF exam. Question sets are imported with "Import with AI".',
  'paperImport.paste.quizLink': 'Open Import with AI',
  'paperImport.paste.replaceHint':
    'Paste the result of the fix prompt as a new batch: questions with the same section and number replace the old ones.',

  'paperImport.check.pdfPages': 'The PDF has {pages|# page|# pages}.',
  'paperImport.check.pdfPagesKey': 'The PDF has {pages|# page|# pages}; the answer key says {key}.',
  'paperImport.check.duplicatesBlock':
    '{count|# question has|# questions have} a duplicate number within a section. The number is the only link between an answer and the paper, so it cannot be fixed automatically: correct the numbers to match the paper, or use the fix prompt.',
  'paperImport.check.labelDupBlock':
    '{count|# question shares|# questions share} a label within a section: the answer sheet would show two identical rows. Fix the label or delete the duplicate.',

  'paperImport.pages.title': 'Answer pages in the PDF',
  'paperImport.pages.warn':
    'The answer key says page(s) {pages} (of the original file) contain answers or solutions. Learners see the whole PDF, so remove these pages before handing out the exam.',
  'paperImport.pages.done': 'Answer page(s) {pages} removed from the file to upload.',
  'paperImport.pages.none':
    'The answer key reports no answer pages. If the file still has answer or solution pages, remove them here.',
  'paperImport.pages.field': 'Pages to remove (of the original file, 1–{max})',
  'paperImport.pages.fieldHint':
    'For example: 5 or 5, 7-8. Cut right on this device: the new file copies only the kept pages (the original’s bookmarks and links are dropped).',
  'paperImport.pages.invalid':
    'Enter page numbers from 1 to {max}, separated by commas, for example 5, 7-8.',
  'paperImport.pages.allPages': 'You cannot remove every page of the exam.',
  'paperImport.pages.failed':
    'This file cannot be cut (it may be password-protected). Cut the pages with another tool and choose the file again.',
  'paperImport.pages.unsafe':
    'This file shares resources between pages in a way that cannot be split safely (answer-page content could be left behind). Cut the pages with another tool and choose the file again.',
  'paperImport.pages.remove': 'Remove these pages',
  'paperImport.pages.restore': 'Use the original file',
  'paperImport.pages.result':
    'The file to upload has {pages|# page|# pages} left (removed page(s) {removed}).',
  'paperImport.pages.keep': 'Keep these pages',
  'paperImport.pages.keepHint':
    'I checked: those pages do not reveal answers (for example a blank answer sheet).',

  'paperImport.preview.summary':
    '{count|# question|# questions}. The file learners get has {pages|# page|# pages}; each question’s page is counted in this file. Click "p. N" to jump to the page.',
  'paperImport.preview.label': 'Q {label}',
  'paperImport.preview.page': 'p. {page}',
  'paperImport.preview.goPage': 'Question {label}: go to page {page}',
  'paperImport.preview.true': 'True',
  'paperImport.preview.false': 'False',

  'paperImport.save.summary':
    '{count|# question|# questions} · file {name} ({pages|# page|# pages}).',
  'paperImport.save.replaceWarn':
    'This quiz has {count|# question|# questions}: saving deletes them all and replaces them with the new answer key.',
  'paperImport.save.access': 'Who can take it',
  'paperImport.save.examOnly':
    'A PDF exam is an exam-only quiz: learners cannot see answers before submitting; the server grades.',
  'paperImport.save.examOnlyChange':
    'This quiz currently allows practice. Saving the PDF exam makes it exam-only so the answers stay secret.',
  'paperImport.save.guests': 'Let guests (not signed in) take it',
  'paperImport.save.guestsHint':
    'By default only accounts can take a PDF exam. You can change this in the quiz Settings tab.',
  'paperImport.save.stage.create': 'Creating the quiz…',
  'paperImport.save.stage.settings': 'Setting exam-only mode…',
  'paperImport.save.stage.upload': 'Uploading the exam file…',
  'paperImport.save.stage.import': 'Saving the answer key…',
  'paperImport.save.submit': 'Save exam ({count|# question|# questions})',
  'paperImport.save.done': 'PDF exam saved, {count|# question|# questions}.',
  'paperImport.save.quizLoading': 'Loading the target quiz…',
  'paperImport.save.quizFailed':
    'Could not load the target quiz, so it is unclear how many questions saving would replace. Reload the page and try again.',
  'paperImport.save.partialSettings':
    'The quiz is now exam-only, but the exam file and answer key were not saved. Click Save again to continue.',
  'paperImport.save.partialUploaded':
    'The quiz is now exam-only and its exam file was replaced, but the answer key was not saved (the old questions remain). Click Save again to continue.',
  'paperImport.saved.noUndo':
    'A PDF exam save cannot be undone here: undo restores only the questions, while the exam file and exam-only mode stay. To fix it, paste the answer key again in the quiz’s PDF exam tab.',
  'paperImport.saved.restart': 'Import another exam',
  'paperImport.save.confirm':
    'Delete the quiz’s {existing|# current question|# current questions} and replace them with {count|# question|# questions} from the new answer key. Statistics of the old questions are lost.',

  'paperImport.tab.label': 'PDF exam',
  'paperImport.tab.file': 'Exam file',
  'paperImport.tab.fileInfo': '{name} · {size} · {pages|# page|# pages}',
  'paperImport.tab.noName': '(untitled)',
  'paperImport.tab.pageMismatch':
    'The answer key points to page {key} but the exam file has only {pages|# page|# pages}. Check the file or paste a new answer key.',
  'paperImport.tab.allowDownload': 'Let learners download the exam file',
  'paperImport.tab.allowDownloadHint':
    'Only hides the download button: anyone who can view the quiz still receives the whole file to display it.',
  'paperImport.tab.view': 'View exam',
  'paperImport.tab.hide': 'Hide exam',
  'paperImport.tab.viewFailed': 'Could not open the exam file.',
  'paperImport.tab.replace': 'Replace PDF',
  'paperImport.tab.replaced': 'Exam file replaced.',
  'paperImport.tab.replaceTitle': 'Replace the exam file?',
  'paperImport.tab.replaceBody':
    'The file {name} ({pages|# page|# pages}) is uploaded as is; everyone who can view the quiz receives the whole file. If it has answer or solution pages, cut them in the PDF exam importer instead of replacing the file here.',
  'paperImport.tab.fewerPages':
    'The new file has {pages|# page|# pages}, but the answer key points to page {key}.',
  'paperImport.tab.remove': 'Remove PDF exam',
  'paperImport.tab.removeTitle': 'Remove the PDF exam?',
  'paperImport.tab.removeBody':
    'Deletes the exam file from the quiz. The questions ("Câu 1", "Câu 2"…) and answers stay; learners will see a regular quiz without a paper.',
  'paperImport.tab.removed': 'PDF exam removed.',
  'paperImport.tab.key': 'New answer key',
  'paperImport.tab.keyHint':
    'Paste an SVAF answer key to replace every question of this exam. To edit single questions or use the fix prompt, open the PDF exam importer.',
  'paperImport.tab.key.parsed':
    'Read {count|# question|# questions} · {errors|# error|# errors} · {warnings|# warning|# warnings}.',
  'paperImport.tab.key.empty': 'Paste an answer key first.',
  'paperImport.tab.key.errors': 'There are errors: fix them in the AI reply and paste it again.',
  'paperImport.tab.key.duplicates': 'Some questions share a number or a label within a section.',
  'paperImport.tab.key.pageCount':
    'The answer key counts {key|# page|# pages} but the stored exam file has {pages|# page|# pages} (it may come from the original file before answer pages were cut, so page numbers are off). Open the PDF exam importer with the original file to cut pages and renumber them.',
  'paperImport.tab.key.answerPages':
    'The answer key says the exam file has answer pages: cut them in the PDF exam importer, or confirm keeping them.',
  'paperImport.tab.key.keepPages':
    'Keep the current exam file although the key says page(s) {pages} are answer pages',
  'paperImport.tab.key.keepPagesHint':
    'Only tick this if the uploaded file no longer has those pages (already cut) or they do not reveal answers.',
  'paperImport.tab.key.submit': 'Replace answer key ({count|# question|# questions})',
  'paperImport.tab.openWizard': 'Open the PDF exam importer',
} satisfies EnPart<typeof vi>;

export const identical: SameAsVi<typeof vi> = [
  'paperImport.step.prompt',
  'paperImport.paste.placeholder',
];
