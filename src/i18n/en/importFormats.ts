import type { importFormats as vi } from '../vi/importFormats';
import type { EnPart } from './types';

export const importFormats = {
  'importFormats.field.label': 'Label',
  'importFormats.field.page': 'Page',
  'importFormats.field.pages': 'Page count',
  'importFormats.field.answerPages': 'Answer pages',
  'importFormats.field.examCode': 'Exam code',
  'importFormats.field.count': 'Questions on paper',

  'importFormats.issue.E_FORMAT_ANSWER_KEY':
    'This is an answer key for a PDF exam (SVAF), not a question set. Use the PDF exam importer.',
  'importFormats.issue.E_FORMAT_QUIZ':
    'This is an SVQF question set, not an answer key. Use the regular quiz importer.',
  'importFormats.issue.E_FORMAT_SVAF':
    'Not an SVAF answer key (needs format "studyvault.answerkey", version 1).',
  'importFormats.issue.E_EXAM_CODE_MISMATCH':
    'Exam code “{examCode}” differs from the previous batch (“{expected}”).',
  'importFormats.issue.W_ASSET_NAME':
    'Invalid image name “{name}” (only a-z, 0-9, “.”, “-”, “_”, at most 120 characters).',
  'importFormats.issue.W_LATEX_ESCAPE':
    'Fixed {count|# LaTeX backslash|# LaTeX backslashes} automatically (first: {seq}, line {line}). Check the formulas in the Preview step.',
  'importFormats.issue.W_MATH_DELIM':
    'Formula written with \\( \\) or \\[ \\]: the site only reads $…$ and $$…$$ (auto-fixable).',
  'importFormats.issue.W_AI_ARTIFACT':
    'Chat citation marks left over (【…】, [cite: …]); auto-fix removes them.',
  'importFormats.issue.W_NUMERIC_VARIANT':
    'Answer “{answer}” is missing the form “{variant}” (grading treats them as different).',
  'importFormats.issue.W_SHARED_EXPLANATION_ASSET':
    'The explanation uses the shared image “{name}”: this quiz is exam-only, so anyone who can view the space can open the image before submitting. Use an image of this item instead.',
  'importFormats.issue.W_KEY_COUNT':
    'The section has {count|# question|# questions} but the paper says {expected}.',
  'importFormats.issue.W_KEY_LABEL_DUP':
    'Label “{label}” duplicates question {question} of the section.',
  'importFormats.issue.W_KEY_PAGE_RANGE':
    'Page {page} is beyond the page count of the PDF file ({pages}).',
  'importFormats.issue.W_KEY_PAGES_MISMATCH':
    'The answer key says {pages|# page|# pages} but the PDF file has {actual}.',
  'importFormats.issue.W_KEY_ANSWER_PAGES':
    'The PDF still contains answer / solution pages ({pages}): remove them before giving out the exam.',

  'importFormats.warn.W_ASSET_NAME': 'Invalid image name',
  'importFormats.warn.W_LATEX_ESCAPE': 'LaTeX backslashes fixed',
  'importFormats.warn.W_MATH_DELIM': 'Formula delimiters \\( \\)',
  'importFormats.warn.W_AI_ARTIFACT': 'AI citation marks',
  'importFormats.warn.W_NUMERIC_VARIANT': 'Missing number form',
  'importFormats.warn.W_SHARED_EXPLANATION_ASSET': 'Shared explanation image',
  'importFormats.warn.W_KEY_COUNT': 'Question count differs',
  'importFormats.warn.W_KEY_LABEL_DUP': 'Duplicate label',
  'importFormats.warn.W_KEY_PAGE_RANGE': 'Page outside file',
  'importFormats.warn.W_KEY_ANSWER_PAGES': 'PDF has answer pages',

  'importFormats.instructions.download': 'Download the AI instructions file',
} satisfies EnPart<typeof vi>;
